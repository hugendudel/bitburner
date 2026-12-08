/** @param {NS} ns **/

// Early-game automation — lean-RAM edition.
//
// Bitburner's RAM model charges every script a 1.6 GB base cost plus the cost
// of every Netscript function it references. A controller that spawns worker
// scripts would pay for exec/scp/ps/kill on top (~2.6 GB), leaving almost
// nothing on a fresh 8 GB home server — so this one performs the
// weakening/growing/hacking itself, directly, one action at a time:
//
//   1. security above minimum + buffer -> weaken the target
//   2. money below ~95% of max        -> grow the target
//   3. otherwise                      -> hack the target
//
// The script is portable: copy it to any server with enough RAM and run it
// there. Every action uses all of the script's threads, so running with more
// threads makes it more powerful — at that many times the RAM cost.
//
// Security facts used here (from the game): hacking raises a server's
// security 0.002 per thread, growing 0.004 per thread, weakening lowers it
// 0.05 per thread (servers with CPU cores weaken even faster).
//
// Run:    run starter.js            (or: run starter.js 2, for more power)
// Stop:   kill starter.js           (on the server it runs on)

const RETARGET_EVERY = 50      // re-check for a richer target this many actions in
const WEAKEN_BUFFER = 0.15     // weaken once security is this far above minimum
const MONEY_FULL_RATIO = 0.95  // target counts as "full" above this share

export async function main(ns) {
  while (true) {
    const target = pickTarget(ns)
    if (!target) {
      ns.tprint('starter.js: nothing hackable yet (level or ports too high), retrying in 60s')
      await ns.sleep(60000)
      continue
    }

    ns.tprint(`starter.js: targeting ${target}`)
    let actions = 0
    while (true) {
      try {
        await actOnce(ns, target)
      } catch (error) {
        ns.tprint(`starter.js: action on ${target} failed (${error}), re-evaluating in 30s`)
        await ns.sleep(30000)
        break
      }

      if (++actions % RETARGET_EVERY === 0 && pickTarget(ns) !== target) {
        ns.tprint('starter.js: found a better target, switching')
        break
      }
    }
  }
}

// One weaken/grow/hack action against the target, chosen by its state.
async function actOnce(ns, target) {
  const security = ns.getServerSecurityLevel(target)
  const minSecurity = ns.getServerMinSecurityLevel(target)
  const money = ns.getServerMoneyAvailable(target)
  const maxMoney = ns.getServerMaxMoney(target)

  if (security > minSecurity + WEAKEN_BUFFER) {
    await ns.weaken(target)
  } else if (money < maxMoney * MONEY_FULL_RATIO) {
    await ns.grow(target)
  } else {
    await ns.hack(target)
  }
}

// Most profitable server the player can root, or null when nothing qualifies.
function pickTarget(ns) {
  const skill = ns.getHackingLevel()
  const candidates = []

  for (const host of discoverNetwork(ns)) {
    if (host === 'home') continue
    try {
      // Purchased servers have moneyMax 0, so they drop out here too.
      const requiredLevel = ns.getServerRequiredHackingLevel(host)
      const maxMoney = ns.getServerMaxMoney(host)
      if (requiredLevel <= skill && maxMoney > 0) {
        candidates.push({ host, maxMoney })
      }
    } catch {
      // not hackable (or gone); skip
    }
  }

  candidates.sort((a, b) => b.maxMoney - a.maxMoney)

  for (const { host } of candidates) {
    if (ns.hasRootAccess(host) || tryRoot(ns, host)) {
      return host
    }
  }

  return null
}

// Opens whatever ports it can and nukes the server; true when rooted.
// The port programs are referenced explicitly (never via ns[fn]) so the
// game's static RAM calculator counts them: computed access slips past the
// static calculation, and the dynamic RAM check would then reject the calls.
function tryRoot(ns, host) {
  const openPort = (program, fn) => {
    if (!ns.fileExists(program, 'home')) return
    try {
      fn(host)
    } catch {
      // port already open or program refused; keep going
    }
  }
  openPort('BruteSSH.exe', ns.brutessh)
  openPort('FTPCrack.exe', ns.ftpcrack)
  openPort('relaySMTP.exe', ns.relaysmtp)
  openPort('HTTPWorm.exe', ns.httpworm)
  openPort('SQLInject.exe', ns.sqlinject)

  try {
    ns.nuke(host)
  } catch {
    return false
  }
  return ns.hasRootAccess(host)
}

// Breadth-first walk of the network, starting at home.
function discoverNetwork(ns) {
  const seen = new Set(['home'])
  const queue = ['home']
  const found = []

  while (queue.length > 0) {
    const host = queue.shift()
    found.push(host)
    for (const neighbour of ns.scan(host)) {
      if (!seen.has(neighbour)) {
        seen.add(neighbour)
        queue.push(neighbour)
      }
    }
  }

  return found
}

// vim: set ft=javascript :