namespace TradeBook;

public class PhysicalTrade : Trade
{
    public decimal FreightPerUnit { get; private set; }

    public PhysicalTrade(string id, string counterparty, decimal volume, decimal price, DateOnly tradeDate, decimal freightPerUnit)
        : base(id, counterparty, volume, price, tradeDate)
    {
        FreightPerUnit = freightPerUnit;
    }

    public override decimal CalculateNotional() => Volume * (Price + FreightPerUnit);
}
