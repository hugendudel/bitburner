/** @param {NS} ns **/

// Minimal bootstrap for fresh / low-RAM games — the smallest entry point.
//
// Limited functionality on purpose (keeps this file's RAM cost near the
// minimum so it always fits on the 8 GB starting home):
//   1. download the whole suite from GitHub (newest versions),
//   2. hand over to the full orchestrator (start.js) when it fits in RAM,
//      otherwise start the farm (starter.js) directly.
//
// The hand-over uses ns.spawn, which kills THIS script before launching the
// child, so the child gets the whole server's RAM back. That is why the
// "does start.js fit" check measures free RAM excluding this script.
//
// Setup, once per game:
//   1. nano early-start.js   (on the home server)
//   2. paste this file's contents, save
//   3. run early-start.js
//
// Re-run any time to refresh the suite. Like start.js it updates itself:
// it is downloaded last, and wget only overwrites after a fully successful
// download, so the running copy is never corrupted mid-run.

const BASE_URL = 'https://raw.githubusercontent.com/hugendudel/bitburner/master/src/'
const FILES = ['starter.js', 'agent.js', 'hacknet.js', 'cloud.js', 'scan.js', 'hack.js', 'grow.js', 'weaken.js', 'contract.js', 'start.js', 'early-start.js']

export async function main(ns) {
  if (ns.getHostname() !== 'home') {
    ns.tprint('early-start.js must be run from the home server')
    return
  }

  // The ?ts= cache-buster makes sure wget never serves a stale copy.
  const stamp = new Date().getTime()
  let ok = true
  for (const file of FILES) {
    const downloaded = await ns.wget(`${BASE_URL}${file}?ts=${stamp}`, file)
    if (!downloaded) {
      if (file === 'early-start.js') {
        ns.tprint('early-start.js: could not update itself (not critical, continuing)')
      } else {
        ns.tprint(`early-start.js: FAILED to download ${file} (is the repo public?)`)
        ok = false
      }
    }
  }

  if (!ok) {
    ns.tprint('early-start.js: some suite files are missing, not launching anything')
    return
  }

  // Hand over to the full orchestrator when it fits; spawn frees this
  // script's RAM first, so compare against free RAM without this script.
  const startRam = ns.getScriptRam('start.js')
  const selfRam = ns.getScriptRam('early-start.js')
  const maxRam = ns.getServerMaxRam('home')
  const usedRam = ns.getServerUsedRam('home')
  const freeWithoutSelf = maxRam - (usedRam - selfRam)

  if (startRam > 0 && freeWithoutSelf >= startRam) {
    ns.tprint(`early-start.js: start.js fits (${startRam} of ${freeWithoutSelf} GB), handing over`)
    ns.spawn('start.js', 1, 'no-download')
    return
  }

  // Fallback: farm only. Never start a second manager — the running one
  // keeps the old code until it is replaced, so say how to restart cleanly.
  if (ns.isRunning('starter.js', 'home')) {
    ns.tprint('early-start.js: suite files updated, but starter.js is already running on home')
    ns.tprint('early-start.js: to restart cleanly: kill starter.js, then run early-start.js again')
    return
  }

  ns.tprint(`early-start.js: start.js does not fit (${startRam} of ${freeWithoutSelf} GB free), starting starter.js only`)
  ns.spawn('starter.js', 1)
}

// vim: set ft=javascript :
