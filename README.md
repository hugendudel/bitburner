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
| `starter.js` | The manager: picks the best server it can root, then places `agent.js` workers on home and every rooted server; re-targets as you level up |
| `agent.js` | The worker: weakens/grows/hacks its target on autopilot until it is time to be replaced |
| `hacknet.js` | Auto-buys hacknet upgrades by best $/s-per-$ ROI (run manually; see header) |
| `cloud.js` | Auto-buys/upgrades purchased cloud servers (run manually; see header) |
| `scan.js` | Prints a table of every server on the network (level, security, money, RAM, ports, root) |
| `hack.js` | Standalone tool: hacks a target until it is nearly empty |
| `grow.js` | Standalone tool: grows a target's money until it is full |
| `weaken.js` | Standalone tool: weakens a target until its security is minimal |

### Quick start (auto-pull)

1. On your `home` server, create `start.js` (`nano start.js`) and paste the
   contents of [`src/start.js`](src/start.js) from this repository.
2. Run it:

   ```
   run start.js
   ```

   It downloads the whole suite into the game — always the newest version from
   this repository — and launches `starter.js`. Re-run `start.js` any time to
   update the in-game copy; it updates itself too (it is downloaded last, and
   `wget` only overwrites a file after a fully successful download, so the
   running copy is never corrupted mid-run).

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