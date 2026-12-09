# Bitburner long-term strategy

Plan of record for this repo, drafted 2026-12-08 and grounded in the official
game source (v3.1.0 dev). Numbers in this document are historical estimates
from that draft — game state moves every minute, so fetch the live state with
`node tools/saveinfo.js` (see `AGENTS.md`) before acting on anything. Working
progress lives in `git log`, not in this file.

---

## 1. State this plan was drafted from (historical)

Early BitNode 1: hacking ~132, ~$1.1M cash, no augmentations installed, 15 ×
8 GB cloud servers, fleet on `sigma-cosmetics` at `HACK_AT_RATIO = 0.05`.
The plan below assumes that shape of game. If the live state looks very
different (higher level, augs installed, other BitNode), re-derive the
applicable phase from the live save before following it.

---

## 2. Policy rationale (why the farm works the way it does)

- **Grow is multiplicative**, so growing from a low money level wastes almost
  all of the thread-time (on a `serverGrowth = 10` server, one full-fleet grow
  cycle multiplies money by only ~1.05). "Hack early and often" (low
  `HACK_AT_RATIO`) is therefore wrong: steady-state income equals grow
  throughput × the share of the cap the fleet holds, and equilibrium money
  scales ~18× from r=0.05 to r=0.9 on the same fleet (`tools/sim.js` + live
  measurements). `agent.js` hacks at 90% (`HACK_AT_RATIO = 0.9`).
- **Target scoring must be grow-aware** (prefer high `serverGrowth` and low
  min security, not raw `maxMoney`): a rich cap with slow growth is a trap
  (iron-gym: req 100 / security 25 → grow from near-zero takes ~2.4 h).
  `starter.js` scores with `farmScore` = min(grow throughput, hack throughput),
  mirroring the game's grow/hack formulas.
- **Roots are free**: `starter.js` roots every candidate the player is leveled
  for; rooted servers double as agent hosts, so root-all strictly adds fleet
  capacity.

---

## 3. The plan

### Phase 0 — first fixes

1. **Retarget + threshold.** Grow-aware target scoring and `HACK_AT_RATIO`
   0.9 + `WEAKEN_BUFFER` 0.5 — done (`41a9370`, kill-by-pid fix `b6387ff`).
2. **Root everything.** `starter.js` roots *every* candidate, not just the
   chosen target — done (roots are free and rooted servers host agents).
3. **Netburners invite.** `hacknet.js` goal mode buys the 2 RAM upgrades and
   exits (`run hacknet.js 0 6 8`); `start.js` launches hacknet + cloud
   automatically on BN1.
4. **Faction work.** Manual: run hacking work for a joined faction (rep/h ≈
   hacking × 18.46 focused) alongside the scripts — no trade-off.
5. **Cloud RAM.** `cloud.js` (auto-launched on BN1 with a $5M reserve) buys /
   upgrades purchased servers while cash allows; relaySMTP ($5M) opens all
   3-port servers.

### Phase 1 — first augmentation cycle (next few hours)

- **Cloud RAM first.** It is the cheapest active-income capacity ($55k/GB) and
  pays back in minutes. Home RAM is ~$199k/GB at 16 GB and resets on a BitNode
  change; buy it later (cloud slots full, or a bigger home controller needed).
- **Factions to pick up now:**
  - **CyberSec** — cheap hacking augs (first join).
  - **Netburners** (cheap invite) — skip its hacknet augs for now.
  - **Sector-12** at $15M — `WiredReflexes`, and `CashRoot` ($1M starting money
    after every install, great QoL).
  - **Tian Di Hui** (travel to Chongqing/New Tokyo/Ishima; hacking 50, $1M) —
    `ADRPheromone1` and `SNA` boost faction rep, which compounds every cycle.
  - Avoid the other city factions: Sector-12 is their enemy.
- **First install batch:** CyberSec `BitWire` ($10M), `SynapticEnhancement`
  ($7.5M), `Neurotrainer1` ($4M). Queue the **most expensive first** because
  each queued aug multiplies the next by ×1.9:
  `10 + 7.5×1.9 + 4×3.61 ≈ $38.7M`, requiring 3,750 CyberSec rep (~1.2 h).
- **What an install wipes:** money, programs, TOR, cloud servers, hacknet nodes
  and faction reputation. **What it keeps:** home RAM, installed augmentations
  and faction favor. Re-run `early-start.js` afterwards.
- Do not install for a single augmentation; 3–5 is the early sweet spot.

### Phase 2 — the augmentation loop

- After each install, hacking restarts at 1, but `mults.hacking` compounds
  permanently. Reputation rate scales linearly with hacking:
  ~2.4k/h at 132, ~5.5k/h at 300, ~18k/h at 1000. Every cycle is faster.
- **Faction ladder via backdoors** (level + port programs required):
  - `avmnite-02h` (216, 2 ports) → **NiteSec**
  - `I.I.I.I` (361, 3 ports) → **Black Hand**
  - `run4theh111z` (509, 4 ports) → **BitRunners**
  - NiteSec/BlackHand/BitRunners carry the core hacking multipliers:
    `Neurotrainer2`, `ArtificialSynapticPotentiation`, `ENM`,
    `CranialSignalProcessors G1–G3`, `DataJack`.
- **Skip Bladeburner this run.** Its faction requires SF6/SF7, which you do not
  have yet.
- **Target roadmap as level rises:** `harakiri-sushi` → `max-hardware` /
  `phantasy` → `silver-helix` (150) → `omega-net` (217) → `the-hub` (279) →
  `netlink` / `lexo-corp` (403/698). Weight `serverGrowth` and min security
  heavily; raw `maxMoney` is a trap.

