# Handoff — Bitburner automation state

Snapshot: 2026-12-08, measured through the Remote API. Numbers go stale fast —
refresh live state before planning (see "Reconnect"). The long-term plan built
on the refreshed state lives in **`STRATEGY.md`**.

## Current game state (refreshed 2026-12-08, save `f05838755aa11`)

- Player: hacking **175**, **~$16.5M** cash, no augmentations installed.
  Active work is **Rob Store** crime (not faction work). Karma -9.53.
  City/location: Sector-12 / Alpha Enterprises. TOR owned.
- Hacknet: 6 nodes, all level 90, 1 core / 1 RAM, $135/s each → **$810/s**.
  No longer the main income source.
- Factions: **CyberSec** joined (rep 885.5); **Netburners** rumored, not joined.
- Rooted: home + n00dles, foodnstuff, sigma-cosmetics, joesguns, nectar-net,
  hong-fang-tea, harakiri-sushi, max-hardware, iron-gym, phantasy,
  **silver-helix** (req 150, $1.125B cap), zer0, neo-net, CSEC,
  `darkweb` + **15 purchased servers** (many with silly names). Home is now
  **64 GB**; silver-helix 64 GB / 2 cores. Backdoors on n00dles and CSEC.
  Next req gates: omega-net 217,
  crush-fitness 273, the-hub 279.
- The root-all change worked: `zer0` and `neo-net` (32 GB each) are rooted and
  hosting 13 agent threads each on phantasy. Everything req ≤ 175 is rooted.
- Programs: BruteSSH, FTPCrack, DeepscanV1, ServerProfiler, AutoLink, fl1ght.
  Missing: relaySMTP ($5M), HTTPWorm ($30M), SQLInject ($250M).
- Fleet: starter.js (manager, 5.5 GB) + **30 hosts / 200 agent threads, all on
  `phantasy`** (ΣL² 2458 ≈ 2.8× the old fleet). The kill-by-pid fix
  (`b6387ff`) cleared the stale 148-thread sigma-cosmetics fleet on restart.
  **Measured income: ~$570K/s in the hack phase** (~37× the old $15.5K/s);
  agents made $213M in the first ~35 min. Transient ($24M → $540M threshold)
  took ~55 min.
- Home: 16 GB. Manager ~5.2 GB, agent 2.4 GB/thread.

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
- No shared imports: every file is standalone (individually wget-able).

## Hard-won facts (verified against the official game source)

- RAM = 1.6 GB base + SUM of every distinct `ns.*` function referenced (not the
  max). Computed access `ns[fn]` escapes the static calculator but fails the
  dynamic RAM check — always reference port programs explicitly.
- `ns.kill(scriptname, host)` matches on **arguments too** (findRunningScripts):
  it silently misses scripts started with args. To kill every instance of a
  script on a host, enumerate `ns.ps(host)` and kill by pid
  (`killWorkerScriptByPid` has no host/permission check). Cost us a stale
  148-thread fleet that survived a retarget.
- Action time ∝ `(2.5 × requiredHackingSkill × security + 500) / (skill + 50)`,
  then ×5 (hack), ×3.2 (grow), ×4 (weaken). At low levels, high-security
  servers are traps: iron-gym (security ~29) cost 13-16 min/action at level 109
  while sigma-cosmetics costs ~17 s.
