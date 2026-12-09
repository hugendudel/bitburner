/** @param {NS} ns **/

// Early-game automation — manager edition.
//
// Picks the server it can farm best (scored by expected income, not raw
// maxMoney), then places one self-directed agent.js worker on home and on
// every server it has root on.
// Each agent weakens/grows/hacks the target on its own; this script only
// manages: it re-evaluates the target and tops up agents every
// MANAGE_EVERY_MS.
//
// Why agents instead of doing the work here: Bitburner charges every script
// a 1.6 GB base plus the cost of every function it references. If this
// script also performed the actions, it would leave almost nothing on a
// fresh 8 GB home. Split this way the manager costs ~5.1 GB and each agent
// ~2.4 GB per thread. Every pass refills each host's free RAM, so RAM
// upgrades (home or cloud servers) are put to work within one cycle.
//
// Run (one thread):  run starter.js
// Stop:              kill starter.js
// Agents exit on their own after a while; kill them manually with:
//                    kill agent.js

const MANAGE_EVERY_MS = 90000  // re-evaluate target and top up agents this often
const AGENT_FILE = 'agent.js'
const AGENT_URL = 'https://raw.githubusercontent.com/hugendudel/bitburner/master/src/agent.js'

// Target of the previous pass. When it changes, the whole fleet is replaced,
// so no agent keeps working a stale target — and updated agent code reaches
// every host automatically.
let lastTarget = null
let noRoomWarned = false

export async function main(ns) {
  while (true) {
    if (!await ensureAgent(ns)) {
      ns.tprint('starter.js: agent.js missing and could not be downloaded, retrying in 60s')
      await ns.sleep(60000)
      continue
    }

    const target = pickTarget(ns)
    if (!target) {
      ns.tprint('starter.js: nothing hackable yet (level or ports too high), retrying in 60s')
      await ns.sleep(60000)
      continue
    }

    if (target !== lastTarget) {
      killAgents(ns)
      lastTarget = target
    }

    const placed = placeAgents(ns, target)
    if (placed > 0) {
      const fleet = fleetSummary(ns)
      ns.tprint(`starter.js: target ${target}, placed ${placed} thread(s) this pass (${fleet.threads} threads on ${fleet.hosts} hosts total)`)
    }

    await ns.sleep(MANAGE_EVERY_MS)
  }
}

// Makes sure agent.js is on this host. Older copies of the bootstrap
// (start.js) predate agent.js, so fetch it ourselves when missing: wget
// only writes after a fully successful download, so a failed fetch leaves
// the host untouched and the loop simply retries.
async function ensureAgent(ns) {
  if (ns.fileExists(AGENT_FILE)) return true
  ns.tprint(`starter.js: ${AGENT_FILE} missing here, downloading it from GitHub`)
  const stamp = new Date().getTime()
  return await ns.wget(`${AGENT_URL}?ts=${stamp}`, AGENT_FILE)
}

// Kills agent.js on every work host. The fleet is reborn at the current
// target on the placement pass right after; placeAgents re-copies agent.js
// from home, so this also rolls out updated agent code automatically.
// Kills by pid, found via ns.ps: ns.kill('agent.js', host) also matches on
// the script's arguments, so it would silently miss agents started with a
// target argument (the old fleet-replacement never actually replaced).
function killAgents(ns) {
  for (const host of workHosts(ns)) {
    try {
      for (const script of ns.ps(host)) {
        if (script.filename === AGENT_FILE) ns.kill(script.pid)
      }
    } catch {
      // nothing running there, or no permission; fine
    }
  }
}

// Summarizes the currently running agent fleet (for logs).
function fleetSummary(ns) {
  let hosts = 0
  let threads = 0
  for (const host of workHosts(ns)) {
    let onHost = 0
    try {
      for (const script of ns.ps(host)) {
        if (script.filename === AGENT_FILE) onHost += script.threads
      }
    } catch {
      // no access
    }
    if (onHost > 0) {
      hosts++
      threads += onHost
    }
  }
  return { hosts, threads }
}

