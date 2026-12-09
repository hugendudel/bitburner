# Bitburner long-term strategy

Snapshot: **2026-12-08**, measured live through the Remote API (save
`f05838755aa11`). Numbers go stale fast; refresh before acting on them (see
`HANDOFF.md` → "Reconnect").

This document is the answer to the seven open questions in `HANDOFF.md`,
grounded in that live state and in the official game source (v3.1.0 dev).

---

## 1. Live state this plan is based on

| Thing | Value |
|---|---|
| Hacking | **132** (exp 31,772) |
| Cash | **$1.09M** |
| Playtime | ~5.25 h total (no augmentation installs yet) |
| Active work | **Rob Store** crime (not faction work) |
| City / location | Sector-12 / Alpha Enterprises |
| Karma | -9.53 |
| CyberSec | joined, **885.5 rep** |
| Netburners | rumored, not joined |
| Hacknet | 6 nodes, all L90 / 1 RAM / 1 core → $135/s each = **$810/s** |
| Rooted hosts | home + 12 real servers + `darkweb` + **15 cloud servers** |
| Cloud servers | 15 × 8 GB (limit is 25) |
| Agent fleet | **128 threads**, all on `sigma-cosmetics` |
| Programs | BruteSSH, FTPCrack, DeepscanV1, ServerProfiler, AutoLink, fl1ght (TOR owned) |
| Missing programs | relaySMTP ($5M), HTTPWorm ($30M), SQLInject ($250M) |
| Backdoors | n00dles, CSEC |

Two reachable, rootable servers are **not rooted**: `neo-net` and `zer0`
(1 port each, 32 GB each). `starter.js` only roots the single best target, so
they never get picked up.

`HANDOFF.md`'s older numbers (hacking 113, $1.1–1.2M, 4 cloud servers,
Shoplift) are stale. Trust the live save, not the handoff snapshot.

---

## 2. Diagnosis: the bottleneck is the farm

All 128 threads are on `sigma-cosmetics` with `HACK_AT_RATIO = 0.05`. That is
the worst combination at this stage:

- `sigma-cosmetics` has `serverGrowth = 10`. Grow is **multiplicative**, so
  growing from 5% money wastes almost all of the thread-time. With the full
  128-thread fleet, one grow cycle multiplies money by only **×1.046**.
  Refilling 5% → full takes ~66 grow actions (~50 min).
- One 128-thread hack on sigma steals ~50% of the money in ~15 s, so money is
  immediately back at the floor and the cycle repeats.
- On `harakiri-sushi` (`serverGrowth = 40`, $100M cap) the same grow is
  **×1.20**; refilling from ~35% takes ~2.4 grow actions (~3.5 min) and a hack
  steals ~35%. Model estimate: **~$42k/s vs ~$16k/s** on sigma — about 2.6×,
  roughly **$150M/h**, before adding hosts.

The comment in `agent.js` ("hacking early and often beats waiting until the
target is nearly full") is incorrect for multiplicative grow. A high threshold
(~0.9) is better on almost every early server; it is only roughly neutral on
the low-growth, high-cap servers.

---

## 3. The plan

### Phase 0 — next 30–60 minutes

1. **Retarget + threshold.** Point the fleet at `harakiri-sushi` and set
   `HACK_AT_RATIO` to ~0.9. Better: make the target score grow-aware (prefer
   high `serverGrowth` and low min security, not raw `maxMoney`).
2. **Root everything.** Make `starter.js` root *every* candidate, not just the
   chosen target. This adds `neo-net` + `zer0` (+64 GB ≈ +26 threads) and every
   future rootable host.
3. **Netburners invite.** Buy RAM 1→2 on two hacknet nodes (~$30k each). Total
   hacknet RAM goes 6 → 8; cores (6) and levels (540) already qualify.
4. **Switch work to faction work.** Stop Rob Store and do **hacking work for
   CyberSec**. 885 → 1,000 rep takes ~3 minutes at ~2,400 rep/h; continue to
   3,750 for `BitWire` (~1.2 h).
5. **Spend cash on cloud RAM.** $55k/GB, 10 slots left. 8 GB = $440k,
   16 GB = $880k, 32 GB = $1.76M. Buy `relaySMTP` ($5M) as soon as possible —
   it opens all 3-port servers.

Expected result: roughly 2.5–3× current farm income, i.e. well over $150M/h.

### Phase 1 — first augmentation cycle (next few hours)

- **Cloud RAM first.** It is the cheapest active-income capacity ($55k/GB) and
  pays back in minutes. Home RAM is ~$199k/GB at 16 GB and resets on a BitNode
  change; buy it later (cloud slots full, or a bigger home controller needed).
- **Factions to pick up now:**
  - **CyberSec** (done) — cheap hacking augs.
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
  and faction favor. Re-run `start.js` afterwards.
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
4. **Target roadmap:** `sigma` → `harakiri-sushi` now → `max-hardware` /
   `phantasy` → `silver-helix` → `omega-net` → `the-hub` → `netlink` /
   `lexo-corp`. Prefer high `serverGrowth`.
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

Biggest wins in the repo, in order:

1. **`starter.js` — root-all + grow-aware scoring.** Root every candidate, and
   score targets with grow speed (`serverGrowth`, min security) instead of
   "hack at full money".
2. **`agent.js` — raise `HACK_AT_RATIO` to ~0.9** as the immediate fix.
3. **Replace the per-host threshold agents with a coordinated HWGW batcher**
   (or a shared controller). The 27 independent agents currently hack/grow out
   of sync and waste thread-time; this is the biggest remaining multiplier
   after the retarget.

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
