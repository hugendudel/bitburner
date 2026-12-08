/** @param {NS} ns **/

// Weakens the target server until its security is back to minimum.
//
// Manual use:   run weaken.js <target> [threads]
// starter.js starts it with the target as first argument.
export async function main(ns) {
  const target = ns.args[0]
  if (!target || !ns.serverExists(target)) {
    ns.tprint('Usage: run weaken.js <target>')
    return
  }

  while (ns.getServerSecurityLevel(target) > ns.getServerMinSecurityLevel(target)) {
    await ns.weaken(target)
  }

  ns.tprint(`weaken.js: ${target} security is minimal, stopping`)
}

// vim: set ft=javascript :