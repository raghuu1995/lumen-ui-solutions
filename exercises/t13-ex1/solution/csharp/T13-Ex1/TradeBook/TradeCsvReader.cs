using System.Globalization;

namespace TradeBook;

public record BadRow(int Line, string Reason);

public record ReadResult(List<Trade> Trades, List<BadRow> BadRows)
{
    public decimal TotalNotional() => Trades.Sum(t => t.CalculateNotional());
}

public static class TradeCsvReader
{
    private static readonly CultureInfo Inv = CultureInfo.InvariantCulture;

    public static ReadResult Read(string path)
    {
        var trades = new List<Trade>();
        var bad = new List<BadRow>();
        var lines = File.ReadAllLines(path);
        for (var i = 1; i < lines.Length; i++)
        {
            var line = i + 1;
            if (string.IsNullOrWhiteSpace(lines[i])) continue;
            var c = lines[i].Split(',');
            if (c.Length < 7) { bad.Add(new BadRow(line, $"Expected 7 columns, found {c.Length}")); continue; }
            var (id, type, counterparty) = (c[0].Trim(), c[1].Trim(), c[2].Trim());

            if (type is not ("Physical" or "Financial")) { bad.Add(new BadRow(line, $"Type '{type}' is not Physical or Financial")); continue; }
            if (!decimal.TryParse(c[3], NumberStyles.Number, Inv, out var volume)) { bad.Add(new BadRow(line, $"Volume '{c[3]}' is not a number")); continue; }
            if (volume <= 0) { bad.Add(new BadRow(line, $"Volume {volume} must be greater than 0")); continue; }
            if (!decimal.TryParse(c[4], NumberStyles.Number, Inv, out var price)) { bad.Add(new BadRow(line, $"Price '{c[4]}' is not a number")); continue; }
            if (!DateOnly.TryParseExact(c[5], "yyyy-MM-dd", Inv, DateTimeStyles.None, out var date)) { bad.Add(new BadRow(line, $"TradeDate '{c[5]}' is not a valid date")); continue; }

            if (type == "Physical")
            {
                if (!decimal.TryParse(c[6], NumberStyles.Number, Inv, out var freight)) { bad.Add(new BadRow(line, $"FreightPerUnit '{c[6]}' is not a number")); continue; }
                trades.Add(new PhysicalTrade(id, counterparty, volume, price, date, freight));
            }
            else
            {
                trades.Add(new FinancialTrade(id, counterparty, volume, price, date));
            }
        }
        return new ReadResult(trades, bad);
    }
}
