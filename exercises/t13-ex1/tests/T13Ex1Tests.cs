// Hidden grading tests for T13-Ex1 (C# trade model). One test per TODO step.
// Uses reflection, so it compiles against any version of the trainee's TradeBook (double or decimal).
using System.Reflection;
using TradeBook;

namespace Grading;

public static class T13Ex1Tests
{
    static readonly string Csv = Path.Combine(Environment.GetEnvironmentVariable("LUMEN_EXERCISE_DIR") ?? ".", "data", "trades.csv");
    static readonly Type[] Types = [typeof(Trade), typeof(PhysicalTrade), typeof(FinancialTrade)];

    static object Make(Type t, params object[] values)
    {
        var ctor = t.GetConstructors().OrderByDescending(c => c.GetParameters().Length).First();
        var ps = ctor.GetParameters();
        var args = ps.Select((p, i) => p.ParameterType == typeof(DateOnly) ? values[i] : Convert.ChangeType(values[i], p.ParameterType)).ToArray();
        return ctor.Invoke(args);
    }
    static object Physical(decimal volume, decimal price = 6.18m, decimal freight = 0.45m) =>
        Make(typeof(PhysicalTrade), "T-1", "Meridian LNG Supply", volume, price, new DateOnly(2027, 1, 4), freight);
    static object Financial(decimal volume, decimal price = 9.70m) =>
        Make(typeof(FinancialTrade), "T-2", "Hoshino Gas", volume, price, new DateOnly(2027, 1, 4));
    static decimal Notional(object trade) =>
        Convert.ToDecimal(trade.GetType().GetMethod("CalculateNotional")!.Invoke(trade, null));

    [Step("Step 1 · Trade is abstract, has no public setters, and rejects volume <= 0")]
    public static void Step1()
    {
        Check.True(typeof(Trade).IsAbstract, "Trade must be abstract");
        var publicSetters = Types.SelectMany(t => t.GetProperties())
            .Where(p => p.SetMethod is { IsPublic: true })
            .Select(p => $"{p.DeclaringType!.Name}.{p.Name}").Distinct().ToList();
        Check.True(publicSetters.Count == 0, $"Public setters found: {string.Join(", ", publicSetters)}");
        Check.Throws<ArgumentOutOfRangeException>(() => Physical(0), "Volume 0");
        Check.Throws<ArgumentOutOfRangeException>(() => Financial(-5), "Volume -5");
    }

    [Step("Step 2 · money and quantities are decimal, not double")]
    public static void Step2()
    {
        var wrong = new List<string>();
        foreach (var (type, name) in new[] { (typeof(Trade), "Volume"), (typeof(Trade), "Price"), (typeof(PhysicalTrade), "FreightPerUnit") })
        {
            var p = type.GetProperty(name);
            if (p is null) wrong.Add($"{type.Name}.{name} is missing");
            else if (p.PropertyType != typeof(decimal)) wrong.Add($"{type.Name}.{name} is {p.PropertyType.Name}");
        }
        var notional = typeof(Trade).GetMethod("CalculateNotional");
        if (notional?.ReturnType != typeof(decimal)) wrong.Add($"CalculateNotional returns {notional?.ReturnType.Name ?? "nothing"}");
        Check.True(wrong.Count == 0, string.Join("; ", wrong));
    }

    [Step("Step 3 · CalculateNotional is abstract in Trade and overridden (physical adds freight)")]
    public static void Step3()
    {
        var m = typeof(Trade).GetMethod("CalculateNotional", BindingFlags.Public | BindingFlags.Instance);
        Check.True(m is { IsAbstract: true }, "CalculateNotional must be abstract in Trade, not a base method with type checks");
        Check.Equal(6630.00m, Notional(Physical(1000)), "Physical 1,000 × (6.18 + 0.45)");
        Check.Equal(9700.00m, Notional(Financial(1000)), "Financial 1,000 × 9.70");
    }

    [Step("Step 4 · the reader skips and reports the 3 bad rows and keeps 17 trades")]
    public static void Step4()
    {
        var result = TradeCsvReader.Read(Csv);
        Check.Equal(17, result.Trades.Count, "Trades processed");
        Check.Equal("7, 12, 16", string.Join(", ", result.BadRows.Select(b => b.Line)), "Bad row line numbers (header is line 1)");
        var reasons = result.BadRows.Select(b => b.Reason).ToList();
        Check.True(reasons[0].Contains("Volume", StringComparison.OrdinalIgnoreCase), $"Line 7 reason should name Volume: \"{reasons[0]}\"");
        Check.True(reasons[1].Contains("Date", StringComparison.OrdinalIgnoreCase), $"Line 12 reason should name TradeDate: \"{reasons[1]}\"");
        Check.True(reasons[2].Contains("Type", StringComparison.OrdinalIgnoreCase), $"Line 16 reason should name Type: \"{reasons[2]}\"");
        Check.Equal(9, result.Trades.Count(t => t is PhysicalTrade), "Physical trades (T-006 is a bad row)");
    }

    [Step("Step 5 · total notional of the 17 valid trades matches the key")]
    public static void Step5()
    {
        var total = TradeCsvReader.Read(Csv).TotalNotional();
        Check.Equal(8_554_137.50m, total, "Total notional");
    }
}
