# AGENTS.md — working in this repo

Instructions for AI agents (and humans) working on the Bitburner automation
suite. Auto-loaded by OpenCode — keep it about *how to work here*, never about
*what the current game state is*.

- **Plan of record:** `STRATEGY.md` (long-term strategy, phases, the seven
  answers). **User-facing docs:** `README.md`.
- **Never record live game state in any document.** It changes every minute —
  the old `HANDOFF.md` snapshot was wrong within hours (home RAM, cash, fleet
  size and contract list all moved between two fetches minutes apart). Fetch
  state live instead (see *Live game access*). Progress lives in `git log`.

## Repo conventions

- Every file in `src/` is **standalone**: no shared imports, individually
  wget-able into the game. Never add cross-file imports.
- **v3 API only** (`ns.cloud.*`, `ns.format.number`, ...). When unsure about an
  API, check `src/utils/APIBreaks/` and `src/NetscriptFunctions/` in the
  official source.
- **RAM cost = 1.6 GB base + SUM of every distinct `ns.*` function referenced**
  (not the max per call). Keep the function set minimal, especially in entry
  points that must fit the 8 GB starting home.
- Verify every API/behavior claim two ways before committing:
  1. the official game source at
     `/home/harm/git/github/bitburner-official/bitburner-src`, and
  2. the live game through the bridge (`calculateRam`, or run a probe script).
- Deploy = `git push` (the game wgets from `raw.githubusercontent.com`); see
  *Live game access* below.

## What's built (repo: github.com/hugendudel/bitburner, branch master)

- `src/early-start.js` — minimal entry point (~3.9 GB, fits the 8 GB starting
  home): wgets the whole suite from GitHub (self-updates), then hands over —
  `ns.spawn` kills the spawner first so the child gets its RAM back. If
  `start.js` (~8.5 GB) fits it spawns `start.js no-download`; otherwise it
  starts `starter.js` alone (and never starts a second manager — if one is
  already running it tells you to kill + re-run).
- `src/start.js` — orchestrator (~8.5 GB): wgets/refreshes the suite (or skips
  it with the `no-download` arg), detects the BitNode via
  `ns.getResetInfo().currentNode`, `killall`s every running script on the whole
  scanned network, then launches the per-BitNode `COMPONENTS` set (BN1:
  `hacknet.js` + `cloud.js 5000000`) on the roomiest hosts — each placement
  keeps room for `starter.js` on home — and finally `spawn`s `starter.js`.
  Other BitNodes get `starter.js` only until entries are added to COMPONENTS.
- `src/starter.js` — manager (~5.1 GB): discovers the network, roots **every**
  candidate the player is leveled for (port programs + nuke — roots are free
  and rooted servers double as agent hosts), scores targets by sustained
  income (`farmScore` = min(grow throughput, hack throughput), mirrors
  Server/formulas/grow.ts + Hacking.ts incl. the ServerMaxGrowthLog cap),
  places agents on every work host, replaces the whole fleet when the target
  changes, refills free RAM every 90 s pass, self-heals a missing agent.js.
- `src/agent.js` — worker (~2.4 GB/thread): weaken → grow → hack on one target;
  hacks above **90%** of max money (`HACK_AT_RATIO`), weakens at +0.5 security
  (`WEAKEN_BUFFER`), exits after 300 actions.
- `src/hacknet.js` — hacknet auto-buyer (~6.7 GB): prices level/RAM/core/new-node
  by marginal $/s-per-$ (RAM upgrades compound: each doubling ×1.035^ram) and
  buys the best ROI while cash > reserve. Optional goal args:
  `run hacknet.js [reserve] [maxNodes] [maxTotalRamGb] [maxSpendUsd]` — with a
  RAM goal it buys RAM upgrades only and exits when reached (e.g. `0 6 8` for
  the Netburners invite). `start.js` launches it automatically on BN1. Wiped by
  aug installs — income pump, not a permanent investment.
- `src/cloud.js` — purchased-server auto-buyer/upgrader (~8.6 GB, v3 `ns.cloud`
  API): buys/upgrades to the largest affordable power-of-two RAM tier while
  cash > reserve (`run cloud.js [reserveUsd] [maxRamGb]`); prefers empty slots,
  else upgrades the smallest server. `start.js` launches it on BN1 with a $5M
  reserve (for relaySMTP). Wiped by aug installs.
