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
| `starter.js` | The automation: picks the best server it can root, then keeps weaken/grow/hack workers running against it |
| `scan.js` | Prints a table of every server on the network (level, security, money, RAM, ports, root) |
| `hack.js` | Worker: hacks a target until it is nearly empty |
| `grow.js` | Worker: grows a target's money until it is full |
| `weaken.js` | Worker: weakens a target until its security is minimal |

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

Watch what it picks with `run scan.js` any time. Stop everything with
`kill starter.js` (and `stop`/`kill` for the workers, if you started any
manually).

`starter.js` works from the 8 GB `home` server alone: it earns root on the
best target it can reach, then spreads its workers to every server you have
root on. As your hacking level and cash grow, it automatically moves on to
richer servers.

The strategy is a deliberately simple starting point — one cycle every 20 s:
weaken while security is above minimum, grow while money is below ~95% of
maximum, hack when full. Tweak the constants at the top of `starter.js` to
make it more aggressive.

## Legacy scripts

The `legacy/` folder holds the automation from earlier sessions (spiders,
stock trading, gangs, Bladeburner, ...). They are kept as reference; nothing
in there is required for a new session.