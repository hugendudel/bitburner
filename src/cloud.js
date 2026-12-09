/** @param {NS} ns **/

// Cloud-server auto-buyer / upgrader.
//
// Buys or upgrades purchased servers to the largest RAM tier you can afford,
// keeping cash above a reserve. Purchased servers have admin rights and 0
// money, so starter.js automatically uses them as agent hosts on its next
// pass — more RAM means more agent threads, which is the cheapest active
// income multiplier ($55k/GB, 25-server limit).
//
// Run on a host with a little free RAM (or free a purchased server first):
//   run cloud.js [reserveUsd] [maxRamGb]
//
// Examples:
//   run cloud.js                 buy/upgrade whenever affordable, no reserve
//   run cloud.js 5000000         keep $5M back (e.g. for relaySMTP)
//   run cloud.js 1000000 64      keep $1M back, never buy above 64 GB
//
// Upgrades replace the smallest existing server (in place) when that is
// better than buying a new slot; new slots are filled before upgrades when
// there is room. Scripts on a server are killed before a fallback
// delete+recreate upgrade. Buying is an income pump until the next
// augmentation install — aug installs wipe purchased servers.

const POLL_MS = 10000
const NAME_PREFIX = 'cloud-'

export async function main(ns) {
  const reserve = Number(ns.args[0]) || 0
  const maxRamArg = Number(ns.args[1]) || Infinity

  while (true) {
    const bought = spendPass(ns, reserve, maxRamArg)
    if (bought.action) {
      ns.tprint(`cloud.js: ${bought.action} -> ${bought.count}/${ns.cloud.getServerLimit()} servers, ${totalRam(ns)} GB total`)
    }
    await ns.sleep(POLL_MS)
  }
}

// One pass: make the single best affordable purchase/upgrade, if any.
// Returns a description of what happened (or { action: null }).
function spendPass(ns, reserve, maxRam) {
  const cloud = ns.cloud
  const limit = cloud.getServerLimit()
  const servers = cloud.getServerNames()
  const maxPurchasable = capRam(cloud.getRamLimit(), maxRam)
  if (maxPurchasable < 1) return { action: null }

  // Find the smallest existing server (upgrade candidate).
  let smallest = null
  let smallestRam = Infinity
  for (const host of servers) {
    const ram = ns.getServerMaxRam(host)
    if (ram < smallestRam) {
      smallestRam = ram
      smallest = host
    }
  }

  const cash = ns.getServerMoneyAvailable('home') - reserve
  if (cash <= 0) return { action: null }

  // Prefer filling an empty slot over upgrading, when we can afford a tier.
  if (servers.length < limit) {
    const ram = largestAffordableRam(ns, cash, maxPurchasable)
    if (ram >= 1) {
      const name = nextName(ns, servers, limit)
      const cost = cloud.getServerCost(ram)
      if (cost <= cash) {
        const host = cloud.purchaseServer(name, ram)
        if (host) {
          return { action: `bought ${host} (${ram} GB, $${formatMoney(ns, cost)})`, count: servers.length + 1 }
        }
      }
    }
  }

  // Otherwise upgrade the smallest server, but only to a strictly larger tier
  // we can afford.
  if (smallest) {
    const ram = largestAffordableRam(ns, cash, maxPurchasable)
    if (ram > smallestRam) {
      const cost = upgradeCost(ns, smallest, ram)
      if (cost > 0 && cost <= cash) {
        const ok = upgradeServer(ns, smallest, ram)
        if (ok) {
          return { action: `upgraded ${smallest} ${smallestRam} -> ${ram} GB ($${formatMoney(ns, cost)})`, count: servers.length }
        }
      }
    }
  }

  return { action: null }
}

// Largest power-of-two RAM (>= 2) whose purchase cost is within budget,
// capped by maxRam.
function largestAffordableRam(ns, budget, maxRam) {
  let best = 0
  for (let ram = 2; ram <= maxRam; ram *= 2) {
    if (ns.cloud.getServerCost(ram) <= budget) {
      best = ram
    } else {
      break
    }
  }
  return best
}

// Delta cost to upgrade an existing server to `ram`. v3 returns -1 on error.
function upgradeCost(ns, host, ram) {
  return ns.cloud.getServerUpgradeCost(host, ram)
}

// Upgrade in place (v3). Falls back to delete+recreate only if needed.
function upgradeServer(ns, host, ram) {
  if (ns.cloud.upgradeServer(host, ram)) return true
  // Fallback: delete and recreate (loses hostname continuity only on failure
  // paths we avoid; should not be needed on v3).
  ns.killall(host)
  if (ns.serverExists(host) && !ns.cloud.deleteServer(host)) return false
  return ns.cloud.purchaseServer(host, ram) === host
}

function capRam(serverMax, argMax) {
  let cap = Math.floor(Math.min(serverMax, argMax))
  // round down to power of two
  let p = 1
  while (p * 2 <= cap) p *= 2
  return p
}

function nextName(ns, servers, limit) {
  const used = new Set(servers)
  for (let i = 0; i < limit + 100; i++) {
    const name = `${NAME_PREFIX}${i}`
    if (!used.has(name) && !ns.serverExists(name)) return name
  }
  return `${NAME_PREFIX}${Date.now()}`
}

function totalRam(ns) {
  let total = 0
  for (const host of ns.cloud.getServerNames()) total += ns.getServerMaxRam(host)
  return total
}

function formatMoney(ns, n) {
  if (ns.format && typeof ns.format.number === 'function') return ns.format.number(n)
  return String(Math.round(n))
}

// vim: set ft=javascript :
