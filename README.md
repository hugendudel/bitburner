# Bitburner scripts collection

Welcome to my log of [Bitburner](https://danielyxie.github.io/bitburner/) scripts. They are written using the in-game language of NetscriptJS, which is a mutation of Javascript.

If you want to play the game itself - click on the name above.

## Repository layout

- `src/` — the current script suite, written for a fresh game session
- `legacy/` — scripts from previous game sessions, kept for reference

## The starter suite (`src/`)

A minimal early-game set, dependency-free — every script stands on its own.
Written against the current Bitburner v3 API (the `ns.cloud`, `ns.format` and
`ns.ui` interfaces included). Put all five files on your `home` server and
you're ready:

| Script | What it does |
| --- | --- |
| `starter.js` | The automation: picks the best server it can root, then works it directly — weaken, grow, hack — moving to richer servers as you level up |
| `scan.js` | Prints a table of every server on the network (level, security, money, RAM, ports, root) |
| `hack.js` | Standalone tool: hacks a target until it is nearly empty |
| `grow.js` | Standalone tool: grows a target's money until it is full |
| `weaken.js` | Standalone tool: weakens a target until its security is minimal |

### Quick start (auto-pull)

1. On your `home` server, create `start.js` (`nano start.js`) and paste the
   contents of [`start.js`](start.js) from this repository.
2. Run it:

   ```
   run start.js
   ```

   It downloads the whole suite into the game — always the newest version from
   this repository — and launches `starter.js`. Re-run `start.js` any time to
   update the in-game copy.

### Manual install

Alternatively, copy `starter.js`, `scan.js`, `hack.js`, `grow.js` and
`weaken.js` into the game yourself (create each file on `home` and paste, or
drag-and-drop), then run the automation from home:

```
run starter.js
```

Watch what it picks with `run scan.js` any time. Stop it with `kill starter.js`.

`starter.js` works from the 8 GB `home` server alone: it earns root on the
best target it can reach, then works it — weaken while security is above
minimum, grow while money is below ~95% of maximum, hack when full. As your
hacking level grows, it automatically moves on to richer servers.

It performs the actions itself instead of spawning worker scripts, because
Bitburner charges every script a 1.6 GB base RAM cost plus the cost of every
function it references — a controller that spawned workers would barely leave
room for anything on a fresh save. The flip side: `starter.js` is portable.
Copy it to any server with spare RAM and run it there. Every action uses all
of the script's threads, so `run starter.js 3` on a bigger server is roughly
three times as powerful (and costs three times the RAM).

The worker scripts (`hack.js`, `grow.js`, `weaken.js`) remain handy
standalone tools — `run hack.js n00dles 4` — even though `starter.js` no
longer spawns them. Tweak the constants at the top of `starter.js` to change
its appetite.

## Legacy scripts

The `legacy/` folder holds the automation from earlier sessions (spiders,
stock trading, gangs, Bladeburner, ...). They are kept as reference; nothing
in there is required for a new session.