namespace TradeBook;

public class FinancialTrade : Trade
{
    public FinancialTrade(string id, string counterparty, decimal volume, decimal price, DateOnly tradeDate)
        : base(id, counterparty, volume, price, tradeDate)
    {
    }

    public override decimal CalculateNotional() => Volume * Price;
}
