/** @param {NS} ns **/

// Grows the target server's money until it is (almost) full.
//
// Manual use:   run grow.js <target> [threads]
// starter.js starts it with the target as first argument.
export async function main(ns) {
  const target = ns.args[0]
  if (!target || !ns.serverExists(target)) {
    ns.tprint('Usage: run grow.js <target>')
    return
  }

  const maxMoney = ns.getServerMaxMoney(target)
  while (ns.getServerMoneyAvailable(target) < maxMoney * 0.99) {
    await ns.grow(target)
  }

  ns.tprint(`grow.js: ${target} is full, stopping`)
}

// vim: set ft=javascript :