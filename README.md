# Bitburner scripts collection

Welcome to my log of [Bitburner](https://danielyxie.github.io/bitburner/) scripts. They are written using the in-game language of NetscriptJS, which is a mutation of Javascript.

If you want to play the game itself - click on the name above.

## Repository layout

- `src/` — the current script suite, written for a fresh game session
- `legacy/` — scripts from previous game sessions, kept for reference

## The starter suite (`src/`)

A minimal early-game set, dependency-free — every script stands on its own.
Written against the current Bitburner v3 API (the `ns.cloud`, `ns.format` and
`ns.ui` interfaces included). `start.js` pulls the whole suite for you:

| Script | What it does |
| --- | --- |
| `early-start.js` | The minimal entry point (~3.9 GB, fits the 8 GB starting home): downloads the suite, then hands over to `start.js` if it fits, otherwise starts `starter.js` alone |
| `start.js` | The orchestrator: downloads/refreshes the suite, clears every running script on the network, then launches the per-BitNode component set (`hacknet.js`, `cloud.js`, ...) followed by `starter.js` |
| `starter.js` | The manager: picks the best server it can root, then places `agent.js` workers on home and every rooted server; re-targets as you level up |
| `agent.js` | The worker: weakens/grows/hacks its target on autopilot until it is time to be replaced |
| `hacknet.js` | Auto-buys hacknet upgrades by best $/s-per-$ ROI (run manually; see header) |
| `cloud.js` | Auto-buys/upgrades purchased cloud servers (run manually; see header) |
| `scan.js` | Prints a table of every server on the network (level, security, money, RAM, ports, root) |
| `contract.js` | Solves every coding contract on the network (~22 GB; the contract APIs need no root, so company-server contracts work too). One pass: `run contract.js`; keeps watching: `run contract.js watch` (start.js launches it automatically on BN1) |
| `hack.js` | Standalone tool: hacks a target until it is nearly empty |
| `grow.js` | Standalone tool: grows a target's money until it is full |
| `weaken.js` | Standalone tool: weakens a target until its security is minimal |

### Quick start (auto-pull)

1. On your `home` server, create `early-start.js` (`nano early-start.js`) and
   paste the contents of [`src/early-start.js`](src/early-start.js) from this
   repository.
2. Run it:

   ```
   run early-start.js
   ```

   It downloads the whole suite into the game — always the newest version from
   this repository — then hands over based on what fits in RAM. `ns.spawn`
   kills the spawning script first, so the child gets its RAM back; that is
   why the tiny `early-start.js` (~3.9 GB) can always run, even on the 8 GB
   starting home:

   - If the full orchestrator `start.js` (~8.5 GB) fits, it takes over: it
     clears every running script on the network, then launches the component
     set for the current BitNode (detected via
     `ns.getResetInfo().currentNode`). On BitNode 1 that is `hacknet.js` and
     `cloud.js` on the roomiest hosts, plus `starter.js` last — the manager
     fills every leftover host with agent threads, so it goes last or the
     components would not fit. Other BitNodes currently get `starter.js`
     only; add entries to `COMPONENTS` in `start.js` as new nodes get scripts.
   - If it does not fit (small home), `early-start.js` starts `starter.js`
     alone (the farm works everywhere; the income components simply do not fit
     yet). It never starts a second manager — if `starter.js` is already
     running, it tells you to `kill starter.js` and re-run for a clean restart.

   Re-run `early-start.js` any time to update the in-game copy and restart
   cleanly. It updates itself too (it is downloaded last, and `wget` only
   overwrites a file after a fully successful download, so the running copy is
   never corrupted mid-run). `start.js` can also be run directly on homes big
   enough for it — same clear-and-launch behaviour, minus the download skip.

   `starter.js` also heals itself: if `agent.js` is missing on the host it
   runs on, it downloads it from this repository before placing any agents.
   So an outdated `start.js` in the game never leaves the suite broken —
   the next `run start.js` pulls the self-healing manager, which fetches
   whatever is still missing.

### Manual install

Alternatively, copy the files in `src/` into the game yourself (create each
file on `home` and paste, or drag-and-drop), then run the automation from home:

```
run starter.js
```

Watch what it picks with `run scan.js` any time. Stop it with `kill starter.js`.

`starter.js` works from the 8 GB `home` server alone: it earns root on the
best target it can reach, then puts an `agent.js` worker on home and on every
server you have root on. Each agent works its target on autopilot — weaken
while security is above minimum, grow while money is below 90% of maximum, hack
above that. (The high threshold matters: in steady state income equals grow
throughput times the money share the fleet holds, so hacking near-full pays
far more than skimming a near-empty server.) As your hacking level grows, the
manager moves everyone to richer servers.

The split exists because of how Bitburner counts RAM: every script costs a
1.6 GB base plus the cost of every function it references. The manager needs
~5.1 GB (it carries the scanning, rooting and placement), each agent ~2.4 GB
per thread. Every pass refills each host's free RAM with agent threads, so
RAM upgrades — for home or for a cloud server — are put to work within one
management cycle, and hosts too small for a single agent simply sit out.
Whenever the target changes the manager replaces the whole fleet (agents also
exit on their own after ~300 actions as a safety net), so nothing runs forever
on a stale target and updated agents reach every host automatically.

Every action uses all of the script's threads, so threads equal power: on a
bigger server the manager automatically places more agent threads there. The
standalone worker scripts (`hack.js`, `grow.js`, `weaken.js`) remain handy
manual tools — `run hack.js n00dles 4`. Tweak the constants at the top of
`starter.js` and `agent.js` to change the appetite.

## Legacy scripts

The `legacy/` folder holds the automation from earlier sessions (spiders,
stock trading, gangs, Bladeburner, ...). They are kept as reference; nothing
in there is required for a new session.