### Phase 3 — BN1 endgame

- Finish line: root + backdoor **`w0r1d_d43m0n`** with hacking **3000** and all
  five port programs.
- Hacking 3000 needs ~e¹⁰⁰ XP at ×1 mult, but skill scales with the hacking
  multiplier: at ~10× it costs what level ~300 costs now, at ~20× it is
  trivial. All hacking augs together multiply to ~43× (upper bound). The
  endgame is therefore just the augmentation loop reaching enough installed
  multipliers — do not grind 3000 directly.
- Alternate route: Daedalus / Red Pill (30 augs, $100B, 2500 hacking). Not
  faster for a first run.
- **After SF1**, a sensible source-file order:
  1. BN2 (gangs) — crime/gang money and multipliers
  2. BN4 (Singularity) — unlocks automation APIs outside BN4
  3. BN3 (corporations) — big money, charisma
  4. BN9 (hacknet) — hacknet servers/hashes; also 128 GB home at SF9 ≥ 2
  5. BN5 (intelligence) — permanent Intelligence stat
  6. BN6/BN7 (Bladeburner) — unlocks Bladeburner in other nodes
  7. BN10 (sleeves)
  Replay to level source files to 3. Home RAM resets on a BitNode change
  (32 GB with SF1).

---

## 4. Direct answers to the seven open questions

1. **Hacknet:** only buy the 2 RAM upgrades for the Netburners invite, then
   stop. New node + level 90 costs ~$454k for +135/s (~1 h payback); a cloud
   8 GB server costs $440k for ~3 threads (minutes). Hacknet nodes are wiped on
   every install. Revisit after SF9 (hacknet servers / hashes). There is no
   useful node cap at this stage; the 1.85ⁿ purchase multiplier is the real
   limit.
2. **Factions/augmentations:** CyberSec → Netburners → Sector-12 → Tian Di Hui
   → NiteSec (216) → Black Hand (361) → BitRunners (509). First batch is the
   CyberSec trio. Reputation is the real gate, so keep faction work running.
3. **Leveling:** the agent fleet is the XP engine. Keep it on the money target
   and only briefly move it to `n00dles`/`joesguns` to hit specific gates
   (150/216/279/361/509). Courses are not worth it. Faction work for rep runs
   in parallel with scripts, so there is no trade-off.
4. **Target roadmap:** prefer high `serverGrowth`; a typical early order is
   low-growth starter servers → `harakiri-sushi` → `max-hardware` /
   `phantasy` → `silver-helix` → `omega-net` → `the-hub` → `netlink` /
   `lexo-corp`. `starter.js` computes the ranking live; the list is for
   planning only.
5. **Contracts / Bladeburner / backdoors:** contracts yes, later (money +
   faction rep; a scanner/solver is the next project after the farm). Do not
   test Bladeburner this run (needs SF6/7). Backdoors yes as level allows, for
   faction invites. Infiltration is optional.
6. **Economy:** cloud first, home second, hacknet last. Cloud is $55k/GB with
   10 slots left; home is $199k/GB at 16 GB and resets on a BitNode change;
   hacknet only for the Netburners invite.
7. **BitNode endgame:** accumulate hacking augmentations until re-leveling to
   3000 is quick, then 5 port programs + backdoor `w0r1d_d43m0n`. SF1 is nice
   but not transformative, so do not rush it.

---

## 5. Code roadmap

Biggest wins in the repo, in order (what is done lives in `git log`):

1. **`starter.js` — root-all + grow-aware scoring.** (done)
2. **`agent.js` — raise `HACK_AT_RATIO` to ~0.9.** (done)
3. **Bootstrap orchestration** — `early-start.js` minimal entry point +
   `start.js` per-BitNode orchestrator, `hacknet.js` goal mode, `cloud.js`
   auto-buyer. (done)
4. **Contract scanner/solver** (`src/contract.js`) — solve every coding
   contract type from anywhere on the network (the `ns.codingcontract` API
   needs no root); money + faction rep income between farm restarts.
5. **Coordinated HWGW batcher** (or a shared controller) — deferred: sim says
   only ~10-15% headroom (weaken-clamping overhead) vs the 18× (ratio) and
   5.5× (retarget) already captured. Revisit only if the fleet outgrows
   single-target loops.

---

## 6. Source facts this plan relies on

Verified against the v3.1.0 dev source:

- Hacking skill: `floor(mult × (32·ln(exp + 534.6) − 200))`. Skill is linear in
  the multiplier, so a high hacking multiplier massively reduces the XP needed
  for a given level.
- Faction hacking rep per cycle: `(hacking + int/3) / 975`, five cycles per
  second, so **rep/h ≈ hacking × 18.46** (focused; ×0.8 when unfocused).
- Grow is multiplicative: `money = (money + threads) × exp(adj · growth/100 ·
  threads)`, with `adj` clamped at `log1p(0.0035)`. Growing from a low money
  level is therefore inefficient.
- Augmentation queue price: each queued normal aug multiplies the next by
  **1.9**, so buy the most expensive first.
- Installing augmentations resets money, hacking/exp, programs, TOR, cloud
  servers, hacknet nodes and faction reputation; it keeps home RAM, installed
  augmentations and faction favor.
- Cloud servers: `ram × $55k`, flat, 25-server limit. Home RAM:
  `ram × $32k × 1.58^log2(ram)`, and reset to 8/32/128 GB on BitNode entry
  depending on SF1/SF9.
- With no Red Pill, `w0r1d_d43m0n` is excluded from script-visible foreign
  servers, but terminal `backdoor`/`hack` still require hacking ≥ 3000 and
  admin rights.

The income figures in this document are model estimates from these formulas,
not live guarantees. Treat them as directional.
