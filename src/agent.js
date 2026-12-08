/** @param {NS} ns **/

// Self-directed worker, placed by starter.js (or run manually:
// run agent.js <target> [threads]).
//
// Loops on one target, choosing the action from the server's state:
//   1. security above minimum + buffer -> weaken
//   2. money below ~95% of max        -> grow
//   3. otherwise                      -> hack
//
// Every action uses all of the script's threads, so more threads mean more
// power (and more RAM). Static cost is ~2.55 GB per thread: the game charges
// a 1.6 GB base plus every function referenced here — keep it lean.
//
// The agent exits on its own after MAX_ACTIONS, so starter.js can replace it
// with a fresher one (possibly on a better target) at the next pass.

const WEAKEN_BUFFER = 0.15     // weaken once security is this far above minimum
const MONEY_FULL_RATIO = 0.95  // target counts as "full" above this share
const MAX_ACTIONS = 300        // then exit, so the manager can respawn us

export async function main(ns) {
  const target = ns.args[0]
  if (!target) {
    ns.tprint('Usage: run agent.js <target>')
    return
  }

  ns.tprint(`agent.js: working ${target}`)
  let actions = 0

  while (actions < MAX_ACTIONS) {
    try {
      const security = ns.getServerSecurityLevel(target)
      const minSecurity = ns.getServerMinSecurityLevel(target)
      const money = ns.getServerMoneyAvailable(target)
      const maxMoney = ns.getServerMaxMoney(target)

      if (security > minSecurity + WEAKEN_BUFFER) {
        await ns.weaken(target)
      } else if (money < maxMoney * MONEY_FULL_RATIO) {
        await ns.grow(target)
      } else {
        await ns.hack(target)
      }
    } catch (error) {
      ns.tprint(`agent.js: action on ${target} failed (${error}), exiting`)
      return
    }
    actions++
  }

  ns.tprint(`agent.js: ${actions} actions on ${target} done, exiting`)
}

// vim: set ft=javascript :