/** @param {NS} ns **/

// One-time bootstrap for the starter suite: pulls every script from GitHub
// onto home (always the newest version) and launches the automation.
//
// Setup, once per game:
//   1. nano start.js   (on the home server)
//   2. paste this file's contents, save
//   3. run start.js
//
// Re-run start.js any time to update the suite in-game. start.js updates
// itself too: it is downloaded last, and wget only overwrites a file after
// a fully successful download (the running copy keeps executing from
// memory, so overwriting it mid-run is safe). A failed self-download only
// skips the bootstrap's own update; the suite still launches.

const BASE_URL = 'https://raw.githubusercontent.com/hugendudel/bitburner/master/src/'
const FILES = ['starter.js', 'agent.js', 'hacknet.js', 'cloud.js', 'scan.js', 'hack.js', 'grow.js', 'weaken.js', 'start.js']

export async function main(ns) {
  if (ns.getHostname() !== 'home') {
    ns.tprint('start.js must be run from the home server')
    return
  }

  // The ?ts= cache-buster makes sure wget never serves a stale copy.
  const stamp = new Date().getTime()
  let ok = true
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

  if (!ok) {
    ns.tprint('start.js: some suite files are missing, not launching starter.js')
    return
  }

  ns.tprint('start.js: suite downloaded, launching starter.js')
  ns.spawn('starter.js', 1)
}

// vim: set ft=javascript :