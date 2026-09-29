import { localeHHMMSS } from './common.js'

const commission = 100000
let stockSymbols

function sellShorts(ns, stockSymbol) {
  const stockInfo = getInfo(ns, stockSymbol)
  const shortSellValue = ns.stock.sellShort(stockSymbol, stockInfo.sharesShort)

  if (shortSellValue) {
    ns.print(
      `[${localeHHMMSS()}][${stockSymbol}] Sold ${stockInfo.sharesShort} shorts for ${ns.format.number(shortSellValue)}. Profit: ${ns.format.number(
        stockInfo.sharesLong * (stockInfo.avgPriceShort - shortSellValue) - 2 * commission
      )}`
    )
  }
}

function sellLongs(ns, stockSymbol) {
  const stockInfo = getInfo(ns, stockSymbol)
  const longSellValue = ns.stock.sell(stockSymbol, stockInfo.sharesLong)

  if (longSellValue) {
    ns.print(
      `[${localeHHMMSS()}][${stockSymbol}] Sold ${stockInfo.sharesLong} longs for ${ns.format.number(longSellValue)}. Profit: ${ns.format.number(
        stockInfo.sharesLong * (longSellValue - stockInfo.avgPriceLong) - 2 * commission
      )}`
    )
  }
}

function getInfo(ns, stockSymbol) {
  const [sharesLong, avgPriceLong, sharesShort, avgPriceShort] = ns.stock.getPosition(stockSymbol)

  const stockAskPrice = ns.stock.getAskPrice(stockSymbol)
  const stockBidPrice = ns.stock.getBidPrice(stockSymbol)

  return {
    stockSymbol,
    sharesLong,
    avgPriceLong,
    stockAskPrice,
    sharesShort,
    avgPriceShort,
    stockBidPrice,
  }
}

export async function main(ns) {
  ns.disableLog('ALL')

  stockSymbols = ns.stock.getSymbols()
  stockSymbols.forEach((stockSymbol) => {
    sellLongs(ns, stockSymbol)
    sellShorts(ns, stockSymbol)
  })
}

// vim: set ft=javascript :
