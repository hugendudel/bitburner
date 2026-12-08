# Handoff — Bitburner automation state

Snapshot: 2026-12-08, measured through the Remote API. Numbers go stale fast —
refresh live state before planning (see "Reconnect").

## Current game state (last measured)

- Player: hacking ~113, ~$1.1-1.2M cash. Spent ~$600K recently (unknown on what —
  re-check hacknet count/nodes live).
- Hacknet: 6 nodes, all level 90, 1 core / 1 RAM, $135/s each → **$810/s ≈ $2.9M/h
  passive**. This is currently the biggest income source.
- Rooted (16 hosts): home + n00dles, foodnstuff, sigma-cosmetics, joesguns,
  nectar-net, hong-fang-tea, harakiri-sushi, max-hardware, iron-gym, phantasy,
  CSEC + 4 purchased 8 GB servers (asdfgh, asdfrew, fdsaqwer, asdfgtrewqy).
- Fleet: starter.js (manager) + 16 agent.js threads on every rooted/purchased host.
  Target: sigma-cosmetics (money growing; first hacks expected once it passes the
  5% trigger ≈ $2.9M of its $57.5M cap).
- Home: 16 GB. Manager ~5.2 GB, agent 2.4 GB/thread.

## What's built (repo: github.com/hugendudel/bitburner, branch master)

- `src/start.js` — bootstrap: wgets the whole suite from GitHub (self-updates;
  lives at repo root in-game as home:start.js), launches starter.js.
- `src/starter.js` — manager (~5.2 GB): discovers the network, roots servers
  (port programs + nuke), scores targets by expected income (`farmScore`,
  mirrors the game's Hacking.ts formulas, uses stable min security), places
  agents on every work host, replaces the whole fleet when the target changes,
  refills free RAM every 90 s pass, self-heals a missing agent.js.
- `src/agent.js` — worker (~2.4 GB/thread): weaken → grow → hack on one target;
  hacks above 5% of max money (`HACK_AT_RATIO`), exits after 300 actions.
- `src/scan.js`, `hack.js`, `grow.js`, `weaken.js` — standalone manual tools.
- No shared imports: every file is standalone (individually wget-able).

## Hard-won facts (verified against the official game source)

- RAM = 1.6 GB base + SUM of every distinct `ns.*` function referenced (not the
  max). Computed access `ns[fn]` escapes the static calculator but fails the
  dynamic RAM check — always reference port programs explicitly.
- Action time ∝ `(2.5 × requiredHackingSkill × security + 500) / (skill + 50)`,
  then ×5 (hack), ×3.2 (grow), ×4 (weaken). At low levels, high-security
  servers are traps: iron-gym (security ~29) cost 13-16 min/action at level 109
  while sigma-cosmetics costs ~17 s.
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
- `getSaveFile` returns gzip (binary:true): decompress with node zlib; extractor
  scripts lived in `/tmp/opencode/bb-check/` (diag*.js) — recreate if cleaned.
- Deploy loop: edit in repo → `git push` → in-game `run start.js` (or pushFile
  the changed file via the API, then `kill starter.js` + `run starter.js`).

## Open questions for the strategy session

1. Hacknet: more nodes vs upgrading existing (level/RAM/cores)? What's the node
   limit at this stage? When do research points / node upgrades pay off?
2. Factions: which to join at hacking ~113, which augmentations, mission cadence?
3. Leveling: farm XP (agents grant it), courses, or faction work — optimal path
   from 113?
4. Target roadmap: sigma-cosmetics now → harakiri-sushi ($100M cap, scored well)
   → ? (ecorp $1.6T / megacorp $1.4T are far off). When does the fleet move?
5. Add coding contracts? Bladeburner? Backdoor/infiltration prep?
6. Economy: more purchased hosting servers vs home RAM upgrades vs hacknet?
7. End goal: BitNode replication planning — when and how?