// Fills every host with as many agent threads as its free RAM allows.
// Running agents already consume their share of RAM, so this tops hosts up
// automatically after RAM upgrades and leaves nothing wasted. Returns the
// total number of agent threads placed.
function placeAgents(ns, target) {
  const perThread = ns.getScriptRam(AGENT_FILE)
  if (!(perThread > 0)) {
    ns.tprint(`starter.js: cannot determine RAM cost of ${AGENT_FILE} (file is here, but the RAM calculation failed)`)
    return 0
  }

  let placed = 0
  const noRoom = []
  for (const host of workHosts(ns)) {
    const maxRam = ns.getServerMaxRam(host)
    const free = maxRam - ns.getServerUsedRam(host)
    const threads = Math.floor(free / perThread)
    if (threads < 1) {
      noRoom.push(`${host}: ${free.toFixed(1)} of ${maxRam} GB free`)
      continue
    }

    try {
      if (host !== 'home') {
        ns.scp([AGENT_FILE], host)
      }
      const pid = ns.exec(AGENT_FILE, host, threads, target)
      if (pid > 0) {
        placed += threads
      } else {
        ns.tprint(`starter.js: could not start ${AGENT_FILE} on ${host}`)
      }
    } catch (error) {
      ns.tprint(`starter.js: failed to start ${AGENT_FILE} on ${host} (${error})`)
    }
  }

  // Silent failure is confusing: say why nothing was placed — but only once,
  // or a fully-placed fleet re-warns every single pass.
  if (placed > 0) {
    noRoomWarned = false
  } else if (noRoom.length > 0 && !noRoomWarned) {
    const shown = noRoom.slice(0, 6).join(', ')
    const rest = noRoom.length > 6 ? `, +${noRoom.length - 6} more` : ''
    ns.tprint(`starter.js: target ${target}, but no host has room for an agent — free RAM: ${shown}${rest} (stale scripts? check with ps)`)
    noRoomWarned = true
  }

  return placed
}

// Hosts we may place agents on: home plus everything we have root on
// (purchased servers count — they are created with admin rights).
function workHosts(ns) {
  return discoverNetwork(ns).filter((host) => host === 'home' || ns.hasRootAccess(host))
}

// Best server to farm, or null when nothing qualifies. Every candidate the
// player is leveled for gets rooted (not just the first one that works):
// rooted servers double as agent hosts, and host size matters quadratically
// — a T-thread script runs T concurrent loops whose actions each use all T
// threads, so a 13-thread script is ~19x more powerful than three 3-thread
// scripts on the same RAM. Roots are cheap (port programs + nuke, no delay),
// so rooting everything is pure upside.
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
        if (!ns.hasRootAccess(host)) tryRoot(ns, host)
        const minSecurity = ns.getServerMinSecurityLevel(host)
        const growth = ns.getServerGrowth(host)
        candidates.push({ host, score: farmScore(skill, requiredLevel, maxMoney, minSecurity, growth) })
      }
    } catch {
      // not hackable (or gone); skip
    }
  }

  candidates.sort((a, b) => b.score - a.score)

  // Best candidate we actually hold root on.
  for (const { host } of candidates) {
    if (ns.hasRootAccess(host)) return host
  }

  return null
}

// Sustained dollars-per-second of farming a server, mirroring the game's own
// formulas (Server/formulas/grow.ts, Hacking.ts). In steady state the fleet's
// income equals how fast it can regrow the server's money — hack drain and
// grow refill balance out — so a server is only as good as its weakest link:
// the minimum of (a) grow throughput: serverGrowth * money cap / grow time,
// and (b) hack throughput: hack percent * money cap / hack time. A rich cap
// with slow growth or high security is a trap: its money cannot be regrown
// fast enough to keep hacking it. Uses the minimum security level — a stable
// value — so targets do not flip back and forth as agents move security.
// Validated against a discrete-event simulation of the game's exact formulas:
// the ranking matches measured income (e.g. phantasy ~$1.6M/s vs sigma-
// cosmetics ~$0.3M/s for the same fleet).
function farmScore(skill, requiredLevel, maxMoney, minSecurity, serverGrowth) {
  // Growth log per thread, capped exactly like calculateServerGrowthLog.
  const growthLog = Math.min(Math.log1p(0.03 / minSecurity), 0.00349388925425578) * (serverGrowth / 100)
  // Hack and grow times (calculateHackingTime / calculateGrowTime).
  const hackTime = (5 * (2.5 * (requiredLevel * minSecurity) + 500)) / (skill + 50)
  const growTime = 3.2 * hackTime
  const percent = ((100 - minSecurity) / 100) * ((skill - requiredLevel + 1) / skill) / 240
  const growCapacity = (growthLog * maxMoney) / growTime
  const hackCapacity = (percent * maxMoney) / hackTime
  return Math.min(growCapacity, hackCapacity)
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