// Validate src/contract.js solvers against the game's REAL contract code:
// for every type, generate random states, solve them with OUR solver, then
// run the answer through the game's isValid-equivalent format check and the
// game's own solver() — the exact acceptance path ns.codingcontract.attempt
// uses. Usage: node --experimental-transform-types run-tests.ts [trials]
import { GAME_TYPES } from './game.ts'
import { solveContract } from './contract.mjs'

const DEFAULT_TRIALS = 300
// Types whose generate/DFS/sieve is expensive: fewer trials, still broad
// coverage (inputs are randomized each run).
const TRIAL_OVERRIDES: Record<string, number> = {
  'Find All Valid Math Expressions': 40, // 4^digits DFS paths
  'Sanitize Parentheses in Expression': 50, // 2^len DFS
  'Total Number of Primes': 60, // 1M-wide segmented sieve
  'Compression III: LZ Compression': 200, // 9x9 DP over ~100 chars
  'Square Root': 100, // bigint Newton
}

// Mirror of Contract.isValid(): string answers go through convertAnswer
// (exceptions = format error); native values skip it. Then validateAnswer.
function convertLikeGame(def: any, answer: any): { ok: boolean; value?: any } {
  let a = answer
  if (typeof a === 'string') {
    try {
      a = def.convertAnswer(a)
    } catch {
      return { ok: false }
    }
  }
  if (!def.validateAnswer(a)) return { ok: false }
  return { ok: true, value: a }
}

const only = process.argv[2]
let totalFailures = 0
let totalRuns = 0

for (const [type, def] of Object.entries(GAME_TYPES)) {
  if (only && !type.includes(only)) continue
  const trials = TRIAL_OVERRIDES[type] ?? DEFAULT_TRIALS
  let passed = 0
  const failures: string[] = []
  for (let t = 0; t < trials; t++) {
    totalRuns++
    const state = def.generate()
    const data = def.getData ? def.getData(state) : state
    let answer: any
    try {
      answer = solveContract(type, data)
    } catch (e: any) {
      failures.push(`solver threw: ${e?.message ?? e} (data ${JSON.stringify(data)?.slice(0, 120)})`)
      continue
    }
    const conv = convertLikeGame(def, answer)
    if (!conv.ok) {
      failures.push(
        `format invalid: answer=${JSON.stringify(answer)?.slice(0, 120)} (${typeof answer})`,
      )
      continue
    }
    let solved = false
    try {
      solved = def.solver(state, conv.value)
    } catch (e: any) {
      failures.push(`game solver threw: ${e?.message ?? e}`)
      continue
    }
    if (!solved) {
      failures.push(
        `rejected: data=${JSON.stringify(data)?.slice(0, 160)} answer=${JSON.stringify(answer)?.slice(0, 160)}`,
      )
    } else {
      passed++
    }
  }
  totalFailures += failures.length
  const status = failures.length === 0 ? 'PASS' : `FAIL (${failures.length})`
  console.log(`${status.padEnd(10)} ${type}  [${passed}/${trials}]`)
  for (const f of failures.slice(0, 3)) console.log(`           - ${f}`)
}

console.log(totalFailures === 0 ? `\nALL ${totalRuns} CASES PASSED` : `\n${totalFailures} FAILURES out of ${totalRuns}`)
process.exit(totalFailures === 0 ? 0 : 1)