/** @param {NS} ns **/

// Hacknet auto-buyer.
//
// Every pass it prices every purchase the game allows — level, RAM and cores
// on each node, plus a whole new node — and buys whichever returns the most
// $/sec per $ spent, as long as cash stays above the reserve. Run it on any
// host with ~4 GB free (the fleet fills everything else, so start by freeing
// a purchased server):
//
//   hwgw asdfgh        (any purchased server)
//   kill all           (only agent.js runs there)
//   run hacknet.js [reserveUsd] [maxNodes]
//
// The manager tops leftover RAM back up with agent threads afterwards; that
// is fine — scripts coexist as long as the RAM fits.
//
// Marginal math, verified against the game's Hacknet formulas
// (Hacknet/formulas/HacknetNodes.ts):
//   production = level * 1.5 * 1.035^(ram-1) * (cores+5)/6 * mult
//   level +1    -> +production / level            cost 500 * 1.04^(level-1)
//   RAM doubled -> +production * (1.035^ram - 1)  cost ram * 30k * 1.28^log2(ram)
//   core +1     -> +production / (cores+5)        cost 500k * 1.48^(cores-1)
//   new node    -> +1.5 * mult                    cost 1000 * 1.85^numNodes
// RAM upgrades are the early-game kings: cheap, and each doubling multiplies
// output by 1.035^ram (x3 at 32 GB). New nodes look bad early (1.85^n cost
// curve) but win once upgrades run dry.
// Caveat: installing augmentations wipes hacknet — this is an income pump
// until the next aug batch, not a permanent investment.

const POLL_MS = 10000         // re-price and buy this often
const MAX_BUYS_PER_PASS = 100 // bound one pass when income is huge

export async function main(ns) {
  const reserve = Number(ns.args[0]) || 0
  const maxNodes = Number(ns.args[1]) || Infinity

  while (true) {
    const bought = spendPass(ns, reserve, maxNodes)
    if (bought.count > 0) {
      ns.tprint(`hacknet.js: ${bought.count} purchase(s), +$${bought.gain.toFixed(1)}/s -> $${bought.total.toFixed(0)}/s on ${ns.hacknet.numNodes()} nodes`)
    }
    await ns.sleep(POLL_MS)
  }
}

// One pricing pass: greedily buy the best-ROI purchase until nothing
// affordable is left (or the pass budget runs out). Returns what was bought.
function spendPass(ns, reserve, maxNodes) {
  let count = 0
  let gain = 0

  for (let round = 0; round < MAX_BUYS_PER_PASS; round++) {
    const cash = ns.getServerMoneyAvailable('home') - reserve
    const numNodes = ns.hacknet.numNodes()

    // Global production multiplier, derived from node 0's reported output so
    // the new-node candidate can be priced in absolute $/s too.
    let mult = 1
    if (numNodes > 0) {
      const s = ns.hacknet.getNodeStats(0)
      mult = s.production / (s.level * 1.5 * Math.pow(1.035, s.ram - 1) * (s.cores + 5) / 6)
    }

    let best = null
    const consider = (cost, gained, apply) => {
      if (cost <= cash && gained / cost > (best ? best.roi : 0)) {
        best = { cost, gained, apply, roi: gained / cost }
      }
    }

    for (let i = 0; i < numNodes; i++) {
      const s = ns.hacknet.getNodeStats(i)
      consider(ns.hacknet.getLevelUpgradeCost(i, 1), s.production / s.level, () => ns.hacknet.upgradeLevel(i))
      consider(ns.hacknet.getRamUpgradeCost(i, 1), s.production * (Math.pow(1.035, s.ram) - 1), () => ns.hacknet.upgradeRam(i))
      consider(ns.hacknet.getCoreUpgradeCost(i, 1), s.production / (s.cores + 5), () => ns.hacknet.upgradeCore(i))
    }
    if (numNodes < maxNodes) {
      consider(ns.hacknet.getPurchaseNodeCost(), 1.5 * mult, () => ns.hacknet.purchaseNode())
    }

    if (!best) break
    best.apply()
    count++
    gain += best.gained
  }

  let total = 0
  for (let i = 0; i < ns.hacknet.numNodes(); i++) total += ns.hacknet.getNodeStats(i).production
  return { count, gain, total }
}

// vim: set ft=javascript :