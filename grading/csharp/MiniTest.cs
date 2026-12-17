// A tiny test runner for grading C# exercises without NuGet packages (no xUnit needed, works offline).
// Every public static method marked [Step("...")] in this assembly is a test.
// Writes results in the same JSON shape as Vitest, so the grading report and dashboard treat all tracks alike.
using System.Reflection;
using System.Text.Json;

namespace Grading;

[AttributeUsage(AttributeTargets.Method)]
public sealed class StepAttribute(string title) : Attribute
{
    public string Title { get; } = title;
    public bool Stretch { get; init; }
}

public sealed class AssertionException(string message) : Exception(message);

public static class Check
{
    public static void True(bool condition, string message)
    {
        if (!condition) throw new AssertionException(message);
    }

    public static void Equal<T>(T expected, T actual, string what)
    {
        if (!EqualityComparer<T>.Default.Equals(expected, actual))
            throw new AssertionException($"{what}: expected {expected}, got {actual}");
    }

    public static TEx Throws<TEx>(Action action, string what) where TEx : Exception
    {
        try { action(); }
        catch (TargetInvocationException tie) when (tie.InnerException is TEx inner) { return inner; }
        catch (TEx ex) { return ex; }
        catch (Exception ex) { throw new AssertionException($"{what}: expected {typeof(TEx).Name}, got {Unwrap(ex).GetType().Name}: {Unwrap(ex).Message}"); }
        throw new AssertionException($"{what}: expected {typeof(TEx).Name}, but nothing was thrown");
    }

    public static Exception Unwrap(Exception ex) => ex is TargetInvocationException { InnerException: { } i } ? Unwrap(i) : ex;
}

public static class Runner
{
    public static int Main(string[] args)
    {
        var output = args.Length > 0 ? args[0] : "grading-results.json";
        var steps = typeof(Runner).Assembly.GetTypes()
            .SelectMany(t => t.GetMethods(BindingFlags.Public | BindingFlags.Static))
            .Select(m => (Method: m, Step: m.GetCustomAttribute<StepAttribute>()))
            .Where(x => x.Step is not null)
            .OrderBy(x => x.Step!.Title, StringComparer.Ordinal)
            .ToList();

        var results = new List<object>();
        foreach (var (method, step) in steps)
        {
            string status = "passed";
            var failures = new List<string>();
            try { method.Invoke(null, null); }
            catch (Exception ex)
            {
                status = "failed";
                var e = Check.Unwrap(ex);
                failures.Add(e is AssertionException ? e.Message : $"{e.GetType().Name}: {e.Message}");
            }
            var suite = step!.Stretch ? "stretch" : method.DeclaringType!.Name;
            results.Add(new { title = step.Title, fullName = $"{suite} {step.Title}", status, failureMessages = failures });
            Console.WriteLine($"{(status == "passed" ? "✓" : "×")} {step.Title}{(failures.Count > 0 ? " — " + failures[0] : "")}");
        }

        var json = new { testResults = new[] { new { name = "csharp", assertionResults = results } } };
        File.WriteAllText(output, JsonSerializer.Serialize(json, new JsonSerializerOptions { WriteIndented = true }));
        return 0;
    }
}