- `src/scan.js`, `hack.js`, `grow.js`, `weaken.js` — standalone manual tools.
- `src/contract.js` — coding-contract scanner/solver (~22 GB):
  BFS-scans the network, solves every `.cct` with a solver ported 1:1 from
  the game source. All 30 current types supported; unknown types are skipped
  (never guess — failed attempts burn tries and contracts self-destruct).
  One-shot (`contract.js [host]`) or persistent watcher (`contract.js watch
  [min]`, default 5 min); the watcher is a BN1 component in `start.js`
  (launched when it fits) and never retries a contract that failed once.
- `tools/sim.js` — fleet simulator (see *Live game access*).
- `tools/saveinfo.js` — live game state snapshot (see *Live game access*).
- `tools/test-contracts/` — offline validation harness for `src/contract.js`:
  runs the game's REAL contract code (copied from bitburner-src by
  `setup.js`) against our solvers — `node tools/test-contracts/setup.js &&
  node tools/test-contracts/run-tests.ts` (randomized cross-check of all
  types) and `live-check.ts` (cross-check against contracts live right now).
  Re-run after touching contract.js or pulling new game source.

## Hard-won facts (verified against the official game source)

- RAM = 1.6 GB base + SUM of every distinct `ns.*` function referenced (not the
  max). Computed access `ns[fn]` escapes the static calculator but fails the
  dynamic RAM check — always reference port programs explicitly.
- `ns.kill(scriptname, host)` matches on **arguments too** (findRunningScripts):
  it silently misses scripts started with args. To kill every instance of a
  script on a host, enumerate `ns.ps(host)` and kill by pid
  (`killWorkerScriptByPid` has no host/permission check). Cost us a stale
  148-thread fleet that survived a retarget.
- `ns.spawn` kills the calling script **before** launching the child, so the
  child gets the caller's RAM back (NetscriptFunctions.ts:646). Used for the
  early-start → start → starter hand-offs.
- Action time ∝ `(2.5 × requiredHackingSkill × security + 500) / (skill + 50)`,
  then ×5 (hack), ×3.2 (grow), ×4 (weaken). At low levels, high-security
  servers are traps: iron-gym (security ~29) cost 13-16 min/action at level 109
  while sigma-cosmetics costs ~17 s.
