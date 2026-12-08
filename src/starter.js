/** @param {NS} ns **/

// Early-game automation for a fresh save.
//
// Picks the most profitable server it is able to root, then keeps hack.js /
// grow.js / weaken.js workers running against it on home and every rooted
// server:
//
//   1. security above minimum   -> weaken workers
//   2. money below ~95% of max -> grow workers
//   3. money full              -> hack workers
//
// Run from home:   run starter.js
// Stop it with:    kill starter.js   (from the home console)

const CYCLE_MS = 20000                    // how often the strategy is re-evaluated
const MONEY_FULL_RATIO = 0.95             // target counts as "full" above this share
const WEAKEN_SECURITY_PER_THREAD = 0.05   // base security per weaken thread; extra CPU cores
                                          // only weaken faster, so this stays conservative
const HACK_PROGRAMS = {
  'BruteSSH.exe': 'brutessh',
  'FTPCrack.exe': 'ftpcrack',
  'relaySMTP.exe': 'relaysmtp',
  'HTTPWorm.exe': 'httpworm',
  'SQLInject.exe': 'sqlinject'
}

export async function main(ns) {
  if (ns.getHostname() !== 'home') {
    ns.tprint('starter.js must be run from the home server')
    return
  }

  while (true) {
    const target = pickTarget(ns)
    if (target) {
      await runCycle(ns, target)
      await ns.sleep(CYCLE_MS)
    } else {
      ns.tprint('starter.js: nothing hackable yet (level or ports too high), retrying in 60s')
      await ns.sleep(60000)
    }
  }
}

// Most profitable server the player can root, or null when nothing qualifies.
function pickTarget(ns) {
  const skill = ns.getHackingLevel()
  const owned = new Set(ns.cloud.getServerNames())

  const candidates = discoverNetwork(ns)
    .filter((host) => host !== 'home' && !owned.has(host))
    .filter((host) => {
      try {
        return ns.getServerRequiredHackingLevel(host) <= skill && ns.getServerMaxMoney(host) > 0
      } catch {
        return false
      }
    })
    .sort((a, b) => ns.getServerMaxMoney(b) - ns.getServerMaxMoney(a))

  for (const host of candidates) {
    if (ns.hasRootAccess(host) || tryRoot(ns, host)) {
      return host
    }
  }

  return null
}

// Opens whatever ports it can and nukes the server; true when rooted.
function tryRoot(ns, host) {
  for (const [file, fn] of Object.entries(HACK_PROGRAMS)) {
    if (ns.fileExists(file, 'home')) {
      try {
        ns[fn](host)
      } catch {
        // port already open or program refused; keep trying the others
      }
    }
  }

  try {
    ns.nuke(host)
  } catch {
    return false
  }
  return ns.hasRootAccess(host)
}

// One strategy cycle: inspect the target, top up the workers it needs.
async function runCycle(ns, target) {
  const security = ns.getServerSecurityLevel(target)
  const minSecurity = ns.getServerMinSecurityLevel(target)
  const money = ns.getServerMoneyAvailable(target)
  const maxMoney = ns.getServerMaxMoney(target)

  // Servers we may place workers on: home plus everything we have root on.
  const hosts = discoverNetwork(ns)
    .filter((host) => host === 'home' || ns.hasRootAccess(host))

  // Worker threads already running against this target.
  const running = { 'hack.js': 0, 'grow.js': 0, 'weaken.js': 0 }
  for (const host of hosts) {
    for (const proc of ns.ps(host)) {
      if (proc.filename in running && proc.args[0] === target) {
        running[proc.filename] += proc.threads
      }
    }
  }

  const excessSecurity = security - minSecurity
  if (excessSecurity > 0) {
    const needed = Math.ceil(excessSecurity / WEAKEN_SECURITY_PER_THREAD) - running['weaken.js']
    if (needed > 0) {
      spawnWorkers(ns, 'weaken.js', target, needed, hosts)
    }
    ns.tprint(`starter.js: ${target} security ${security.toFixed(2)} (min ${minSecurity.toFixed(2)}), weakening`)
  } else if (money < maxMoney * MONEY_FULL_RATIO) {
    spawnWorkers(ns, 'grow.js', target, Infinity, hosts)
    ns.tprint(`starter.js: ${target} money $${ns.format.number(money, 1)} of $${ns.format.number(maxMoney, 1)}, growing`)
  } else {
    spawnWorkers(ns, 'hack.js', target, Infinity, hosts)
    ns.tprint(`starter.js: ${target} is full, hacking`)
  }
}

// Spawns up to `wanted` threads of `script` against `target`, spread over
// every host with free RAM. `wanted` may be Infinity to use all free RAM.
function spawnWorkers(ns, script, target, wanted, hosts) {
  const perThread = ns.getScriptRam(script)
  if (!(perThread > 0)) {
    ns.tprint(`starter.js: cannot determine RAM cost of ${script} (is it on home?)`)
    return
  }
  let remaining = wanted

  for (const host of hosts) {
    if (remaining <= 0) break

    const free = ns.getServerMaxRam(host) - ns.getServerUsedRam(host)
    const fits = Math.floor(free / perThread)
    const use = Math.min(fits, remaining)
    if (use <= 0) continue

    try {
      if (host !== 'home') {
        ns.scp([script], host)
      }
      const pid = ns.exec(script, host, use, target)
      if (pid === 0) {
        ns.tprint(`starter.js: could not start ${script} on ${host} (not enough RAM?)`)
      } else {
        remaining -= use
      }
    } catch {
      // host disappeared or access lost; try the next one
    }
  }

  if (remaining > 0 && remaining !== Infinity) {
    ns.tprint(`starter.js: not enough RAM for ${remaining} more ${script} threads`)
  }
}

// Breadth-first walk of the network, starting at home. (Duplicated in
// scan.js on purpose: every script here stays standalone and copy-pasteable.)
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