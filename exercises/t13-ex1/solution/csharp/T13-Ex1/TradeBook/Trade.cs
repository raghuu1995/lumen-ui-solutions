namespace TradeBook;

public abstract class Trade
{
    public string Id { get; private set; }
    public string Counterparty { get; private set; }
    public decimal Volume { get; private set; }
    public decimal Price { get; private set; }
    public DateOnly TradeDate { get; private set; }

    protected Trade(string id, string counterparty, decimal volume, decimal price, DateOnly tradeDate)
    {
        if (volume <= 0) throw new ArgumentOutOfRangeException(nameof(volume), volume, "Volume must be greater than 0");
        Id = id;
        Counterparty = counterparty;
        Volume = volume;
        Price = price;
        TradeDate = tradeDate;
    }

    /// <summary>Each kind of trade knows its own notional: no type checks here.</summary>
    public abstract decimal CalculateNotional();
}
