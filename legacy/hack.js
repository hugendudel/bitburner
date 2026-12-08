export async function main(ns) {
  const target = ns.args[0]
  const threads = ns.args[1]
  const delay = ns.args[2]

  if (!target || !threads) {
    ns.print('Usage: hack.js <target> <threads> [delay]')
    ns.exit()
  }

  if (!ns.serverExists(target)) {
    ns.print(`Error: Server ${target} does not exist`)
    ns.exit()
  }

  if (delay && delay > 0) {
    await ns.asleep(delay)
  }

  try {
    ns.print(`Starting operation: hack on ${target} in ${threads} threads`)
    await ns.hack(target, { threads, stock: true })
  } catch (error) {
    ns.print(`Error during hack on ${target}: ${error}`)
  }
  ns.exit()
}

// vim: set ft=javascript :
