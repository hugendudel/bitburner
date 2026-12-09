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
//   run hacknet.js [reserveUsd] [maxNodes] [maxTotalRamGb] [maxSpendUsd]
//
// Examples:
//   run hacknet.js 0 6 8          buy only until total hacknet RAM >= 8 GB (Netburners invite), then exit
//   run hacknet.js 1000000        keep $1M reserve, no other limits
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
  const maxTotalRam = Number(ns.args[2]) || Infinity
  const maxSpend = Number(ns.args[3]) || Infinity
  let spent = 0

  while (true) {
    const ramNow = totalRam(ns)
    if (ramNow >= maxTotalRam) {
      ns.tprint(`hacknet.js: goal reached (hacknet RAM ${ramNow} >= ${maxTotalRam} GB), exiting`)
      return
    }
    if (spent >= maxSpend) {
      ns.tprint(`hacknet.js: spend limit reached ($${spent.toFixed(0)} >= $${maxSpend}), exiting`)
      return
    }

    const bought = spendPass(ns, reserve, maxNodes, maxTotalRam, maxSpend - spent)
    spent += bought.spent
    if (bought.count > 0) {
      ns.tprint(`hacknet.js: ${bought.count} purchase(s), +$${bought.gain.toFixed(1)}/s -> $${bought.total.toFixed(0)}/s on ${ns.hacknet.numNodes()} nodes, RAM ${totalRam(ns)} GB, spent $${spent.toFixed(0)}`)
    }

    if (totalRam(ns) >= maxTotalRam) {
      ns.tprint(`hacknet.js: goal reached (hacknet RAM ${totalRam(ns)} >= ${maxTotalRam} GB), exiting`)
      return
    }
    if (spent >= maxSpend) {
      ns.tprint(`hacknet.js: spend limit reached ($${spent.toFixed(0)} >= $${maxSpend}), exiting`)
      return
    }

    await ns.sleep(POLL_MS)
  }
}

// One pricing pass: greedily buy the best-ROI purchase until nothing
// affordable is left (or the pass budget runs out). Returns what was bought.
function spendPass(ns, reserve, maxNodes, maxTotalRam, spendBudget) {
  let count = 0
  let gain = 0
  let spent = 0

  for (let round = 0; round < MAX_BUYS_PER_PASS; round++) {
    if (totalRam(ns) >= maxTotalRam) break
    if (spent >= spendBudget) break

    const cash = Math.min(ns.getServerMoneyAvailable('home') - reserve, spendBudget - spent)
    if (cash <= 0) break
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
      if (cost > 0 && cost <= cash && gained / cost > (best ? best.roi : 0)) {
        best = { cost, gained, apply, roi: gained / cost }
      }
    }

    const ramGoalActive = maxTotalRam !== Infinity
    for (let i = 0; i < numNodes; i++) {
      const s = ns.hacknet.getNodeStats(i)
      if (!ramGoalActive) {
        consider(ns.hacknet.getLevelUpgradeCost(i, 1), s.production / s.level, () => ns.hacknet.upgradeLevel(i))
      }
      consider(ns.hacknet.getRamUpgradeCost(i, 1), s.production * (Math.pow(1.035, s.ram) - 1), () => ns.hacknet.upgradeRam(i))
      if (!ramGoalActive) {
        consider(ns.hacknet.getCoreUpgradeCost(i, 1), s.production / (s.cores + 5), () => ns.hacknet.upgradeCore(i))
      }
    }
    if (numNodes < maxNodes && !ramGoalActive) {
      consider(ns.hacknet.getPurchaseNodeCost(), 1.5 * mult, () => ns.hacknet.purchaseNode())
    }

    if (!best) break
    const result = best.apply()
    const ok = result === true || (typeof result === 'number' && result !== -1)
    if (ok) {
      count++
      gain += best.gained
      spent += best.cost
    } else {
      break
    }
  }

  let total = 0
  for (let i = 0; i < ns.hacknet.numNodes(); i++) total += ns.hacknet.getNodeStats(i).production
  return { count, gain, total, spent }
}

function totalRam(ns) {
  let ram = 0
  for (let i = 0; i < ns.hacknet.numNodes(); i++) ram += ns.hacknet.getNodeStats(i).ram
  return ram
}

// vim: set ft=javascript :