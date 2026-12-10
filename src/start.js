/** @param {NS} ns **/

// Orchestrator for the starter suite: pulls every script from GitHub onto
// home (always the newest version), clears the network of running scripts,
// then launches the component set that fits the current BitNode.
//
// Recommended entry point is early-start.js (tiny, fits the 8 GB starting
// home); it downloads the suite and spawns this script when it fits. Running
// start.js directly works too on homes big enough for it (~8.5 GB).
//
// Setup, once per game:
//   1. nano early-start.js   (on the home server)
//   2. paste early-start.js's contents, save
//   3. run early-start.js
//
// Re-run any time to update the suite in-game and restart cleanly. Both
// files update themselves: they are downloaded last, and wget only overwrites
// a file after a fully successful download (the running copy keeps executing
// from memory, so overwriting it mid-run is safe). A failed self-download
// only skips the bootstrap's own update; the suite still launches.
//
// Launch order matters: components (hacknet.js, cloud.js) are started BEFORE
// starter.js, because the manager immediately fills every host's free RAM with
// agent threads — started second, they would not fit. When placing a component
// its host must also have room left for starter.js, so a small home never ends
// up with components but no farm.

const BASE_URL = 'https://raw.githubusercontent.com/hugendudel/bitburner/master/src/'
const FILES = ['starter.js', 'agent.js', 'hacknet.js', 'cloud.js', 'scan.js', 'hack.js', 'grow.js', 'weaken.js', 'contract.js', 'start.js', 'early-start.js']

// Component set per BitNode (ns.getResetInfo().currentNode). Every node gets
// starter.js + agent.js (the farm works everywhere); extra components are
// listed here. Add entries as new nodes get their own scripts.
//   file: script to run (must be in FILES)
//   args: arguments passed to the script
// Host fit is checked at launch via ns.getScriptRam, so no RAM numbers need
// to be maintained here.
const COMPONENTS = {
  1: [
    // Hacknet income pump: no args = buy by best ROI, no cap. Wiped by aug
    // installs, so it is an income pump, not an investment.
    { file: 'hacknet.js', args: [] },
    // Cloud server buyer: keep $5M back for relaySMTP ($5M, dark web).
    // Wiped by aug installs too.
    { file: 'cloud.js', args: [5000000] },
    // Contract solver: watches for new coding contracts and solves them
    // within minutes (~22 GB; needs no root, so company-server contracts
    // work too). Skipped automatically on homes too small to hold it —
    // run `contract.js` manually there.
    { file: 'contract.js', args: ['watch'] },
  ],
}

export async function main(ns) {
  if (ns.getHostname() !== 'home') {
    ns.tprint('start.js must be run from the home server')
    return
  }

  // 'no-download' (passed by early-start.js, which just fetched the suite):
  // skip the download phase and go straight to clearing + launching.
  const skipDownload = ns.args[0] === 'no-download'

  // The ?ts= cache-buster makes sure wget never serves a stale copy.
  const stamp = new Date().getTime()
  let ok = true
  if (!skipDownload) {
    for (const file of FILES) {
      const downloaded = await ns.wget(`${BASE_URL}${file}?ts=${stamp}`, file)
      if (!downloaded) {
        if (file === 'start.js') {
          ns.tprint('start.js: could not update itself (not critical, continuing)')
        } else {
          ns.tprint(`start.js: FAILED to download ${file} (is the repo public?)`)
          ok = false
        }
      }
    }
  }

  if (!ok) {
    ns.tprint('start.js: some suite files are missing, not launching anything')
    return
  }

  const node = detectNode(ns)
  ns.tprint(`start.js: suite ${skipDownload ? 'already downloaded, ' : ''}current BitNode: ${node ?? 'unknown'}`)

  clearNetwork(ns)

  // Components first (they need the free RAM), manager last.
  const components = COMPONENTS[node] ?? []
  if (node == null) {
    ns.tprint('start.js: could not detect the BitNode, starting starter.js only')
  } else if (components.length === 0) {
    ns.tprint(`start.js: no extra components defined for BitNode ${node}, starting starter.js only`)
  }
  for (const comp of components) {
    launchComponent(ns, comp)
  }

  // spawn (not exec): kills start.js first, so starter.js gets this
  // script's RAM back — essential when home is only barely big enough.
  ns.tprint('start.js: launching starter.js')
  ns.spawn('starter.js', 1)
}

// Current BitNode number via the reset info, or null when unavailable.
function detectNode(ns) {
  try {
    const info = ns.getResetInfo()
    return info && typeof info.currentNode === 'number' ? info.currentNode : null
  } catch {
    return null
  }
}

// Kills every running script on every reachable host (the scan covers home,
// the purchased servers and everything rooted). The safety guard in ns.killall
// spares this script's own pid, so start.js survives its own clear-out.
// Hosts we cannot touch are skipped silently.
function clearNetwork(ns) {
  let killed = 0
  for (const host of discoverNetwork(ns)) {
    try {
      if (ns.killall(host)) killed++
    } catch {
      // no access (or nothing there); fine
    }
  }
  if (killed > 0) ns.tprint(`start.js: cleared running scripts on ${killed} host(s)`)
}

// Runs one component on the host with the most free RAM that can fit it,
// purchased servers first in the candidate list. Copies the file there if the
// host is not home. Skips (with a message) when no host has room — the farm
// must never lose its manager to a component.
//
// Fit rules differ per host: starter.js is always spawned on home (and the
// spawn kills start.js first, freeing its RAM), so only home must keep room
// for starter.js. Other hosts just need room for the component itself.
// Components placed on home by earlier calls are already reflected in
// getServerUsedRam, so no extra bookkeeping is needed.
function launchComponent(ns, comp) {
  const perThread = ns.getScriptRam(comp.file)
  const starterRam = ns.getScriptRam('starter.js')
  const selfRam = ns.getScriptRam('start.js') // our own footprint (1 thread)
  if (!(perThread > 0) || !(starterRam > 0) || !(selfRam > 0)) {
    ns.tprint(`start.js: cannot determine RAM costs, skipping ${comp.file}`)
    return
  }

  const hosts = [...ns.cloud.getServerNames(), 'home']
  let best = null
  let bestFree = 0
  for (const host of hosts) {
    let free = 0
    try {
      free = ns.getServerMaxRam(host) - ns.getServerUsedRam(host)
    } catch {
      continue
    }
    if (host === 'home') {
      // The component itself must fit, and after it lands and start.js is
      // spawned away (freeing selfRam), starter.js plus a 1 GB margin must
      // still fit on home.
      const roomLeft = free + selfRam - perThread - starterRam - 1
      if (free >= perThread + 1 && roomLeft >= 0 && free > bestFree) {
        best = host
        bestFree = free
      }
    } else if (free >= perThread + 1 && free > bestFree) {
      best = host
      bestFree = free
    }
  }

  if (!best) {
    ns.tprint(`start.js: no host can fit ${comp.file} (${perThread} GB) with starter.js room left, skipping (run it manually later)`)
    return
  }

  try {
    if (best !== 'home') ns.scp([comp.file], best)
    const pid = ns.exec(comp.file, best, 1, ...comp.args)
    if (pid > 0) {
      ns.tprint(`start.js: launched ${comp.file} on ${best} (pid ${pid}, ${bestFree} GB free there)`)
    } else {
      ns.tprint(`start.js: could not launch ${comp.file} on ${best}`)
    }
  } catch (error) {
    ns.tprint(`start.js: failed to launch ${comp.file} on ${best} (${error})`)
  }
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
