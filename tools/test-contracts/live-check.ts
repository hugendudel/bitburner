// Validate the solvers in src/contract.js against the contracts that exist
// LIVE right now (fetched through the bridge save file). Solves nothing —
// prints our answer next to the game's own getAnswer for cross-checking.
import { GAME_TYPES } from './game.ts'
import { solveContract } from './contract.mjs'
import { execSync } from 'child_process'
import zlib from 'zlib'

const TOKEN = execSync(
  "systemctl --user show bitburner-mcp-bridge.service -p Environment --value | tr ' ' '\\n' | grep -i TOKEN | cut -d= -f2-",
  { encoding: 'utf8' },
).trim()

const res = await fetch('http://localhost:3001/api/remote/getSaveFile', {
  method: 'POST',
  headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
  body: '{}',
})
const body = await res.json()
function unwrap(x) {
  while (typeof x === 'string') x = JSON.parse(x)
  while (x && typeof x === 'object' && !Array.isArray(x) && 'ctor' in x && 'data' in x) x = x.data
  return x
}
const top = unwrap(zlib.gunzipSync(Buffer.from(body.result.save, 'latin1')).toString('utf8'))
const save = top.data || top // unwrap() may already have descended into {ctor, data}
const servers = unwrap(save.AllServersSave)

let bad = 0
for (const [name, wrapped] of Object.entries(servers)) {
  const s = unwrap(wrapped) || {}
  for (const c of s.contracts || []) {
    const cc = unwrap(c) || {}
    const def = GAME_TYPES[cc.type]
    if (!def) {
      console.log(`${name}/${cc.fn}  ${cc.type}: NO GAME DEF (unknown type?)`)
      bad++
      continue
    }
    const data = def.getData ? def.getData(cc.state) : cc.state
    let ours, game
    try {
      ours = solveContract(cc.type, data)
    } catch (e) {
      ours = `THREW: ${e.message}`
      bad++
    }
    let solverOnly = false
    try {
      game = def.getAnswer ? def.getAnswer(cc.state) : undefined
      if (game === null || game === undefined) solverOnly = true // solver-only types
    } catch (e) {
      game = `THREW: ${e.message}`
    }
    const agree = solverOnly ? 'solver-only' : JSON.stringify(game) === JSON.stringify(ours) ? 'agree' : 'DIFFER'
    if (agree === 'DIFFER') bad++
    if (solverOnly && typeof ours !== 'undefined' && !String(ours).startsWith('THREW')) {
      // Solver-only types: run the game's own solver on our answer.
      let a = ours
      if (typeof a === 'string') {
        try {
          a = def.convertAnswer(a)
        } catch {
          a = null
        }
      }
      const valid = a !== null && def.validateAnswer(a)
      const ok = valid && def.solver(cc.state, a)
      if (!ok) {
        console.log(`  GAME SOLVER REJECTED our answer!`)
        bad++
      } else {
        console.log('  game solver: accepts our answer')
      }
    }
    console.log(`${name}/${cc.fn}  ${cc.type}`)
    console.log(`  data:  ${JSON.stringify(data)?.slice(0, 200)}`)
    console.log(`  ours:  ${JSON.stringify(ours)?.slice(0, 200)}`)
    console.log(`  game:  ${JSON.stringify(game)?.slice(0, 200)}  [${agree}]`)
  }
}
console.log(bad === 0 ? 'live check OK' : `${bad} problems`)
process.exit(bad === 0 ? 0 : 1)