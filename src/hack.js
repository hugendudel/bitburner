/** @param {NS} ns **/

// Hacks the target server again and again until it is nearly empty.
//
// Manual use:   run hack.js <target> [threads]
// starter.js starts it with the target as first argument; each thread runs
// its own loop, so more threads mean more parallel hacks.
export async function main(ns) {
  const target = ns.args[0]
  if (!target || !ns.serverExists(target)) {
    ns.tprint('Usage: run hack.js <target>')
    return
  }

  while (ns.getServerMoneyAvailable(target) > 1000) {
    await ns.hack(target)
  }

  ns.tprint(`hack.js: ${target} is dry, stopping`)
}

// vim: set ft=javascript :