- Action time is per-action and **thread-independent**: a weaken on phantasy
  (req 100, S~17) takes ~7 min no matter how many threads run it. After a
  retarget the fleet looks frozen (money and security bit-identical, agents
  report $0) until the first weaken lands. Then security collapses in one
  cycle, and the money ramp to the 90% threshold is the long part: measured
  doubling ~14-28 min per doubling, so $24M -> $540M took ~45-75 min with the
  200-thread fleet. (The sim's 15-min transient estimate was ~4x optimistic —
  rankings hold, transients don't.) Don't panic-restart; poll the save.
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
- Faction hacking rep/h ≈ `hacking × 18.46` focused (`×0.8` unfocused). At
  hacking 132 that is ~2,400 rep/h.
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
- Hack chance = `((1.75×skill − req)/(1.75×skill)) × ((100−S)/100)` — phantasy
  at skill 180/S 7 = 63.5%, climbing with skill. Failed hack: time + 25% exp
  only, **no** security change. Successful hacks fortify `+0.002×threads`
  (capped at 1/percent), which at fleet scale pushes security past min+buffer
  and triggers weaken cycles: the fleet oscillates hack↔weaken (measured sec
  7.0↔7.9), so measured income sits well below the naive drain formula. The
  sim ranked targets right but overrated absolute income (no oscillation
  model) — trust measurements for $/s, the sim for rankings.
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

## Reconnect (any OpenCode session on this machine)

- Bridge: systemd user service `bitburner-mcp-bridge`
  (`/home/harm/git/github/bitburner-mcp-server`, JoshuaGreeff's project).
  WS listener `127.0.0.1:12525`; in-game: Options → Remote API → hostname
  localhost, port 12525, wss off → Connect. REST `http://localhost:3001`
  (bearer token — see the service unit file, don't commit it), dashboard
  `http://localhost:3002/dashboard`.
- OpenCode MCP server `bitburner` (global config): tools pushFile, getFile,
  getFileNames, deleteFile, getAllFiles, calculateRam, getDefinitionFile,
  getSaveFile, getAllServers, health_check.
- `getSaveFile` returns gzip (binary:true): decompress with node zlib;
  extractor scripts lived in `/tmp/opencode/bb-check/` (diag*.js) — recreate
  if cleaned. The validated fleet simulator is committed at **`tools/sim.js`**
  (exact game formulas, discrete-event; `node tools/sim.js` prints target
  rankings; edit TARGETS/FLEET to model changes). It predicted $15,462/s on
  sigma-cosmetics r=0.05 vs ~$15,500/s measured live.
- Deploy loop: edit in repo → `git push` → in-game `run early-start.js` (fresh
  suite + clean restart: it clears the network and relaunches everything for
  the current BitNode), or pushFile the changed file via the API and restart
  just that script (`kill <file>` + `run <file> [args]`).

## Strategy

The seven strategy questions are answered in **`STRATEGY.md`**. Summary:

1. **Hacknet:** buy only the 2 RAM upgrades needed for the Netburners invite
   (~$60k), then stop. Cloud servers are ~8× better ROI and hacknet nodes are
   wiped on every augmentation install. Revisit after SF9.
2. **Factions:** CyberSec (done) → Netburners → Sector-12 ($15M) → Tian Di Hui
   → NiteSec (216) → Black Hand (361) → BitRunners (509). First install batch:
   CyberSec `BitWire` + `SynapticEnhancement` + `Neurotrainer1` (~$38.7M,
   3,750 rep, buy expensive first).
3. **Leveling:** agents are the XP engine; keep them on the money target and
   briefly move to `n00dles`/`joesguns` for level gates. Courses are not worth
   it. Faction work runs in parallel with scripts.
4. **Targets (sim-ranked at the new policy, $/s):** `phantasy` (~1.63M) →
   `max-hardware` (~1.09M) → `harakiri-sushi` (~955K) → `zer0` (~777K, needs
   root) → `iron-gym` (~602K) → … → `sigma-cosmetics` (~302K) → `n00dles`
   (~233K, hack-limited despite sg 3000). Then `silver-helix` (150) →
   `omega-net` (217) → `the-hub` (279) → `netlink`/`lexo-corp` (403/698).
   `starter.js` now computes this ranking live; the list is for planning.
5. **Contracts:** add later (money + faction rep). **Bladeburner:** not this run
   (needs SF6/SF7). **Backdoors:** yes, as level allows, for faction invites.
6. **Economy:** cloud servers first ($55k/GB, 10 slots left), then home RAM,
   then hacknet.
7. **Endgame:** accumulate augmentation multipliers until re-leveling to hacking
   3000 is quick, then backdoor `w0r1d_d43m0n` with all 5 port programs. After
   SF1: BN2 → BN4 → BN3 → BN9 → BN5 → BN6/7 → BN10.

### Immediate Phase 0

- [x] Retarget the fleet to the best grow-aware target (sim: `phantasy`, not
  `harakiri-sushi`) and raise `HACK_AT_RATIO` to 0.9 + `WEAKEN_BUFFER` to 0.5.
  Done (`41a9370` + kill fix `b6387ff`); fleet unified on phantasy.
- [x] `starter.js` roots every candidate, not just the chosen target — adds
  `neo-net` and `zer0` (2 × 13 threads ≈ +38% fleet power → phantasy ≈
  $2.2M/s projected).
- [ ] Switch active work from Rob Store crime to CyberSec hacking work.
- [ ] Buy 2 hacknet RAM upgrades for the Netburners invite; buy cloud RAM with
  cash.
- Deferred (sim numbers): HWGW batching by `starter.js` — only ~10-15%
  headroom (weaken-clamping overhead; buffer 0.15→1.0 gave +9% on sigma) vs
  the 18× (ratio) and 5.5× (retarget) already captured. Revisit only if the
  fleet outgrows single-target loops.
- Next income steps after the fleet restart: hacknet node audit (6 nodes lvl 90
  is under-leveled for $5.9M cash), coding contracts (23 available: Stock
  Trader I, Caesar Cipher, RLE, Subarray Max, Prime Factor).