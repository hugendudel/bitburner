/** @param {NS} ns **/

// Walks the whole network starting at home and prints an overview of every
// server: required hacking skill, security, money, RAM, open ports and root.
//
// Manual use:   run scan.js
export async function main(ns) {
  const rows = []

  for (const host of discoverNetwork(ns)) {
    try {
      const info = ns.getServer(host)
      rows.push({
        host,
        ip: info.ip ?? '?',
        requiredLevel: ns.getServerRequiredHackingLevel(host),
        security: ns.getServerSecurityLevel(host),
        money: ns.getServerMoneyAvailable(host),
        maxMoney: ns.getServerMaxMoney(host),
        ramUsed: ns.getServerUsedRam(host),
        ramMax: ns.getServerMaxRam(host),
        ports: ns.getServerNumPortsRequired(host),
        root: ns.hasRootAccess(host)
      })
    } catch {
      // server vanished mid-scan; skip it
    }
  }

  rows.sort((a, b) => a.requiredLevel - b.requiredLevel || a.host.localeCompare(b.host))

  ns.tprintf(
    '%-18s %-15s %5s %7s %21s %15s %6s %5s',
    'HOST', 'IP', 'REQ', 'SEC', 'MONEY (avail/max)', 'RAM (used/max)', 'PORTS', 'ROOT'
  )
  for (const row of rows) {
    ns.tprintf(
      '%-18s %-15s %5d %7.2f %11s / %-9s %7s / %-7s %6d %5s',
      row.host,
      row.ip,
      row.requiredLevel,
      row.security,
      '$' + ns.format.number(row.money, 1),
      '$' + ns.format.number(row.maxMoney, 1),
      ns.format.ram(row.ramUsed, 1),
      ns.format.ram(row.ramMax, 1),
      row.ports,
      row.root ? 'yes' : '-'
    )
  }

  ns.tprint(`${rows.length} servers reachable from home`)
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