- Action time is per-action and **thread-independent**: a weaken on phantasy
  (req 100, S~17) takes ~7 min no matter how many threads run it. After a
  retarget the fleet looks frozen (money and security bit-identical, agents
  report $0) until the first weaken lands. Then security collapses in one
  cycle, and the money ramp to the 90% threshold is the long part: measured
  doubling ~14-28 min per doubling. (The sim's transient estimates were ~4x
  optimistic — rankings hold, transients don't.) Don't panic-restart; poll the
  save.
- Hack percent = `((100 − security)/100) × ((skill − req + 1)/skill) / 240`.
- `server.hackDifficulty` IS the security level (what getServerSecurityLevel
  returns). Min security is the stable floor agents weaken back to.
- Purchased servers: adminRights true, moneyMax 0 (they drop out of targeting
  but host agents). `ns.nuke`/port programs no longer throw — check return.
- `getScriptRam` returns 0 for a missing file; `wget` writes only after a fully
  successful fetch (safe to overwrite running scripts' files).
- v3 API: `ns.format.number` (no nFormat), `cloud.*` for purchased servers,
  `hack/grow/weaken` use ALL script threads by default, `opts.threads` ≤ script
  threads. Darkweb no longer appears in scan results.
- Hacking skill = `floor(mult × (32·ln(exp + 534.6) − 200))`. Skill is linear in
  the multiplier, so stacking hacking augs is the real long-term leveling
  accelerator.
- Faction hacking rep/h ≈ `hacking × 18.46` focused (`×0.8` unfocused).
- Grow is multiplicative: `money = (money + threads) × exp(adj·growth/100·
  threads)`, `adj` clamped at `log1p(0.0035)` (growth effectively maxed for
  security ≤ 8.57). Failed hack costs time only. Hack drain = percent × money
  × threads, capped at available money.
- **Steady-state economics (sim-validated, see `tools/sim.js`):** hack drain
  and grow refill balance out, so sustained income = grow throughput × share
  of cap the fleet holds. Equilibrium money ∝ HACK_AT_RATIO: r=0.9 earns ~18×
  r=0.05 on the same fleet. The old "hack at 5%" advice came from the iron-gym
  disaster (req 100, security 25 → grow from near-zero takes ~2.4 h), not from
  the ratio itself. Target scoring must be grow-aware: a rich cap with slow
  growth is a trap.
- Hack chance = `((1.75×skill − req)/(1.75×skill)) × ((100−S)/100)`. Failed
  hack: time + 25% exp only, **no** security change. Successful hacks fortify
  `+0.002×threads` (capped at 1/percent), which at fleet scale pushes security
  past min+buffer and triggers weaken cycles: the fleet oscillates hack↔weaken,
  so measured income sits well below the naive drain formula. The sim ranked
  targets right but overrated absolute income (no oscillation model) — trust
  measurements for $/s, the sim for rankings.
- Fleet power is quadratic in threads: a T-thread agent.js runs T concurrent
  loops whose actions each use ALL T threads → T loops × T power. 13-thread
  script ≈ 19× one 3-thread script on the same RAM. Host size matters more
  than host count.
- Each queued augmentation multiplies the next one's price by 1.9, so buy the
  most expensive first.
- Installing augmentations wipes money, hacking/exp, programs, TOR, cloud
  servers, hacknet nodes and faction rep. It keeps home RAM, installed
  augmentations and faction favor. On a BitNode reset, home RAM is set to
  8/32/128 GB depending on SF1/SF9.
- `w0r1d_d43m0n` is hidden from scripts without the Red Pill, but terminal
  `backdoor` still requires hacking 3000, admin rights and all 5 ports.
- Coding contracts: `ns.ls(host, '.cct')` and the whole `ns.codingcontract`
  API need **no root/admin** — contracts on company servers (e.g. nwo) can be
  read and solved from anywhere on the network. `attempt` converts string
  answers via the type's `convertAnswer` but passes native values straight to
  `validateAnswer`; failed attempts increment `tries` and the contract
  **self-destructs** at the max (10 default; some types differ).

## Live game access & tooling

- **Current game state:** `node tools/saveinfo.js` (on this machine; token is
  picked up from the bridge's systemd unit, or pass `--token` / `$BB_TOKEN`).
  Prints player stats, faction joins/invites, per-server free RAM, running
  scripts and coding contracts — straight from the live save. Use this instead
  of reading numbers out of any document.
- Bridge: systemd user service `bitburner-mcp-bridge`
  (`/home/harm/git/github/bitburner-mcp-server`, JoshuaGreeff's project).
  WS listener `127.0.0.1:12525`; in-game: Options → Remote API → hostname
  localhost, port 12525, wss off → Connect. REST `http://localhost:3001`
  (bearer token — see the service unit file, don't commit it), dashboard
  `http://localhost:3002/dashboard`.
- OpenCode MCP server `bitburner` (global config): tools pushFile, getFile,
  getFileNames, deleteFile, getAllFiles, calculateRam, getDefinitionFile,
  getSaveFile, getAllServers, health_check.
- REST shortcuts: `POST /api/file/write` `{filename, content, server}` to push
  a script, `POST /api/remote/calculateRam` `{filename, server}` for its RAM
  cost, `POST /api/remote/getSaveFile` for the save (gzip bytes encoded
  latin-1 — `tools/saveinfo.js` shows the decode).
- `tools/sim.js` — validated fleet simulator (exact game formulas,
  discrete-event; `node tools/sim.js` prints target rankings; edit
  TARGETS/FLEET to model changes). It predicted $15,462/s on sigma-cosmetics
  r=0.05 vs ~$15,500/s measured live. Rankings: trust it. Absolute income and
  transients: measure live.
- Deploy loop: edit in repo → `git push` → in-game `run early-start.js` (fresh
  suite + clean restart: it clears the network and relaunches everything for
  the current BitNode), or pushFile the changed file via the API and restart
  just that script (`kill <file>` + `run <file> [args]`).