#!/usr/bin/env node
// Print a snapshot of the LIVE Bitburner game state, fetched from the MCP
// bridge's save file. Docs must never record game state (it changes every
// minute); this is the replacement — run it whenever you need current facts.
//
// Usage:  node tools/saveinfo.js [--url http://localhost:3001] [--token TOK]
//                       [--servers] [--scripts]
//
// Token resolution: --token, then $BB_TOKEN, then the bitburner-mcp-bridge
// systemd user unit (Environment=...TOKEN=...).
//
// Save format (verified against bitburner-src): GET /api/remote/getSaveFile
// returns {result:{identifier, save}}, where `save` is gzip bytes encoded
// latin-1; gunzipping yields {ctor, data:{PlayerSave, AllServersSave, ...}},
// each value a JSON string, sometimes wrapped as {ctor, data}.

'use strict'
const zlib = require('zlib')
const { execSync } = require('child_process')

// numTries overrides from the game source (CodingContract/contracts/*.ts);
// everything else defaults to 10.
const NUM_TRIES = {
  'Algorithmic Stock Trader I': 5,
  'Array Jumping Game': 1,
  'Array Jumping Game II': 3,
  'Merge Overlapping Intervals': 15,
  'Proper 2-Coloring of a Graph': 5,
}

function arg(name, dflt) {
  const i = process.argv.indexOf('--' + name)
  if (i !== -1 && process.argv[i + 1]) return process.argv[i + 1]
  return process.argv.includes('--' + name) ? true : dflt
}

function getToken() {
  const t = arg('token')
  if (t && t !== true) return t
  if (process.env.BB_TOKEN) return process.env.BB_TOKEN
  try {
    const env = execSync(
      'systemctl --user show bitburner-mcp-bridge.service -p Environment --value',
      { encoding: 'utf8' },
    ).trim()
    for (const part of env.split(' ')) {
      const m = part.match(/TOKEN=(.*)/)
      if (m) return m[1]
    }
  } catch {}
  throw new Error('no token: pass --token, set BB_TOKEN, or run on the bridge host')
}

// Unwrap the save's nested "ctor/data + JSON-string" encoding.
function unwrap(x) {
  while (typeof x === 'string') x = JSON.parse(x)
  while (x && typeof x === 'object' && !Array.isArray(x) && 'ctor' in x && 'data' in x) x = x.data
  return x
}

function money(n) {
  if (n == null) return '?'
  const abs = Math.abs(n)
  if (abs >= 1e9) return (n / 1e9).toFixed(2) + 'B'
  if (abs >= 1e6) return (n / 1e6).toFixed(2) + 'M'
  if (abs >= 1e3) return (n / 1e3).toFixed(1) + 'K'
  return String(Math.round(n))
}

async function main() {
  const url = String(arg('url', 'http://localhost:3001')).replace(/\/$/, '')
  const res = await fetch(url + '/api/remote/getSaveFile', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + getToken(), 'Content-Type': 'application/json' },
    body: '{}',
  })
  if (!res.ok) throw new Error('bridge HTTP ' + res.status + ': ' + (await res.text()))
  const body = await res.json()
  if (!body.success) throw new Error('bridge error: ' + JSON.stringify(body))
  // Node calls latin-1 "latin1" (a.k.a. "binary"): one byte per code unit.
  const top = unwrap(zlib.gunzipSync(Buffer.from(body.result.save, 'latin1')).toString('utf8'))
  const save = top.data || top // unwrap() may or may not have descended into {ctor, data}

  const player = unwrap(save.PlayerSave)
  const servers = unwrap(save.AllServersSave)

  // ---- player ----
  const skills = player.skills || {}
  const hacking = typeof skills === 'object' ? skills.hacking : player.hacking
  console.log(`save ${body.result.identifier}`)
  console.log(
    `player: money $${money(player.money)}  hacking ${hacking}` +
      (player.bitNodeN != null ? `  BitNode ${player.bitNodeN}` : '') +
      (player.numAugmentations != null ? `  augs ${player.numAugmentations}` : ''),
  )
  const joined = unwrap(player.factions) || []
  const invites = unwrap(player.factionInvitations) || []
  console.log(
    'factions: joined [' + joined.join(', ') + ']  invitations [' + invites.join(', ') + ']',
  )

  // ---- servers ----
  const rows = []
  const contracts = []
  const running = []
  for (const [name, wrapped] of Object.entries(servers || {})) {
    const s = unwrap(wrapped) || {}
    const scripts = s.runningScripts || []
    // The save stores ramUsage PER THREAD (total = ramUsage * threads, see
    // Terminal/commands/top.ts + killWorkerScript.ts in bitburner-src).
    const used = scripts.reduce((sum, r) => {
      const rs = unwrap(r) || {}
      return sum + (rs.ramUsage || 0) * (rs.threads || 1)
    }, 0)
    rows.push({
      name,
      maxRam: s.maxRam,
      used,
      free: (s.maxRam || 0) - used,
      purchased: !!s.purchasedByPlayer,
      org: s.organizationName,
    })
    for (const c of s.contracts || []) {
      const cc = unwrap(c) || {}
      const max = NUM_TRIES[cc.type] ?? 10
      contracts.push(`${name}/${cc.fn}  ${cc.type}  tries ${cc.tries ?? 0}/${max}`)
    }
    for (const r of scripts) {
      const rs = unwrap(r) || {}
      const total = (rs.ramUsage || 0) * (rs.threads || 1)
      running.push(
        `${name}: ${rs.filename}${(rs.args || []).length ? ' ' + rs.args.join(' ') : ''}` +
          ` x${rs.threads} (${Math.round(total * 10) / 10} GB)`,
      )
    }
  }
  rows.sort((a, b) => b.free - a.free)
  console.log(`\nservers (${rows.length}), sorted by free RAM:`)
  for (const r of rows) {
    console.log(
      `  ${r.name.padEnd(20)} max ${String(r.maxRam).padStart(6)}  used ${String(
        Math.round(r.used * 10) / 10,
      ).padStart(7)}  free ${String(Math.round(r.free)).padStart(6)}${r.purchased ? '  [PURCHASED]' : ''}` +
        `${r.org && r.org !== 'Home PC' ? '  (' + r.org + ')' : ''}`,
    )
  }

  console.log(`\nrunning scripts (${running.length}):`)
  if (arg('scripts') === true || running.length <= 40) for (const r of running) console.log('  ' + r)
  else console.log('  ... (--scripts prints all)')

  console.log(`\ncoding contracts (${contracts.length}):`)
  for (const c of contracts) console.log('  ' + c)
}

main().catch((e) => {
  console.error('saveinfo: ' + e.message)
  process.exit(1)
})