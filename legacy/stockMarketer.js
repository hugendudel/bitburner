const STOCK_BULL_THRESHOLD = 0.55
const STOCK_BEAR_THRESHOLD = 0.51
const MAX_TRANSACTIONS_DEFAULT = 4
const SAVINGS_PERCENTAGE = 0.1
const DELAY_SECONDS_DEFAULT = 6
const LOG_INTERVAL = 49

var totalprofit = 0;
var startTime = new Date(new Date().getTime()).toLocaleTimeString();
const c = { ounter: 0 };

function tendStocks(ns) {
    const allStocks = getAllStocks(ns);

    // select stocks with <51% chance to increase price
    const stocksToSell = getBearStocks(allStocks, STOCK_BEAR_THRESHOLD);
    // sell all those stocks
    sellStocks(ns, stocksToSell);

    // select stocks with >55% chance to increase price
    const stocksToBuy = getBullStocks(allStocks, STOCK_BULL_THRESHOLD);
    // buy the highest-rated stocks available
    buyStocks(ns, stocksToBuy);

    // keep a log of net worth change over time
    const portfolioValue = getPortfolioValue(allStocks);
    const cashValue = ns.getPlayer().money;
    const totalValue = portfolioValue + cashValue;
    c.ounter += 1
    if (c.ounter == LOG_INTERVAL) {
        ns.tprint(`Net worth: ${ns.format.number(totalValue)} = ${ns.format.number(portfolioValue)} stocks + ${ns.format.number(cashValue)} cash`);
        c.ounter = 0;
    }
}

function getAllStocks(ns) {
    // make a lookup table of all stocks and all their properties
    const stockSymbols = ns.stock.getSymbols();
    const stocks = {};
    for (const symbol of stockSymbols) {

        const pos = ns.stock.getPosition(symbol);
        const stock = {
            symbol: symbol,
            forecast: ns.stock.getForecast(symbol),
            volatility: ns.stock.getVolatility(symbol),
            askPrice: ns.stock.getAskPrice(symbol),
            bidPrice: ns.stock.getBidPrice(symbol),
            maxShares: ns.stock.getMaxShares(symbol),
            shares: pos[0],
            sharesAvgPrice: pos[1],
            sharesShort: pos[2],
            sharesAvgPriceShort: pos[3]
        };
        stock.summary = `${stock.symbol}: ${stock.forecast.toFixed(3)} ± ${stock.volatility.toFixed(3)}`;
        stocks[symbol] = stock;
    }
    return stocks;
}

function getPortfolioValue(stocks) {
    let value = 0;
    for (const stock of Object.values(stocks)) {
        value += stock.bidPrice * stock.shares - stock.askPrice * stock.sharesShort;
    }
    return value;
}

function getBullStocks(stocks, threshold = 0.55) {
    // select stocks with at least threshold % chance to increase each cycle
    const bullStocks = [];
    for (const stock of Object.values(stocks)) {
        if (stock.forecast - stock.volatility > threshold) {
            bullStocks.push(stock);
        }
    }
    return bullStocks;
}

function getBearStocks(stocks, threshold = 0.48) {
    // select stocks with at most threshold % chance to increase each cycle
    const bearStocks = [];
    for (const stock of Object.values(stocks)) {
        if (stock.forecast - stock.volatility < threshold) {
            bearStocks.push(stock);
        }
    }
    return bearStocks;
}

function sellStocks(ns, stocksToSell) {
    for (const stock of stocksToSell) {
        if (stock.shares > 0) {
            const salePrice = ns.stock.sell(stock.symbol, stock.shares);
            if (salePrice != 0) {
                const saleTotal = salePrice * stock.shares;
                const saleCost = stock.sharesAvgPrice * stock.shares;
                const saleProfit = saleTotal - saleCost;
                stock.shares = 0;
                ns.tprint(`Sold ${stock.summary} stock for ${ns.format.number(saleProfit)} profit`);
                totalprofit += saleProfit;
                ns.tprint(`Total Stock Profits Since ${startTime}: ${ns.format.number(totalprofit)}`);
            }
        }
    }
}

function buyStocks(ns, stocksToBuy) {
    // buy stocks, spending more money on higher rated stocks
    const bestStocks = stocksToBuy.sort((a, b) => {
        return b.forecast - a.forecast; // descending
    });

    let transactions = 0;
    const maxTransactions = ns.args[0] || MAX_TRANSACTIONS_DEFAULT
    const allStocks = getAllStocks(ns);
    const portfolioValue = getPortfolioValue(allStocks);
    const cashValue = ns.getPlayer().money;
    const totalValue = portfolioValue + cashValue;
    const savings = ns.args[1] !== undefined ? ns.args[1] : (totalValue * SAVINGS_PERCENTAGE);
    for (const stock of bestStocks) {
        const moneyRemaining = ns.getPlayer().money;
        // don't spend the last 1% bucks
        if (moneyRemaining < savings || transactions >= maxTransactions) {
            return;
        }
        // spend up to half the money available on the highest rated stock
        // (the following stock will buy half as much)
        const moneyThisStock = moneyRemaining / 2 - 100000;
        let numShares = moneyThisStock / stock.askPrice;

        numShares = Math.min(numShares, stock.maxShares - stock.shares - stock.sharesShort);
        const boughtPrice = ns.stock.buy(stock.symbol, numShares);
        if (boughtPrice != 0) {
            const boughtTotal = boughtPrice * numShares;
            transactions += 1;
            stock.shares += numShares;
            ns.tprint(`Bought ${ns.format.number(boughtTotal)} of ${stock.summary}`);
        }
    }
}

export async function main(ns) {
    const delay = (ns.args[2] || DELAY_SECONDS_DEFAULT) * 1000
    ns.disableLog("asleep");
    ns.disableLog("stock.buy");
    ns.disableLog("stock.sell");
    while (true) {
        tendStocks(ns);
        await ns.asleep(delay);
    }
}

// vim: set ft=javascript :
