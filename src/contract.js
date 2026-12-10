/** @param {NS} ns **/

// Coding-contract scanner + solver.
//
// Finds every .cct on the network and solves it. The whole
// ns.codingcontract API (and ns.ls) needs NO root/admin rights, so contracts
// on company servers (nwo, microdyne, ...) can be solved from anywhere.
//
// Usage:
//   run contract.js               — one pass over every server reachable
//                                   from home, then exit
//   run contract.js <host>        — only look at <host>
//   run contract.js watch [min]   — keep watching (default: every 5 min);
//                                   start.js launches this automatically on
//                                   BN1, so new contracts get solved within
//                                   minutes of spawning
//
// Every solver is ported 1:1 from the official game source
// (bitburner-src/src/CodingContract/contracts/*.ts), including the answer
// formats ns.codingcontract.attempt expects: native numbers/arrays/strings
// (string answers are run through the type's convertAnswer; native values go
// straight to validateAnswer). Failed attempts burn a try, and a contract
// self-destructs when its tries run out — so unknown types are skipped
// instead of guessed at, and a contract that fails once is never retried
// (until the script is restarted).
//
// RAM: ~22 GB (1.6 base + scan 0.2 + ls 0.2 + getContractType 5 + getData 5
// + attempt 10). Not part of the farm — placed like any other component.

// --------------------------------------------------------------------------
// Solvers, keyed by the exact CodingContractName strings getContractType
// returns (bitburner-src/src/CodingContract/Enums.ts).
// --------------------------------------------------------------------------

const SOLVERS = {
  'Find Largest Prime Factor': solveFindLargestPrimeFactor,
  'Subarray with Maximum Sum': solveSubarrayWithMaximumSum,
  'Total Ways to Sum': solveTotalWaysToSum,
  'Total Ways to Sum II': solveTotalWaysToSumII,
  'Spiralize Matrix': solveSpiralizeMatrix,
  'Array Jumping Game': solveArrayJumpingGame,
  'Array Jumping Game II': solveArrayJumpingGameII,
  'Merge Overlapping Intervals': solveMergeOverlappingIntervals,
  'Generate IP Addresses': solveGenerateIPAddresses,
  'Algorithmic Stock Trader I': solveStockTraderI,
  'Algorithmic Stock Trader II': solveStockTraderII,
  'Algorithmic Stock Trader III': solveStockTraderIII,
  'Algorithmic Stock Trader IV': solveStockTraderIV,
  'Minimum Path Sum in a Triangle': solveMinimumPathSum,
  'Unique Paths in a Grid I': solveUniquePathsI,
  'Unique Paths in a Grid II': solveUniquePathsII,
  'Shortest Path in a Grid': solveShortestPathInAGrid,
  'Sanitize Parentheses in Expression': solveSanitizeParentheses,
  'Find All Valid Math Expressions': solveFindAllValidMathExpressions,
  'HammingCodes: Integer to Encoded Binary': solveHammingEncode,
  'HammingCodes: Encoded Binary to Integer': solveHammingDecode,
  'Proper 2-Coloring of a Graph': solveProper2Coloring,
  'Compression I: RLE Compression': solveRLECompression,
  'Compression II: LZ Decompression': solveLZDecompression,
  'Compression III: LZ Compression': solveLZCompression,
  'Encryption I: Caesar Cipher': solveCaesarCipher,
  'Encryption II: Vigenère Cipher': solveVigenereCipher,
  'Square Root': solveSquareRoot,
  'Total Number of Primes': solveTotalPrimes,
  'Largest Rectangle in a Matrix': solveLargestRectangle,
}

/**
 * Solve one contract. Exported for the offline test harness
 * (tools/test-contracts); the game only ever calls main().
 * @param {string} type exact CodingContractName
 * @param {any} data value from ns.codingcontract.getData
 */
export function solveContract(type, data) {
  const solve = SOLVERS[type]
  if (!solve) throw new Error(`no solver for contract type '${type}'`)
  return solve(data)
}

// --------------------------------------------------------------------------
// Main
// --------------------------------------------------------------------------

export async function main(ns) {
  const watch = ns.args[0] === 'watch'
  const intervalMs = watch ? Math.max(1, Number(ns.args[1]) || 5) * 60000 : 0
  const only = watch ? null : ns.args[0]
  // Contracts that failed once are never retried this run: wrong answers burn
  // tries, and a contract self-destructs at max tries. Restarting clears it.
  const failed = new Set()

  if (watch) {
    ns.tprint(`contract.js: watching for contracts every ${intervalMs / 60000} min (kill contract.js to stop)`)
  }

  for (;;) {
    const { solved, failedCount, skipped } = await solvePass(ns, only, failed)
    // Quiet when there is nothing to report (watch mode passes every few
    // minutes; only interesting events reach the terminal). One-shot runs
    // always print the summary.
    if (!watch || solved > 0 || failedCount > 0 || skipped > 0) {
      ns.tprint(`contracts: ${solved} solved, ${failedCount} failed, ${skipped} skipped (no solver)`)
    }
    if (!watch) break
    await ns.sleep(intervalMs)
  }
}

// One scan+solve pass over `only` (or the whole network). Returns counts for
// the summary line; `failed` (host/file keys) accumulates across passes in
// watch mode so rejected contracts are not retried.
async function solvePass(ns, only, failed) {
  const hosts = only ? [only] : scanNetwork(ns)
  let solved = 0
  let failedCount = 0
  let skipped = 0

  for (const host of hosts) {
    let files
    try {
      files = ns.ls(host, '.cct')
    } catch {
      continue // server gone / unreachable
    }
    for (const file of files) {
      const key = `${host}/${file}`
      if (failed.has(key)) continue

      let type
      let data
      try {
        type = ns.codingcontract.getContractType(file, host)
        data = ns.codingcontract.getData(file, host)
      } catch {
        continue // not a contract after all (ls matches any "*.cct" text)
      }

      const solve = SOLVERS[type]
      if (!solve) {
        ns.tprint(`SKIP   ${key} [${type}]: no solver for this type`)
        failed.add(key) // don't re-report every pass
        skipped++
        continue
      }

      let answer
      try {
        answer = solve(data)
      } catch (err) {
        ns.tprint(`ERROR  ${key} [${type}]: solver threw: ${err}`)
        failed.add(key)
        failedCount++
        continue
      }

      try {
        const reward = ns.codingcontract.attempt(answer, file, host)
        if (reward) {
          ns.tprint(`SOLVED ${key} [${type}]: ${reward}`)
          solved++
        } else {
          ns.tprint(`FAILED ${key} [${type}]: answer rejected (try burned)`)
          failed.add(key)
          failedCount++
        }
      } catch (err) {
        // attempt() throws on invalid answer format or missing contract —
        // neither burns a try when the format is the problem.
        ns.tprint(`ERROR  ${key} [${type}]: attempt threw: ${err}`)
        failed.add(key)
        failedCount++
      }
    }
  }

  return { solved, failedCount, skipped }
}

// BFS over the network from home.
function scanNetwork(ns) {
  const seen = new Set(['home'])
  const queue = ['home']
  const order = ['home']
  while (queue.length > 0) {
    const host = queue.shift()
    let next
    try {
      next = ns.scan(host)
    } catch {
      next = []
    }
    for (const n of next) {
      if (!seen.has(n)) {
        seen.add(n)
        queue.push(n)
        order.push(n)
      }
    }
  }
  return order
}

// --------------------------------------------------------------------------
// Solver implementations (ported from bitburner-src CodingContract/contracts)
// --------------------------------------------------------------------------

function solveFindLargestPrimeFactor(n) {
  let fac = 2
  while (n > (fac - 1) * (fac - 1)) {
    while (n % fac === 0) {
      n = Math.round(n / fac)
    }
    ++fac
  }
  return n === 1 ? fac - 1 : n
}

function solveSubarrayWithMaximumSum(data) {
  const nums = data.slice()
  for (let i = 1; i < nums.length; i++) {
    nums[i] = Math.max(nums[i], nums[i] + nums[i - 1])
  }
  return Math.max(...nums)
}

function solveTotalWaysToSum(data) {
  const ways = new Array(data + 1).fill(0)
  ways[0] = 1
  for (let i = 1; i < data; ++i) {
    for (let j = i; j <= data; ++j) {
      ways[j] += ways[j - i]
    }
  }
  return ways[data]
}

function solveTotalWaysToSumII(data) {
  const n = data[0]
  const s = data[1]
  const ways = new Array(n + 1).fill(0)
  ways[0] = 1
  for (let i = 0; i < s.length; i++) {
    for (let j = s[i]; j <= n; j++) {
      ways[j] += ways[j - s[i]]
    }
  }
  return ways[n]
}

function solveSpiralizeMatrix(data) {
  const spiral = []
  const m = data.length
  const n = data[0].length
  let u = 0
  let d = m - 1
  let l = 0
  let r = n - 1
  let k = 0
  let done = false
  while (!done) {
    for (let col = l; col <= r; col++) {
      spiral[k] = data[u][col]
      ++k
    }
    if (++u > d) {
      done = true
      continue
    }
    for (let row = u; row <= d; row++) {
      spiral[k] = data[row][r]
      ++k
    }
    if (--r < l) {
      done = true
      continue
    }
    for (let col = r; col >= l; col--) {
      spiral[k] = data[d][col]
      ++k
    }
    if (--d < u) {
      done = true
      continue
    }
    for (let row = d; row >= u; row--) {
      spiral[k] = data[row][l]
      ++k
    }
    if (++l > r) {
      done = true
      continue
    }
  }
  return spiral
}

function solveArrayJumpingGame(data) {
  const n = data.length
  let i = 0
  for (let reach = 0; i < n && i <= reach; ++i) {
    reach = Math.max(i + data[i], reach)
  }
  return i === n ? 1 : 0
}

function solveArrayJumpingGameII(data) {
  const n = data.length
  let reach = 0
  let jumps = 0
  let lastJump = -1
  while (reach < n - 1) {
    let jumpedFrom = -1
    for (let i = reach; i > lastJump; i--) {
      if (i + data[i] > reach) {
        reach = i + data[i]
        jumpedFrom = i
      }
    }
    if (jumpedFrom === -1) {
      jumps = 0
      break
    }
    lastJump = jumpedFrom
    jumps++
  }
  return jumps
}

function solveMergeOverlappingIntervals(data) {
  const intervals = data.slice()
  intervals.sort((a, b) => a[0] - b[0])
  const result = []
  let start = intervals[0][0]
  let end = intervals[0][1]
  for (const interval of intervals) {
    if (interval[0] <= end) {
      end = Math.max(end, interval[1])
    } else {
      result.push([start, end])
      start = interval[0]
      end = interval[1]
    }
  }
  result.push([start, end])
  return result
}

function solveGenerateIPAddresses(data) {
  const ret = []
  for (let a = 1; a <= 3; ++a) {
    for (let b = 1; b <= 3; ++b) {
      for (let c = 1; c <= 3; ++c) {
        for (let d = 1; d <= 3; ++d) {
          if (a + b + c + d !== data.length) continue
          const A = parseInt(data.substring(0, a), 10)
          const B = parseInt(data.substring(a, a + b), 10)
          const C = parseInt(data.substring(a + b, a + b + c), 10)
          const D = parseInt(data.substring(a + b + c, a + b + c + d), 10)
          if (A <= 255 && B <= 255 && C <= 255 && D <= 255) {
            const ip = [A.toString(), '.', B.toString(), '.', C.toString(), '.', D.toString()].join('')
            if (ip.length === data.length + 3) ret.push(ip)
          }
        }
      }
    }
  }
  return ret
}

function solveStockTraderI(data) {
  let maxCur = 0
  let maxSoFar = 0
  for (let i = 1; i < data.length; ++i) {
    maxCur = Math.max(0, (maxCur += data[i] - data[i - 1]))
    maxSoFar = Math.max(maxCur, maxSoFar)
  }
  return maxSoFar
}

function solveStockTraderII(data) {
  let profit = 0
  for (let p = 1; p < data.length; p++) {
    profit += Math.max(data[p] - data[p - 1], 0)
  }
  return profit
}

function solveStockTraderIII(data) {
  let hold1 = Number.MIN_SAFE_INTEGER
  let hold2 = Number.MIN_SAFE_INTEGER
  let release1 = 0
  let release2 = 0
  for (const price of data) {
    release2 = Math.max(release2, hold2 + price)
    hold2 = Math.max(hold2, release1 - price)
    release1 = Math.max(release1, hold1 + price)
    hold1 = Math.max(hold1, price * -1)
  }
  return release2
}

function solveStockTraderIV(data) {
  const k = data[0]
  const prices = data[1]
  const len = prices.length
  if (len < 2) return 0
  if (k > len / 2) {
    let res = 0
    for (let i = 1; i < len; ++i) {
      res += Math.max(prices[i] - prices[i - 1], 0)
    }
    return res
  }
  const hold = new Array(k + 1)
  const rele = new Array(k + 1)
  for (let i = 0; i <= k; ++i) {
    hold[i] = Number.MIN_SAFE_INTEGER
    rele[i] = 0
  }
  for (let i = 0; i < len; ++i) {
    const cur = prices[i]
    for (let j = k; j > 0; --j) {
      rele[j] = Math.max(rele[j], hold[j] + cur)
      hold[j] = Math.max(hold[j], rele[j - 1] - cur)
    }
  }
  return rele[k]
}

function solveMinimumPathSum(data) {
  const n = data.length
  const dp = data[n - 1].slice()
  for (let i = n - 2; i > -1; --i) {
    for (let j = 0; j < data[i].length; ++j) {
      dp[j] = Math.min(dp[j], dp[j + 1]) + data[i][j]
    }
  }
  return dp[0]
}

function solveUniquePathsI(data) {
  const n = data[0] // rows
  const m = data[1] // columns
  const currentRow = new Array(n).fill(1)
  for (let row = 1; row < m; row++) {
    for (let i = 1; i < n; i++) {
      currentRow[i] += currentRow[i - 1]
    }
  }
  return currentRow[n - 1]
}

function solveUniquePathsII(data) {
  const grid = data.map((row) => row.slice())
  for (let i = 0; i < grid.length; i++) {
    for (let j = 0; j < grid[0].length; j++) {
      if (grid[i][j] === 1) {
        grid[i][j] = 0
      } else if (i === 0 && j === 0) {
        grid[0][0] = 1
      } else {
        grid[i][j] = (i > 0 ? grid[i - 1][j] : 0) + (j > 0 ? grid[i][j - 1] : 0)
      }
    }
  }
  return grid[grid.length - 1][grid[0].length - 1]
}

function solveShortestPathInAGrid(grid) {
  const height = grid.length
  const width = grid[0].length
  const dist = grid.map((row) => row.map(() => Infinity))
  const prev = grid.map((row) => row.map(() => null))
  dist[0][0] = 0
  const queue = [[0, 0]]
  // UDLR, in the game's neighbour order (any shortest path is accepted)
  const moves = [
    ['U', -1, 0],
    ['D', 1, 0],
    ['L', 0, -1],
    ['R', 0, 1],
  ]
  while (queue.length > 0) {
    const [y, x] = queue.shift()
    for (const [ch, dy, dx] of moves) {
      const ny = y + dy
      const nx = x + dx
      if (ny < 0 || ny >= height || nx < 0 || nx >= width || grid[ny][nx] !== 0) continue
      if (dist[ny][nx] !== Infinity) continue
      dist[ny][nx] = dist[y][x] + 1
      prev[ny][nx] = [y, x, ch]
      queue.push([ny, nx])
    }
  }
  const dstY = height - 1
  const dstX = width - 1
  if (!Number.isFinite(dist[dstY][dstX])) return ''
  const path = []
  let cur = [dstY, dstX]
  while (cur[0] !== 0 || cur[1] !== 0) {
    const [py, px, ch] = prev[cur[0]][cur[1]]
    path.push(ch)
    cur = [py, px]
  }
  return path.reverse().join('')
}

function solveSanitizeParentheses(data) {
  let left = 0
  let right = 0
  const res = []
  for (let i = 0; i < data.length; ++i) {
    if (data[i] === '(') {
      ++left
    } else if (data[i] === ')') {
      left > 0 ? --left : ++right
    }
  }

  function dfs(pair, index, left, right, s, solution) {
    if (s.length === index) {
      if (left === 0 && right === 0 && pair === 0) {
        for (let i = 0; i < res.length; i++) {
          if (res[i] === solution) return
        }
        res.push(solution)
      }
      return
    }
    if (s[index] === '(') {
      if (left > 0) {
        dfs(pair, index + 1, left - 1, right, s, solution)
      }
      dfs(pair + 1, index + 1, left, right, s, solution + s[index])
    } else if (s[index] === ')') {
      if (right > 0) dfs(pair, index + 1, left, right - 1, s, solution)
      if (pair > 0) dfs(pair - 1, index + 1, left, right, s, solution + s[index])
    } else {
      dfs(pair, index + 1, left, right, s, solution + s[index])
    }
  }

  dfs(0, 0, left, right, data, '')
  return res
}

function solveFindAllValidMathExpressions(data) {
  const num = data[0]
  const target = data[1]
  const result = []

  function helper(path, pos, evaluated, multed) {
    if (pos === num.length) {
      if (target === evaluated) {
        result.push(path)
      }
      return
    }
    for (let i = pos; i < num.length; ++i) {
      if (i !== pos && num[pos] === '0') break
      const cur = parseInt(num.substring(pos, i + 1), 10)
      if (pos === 0) {
        helper(String(cur), i + 1, cur, cur)
      } else {
        helper(path + '+' + cur, i + 1, evaluated + cur, cur)
        helper(path + '-' + cur, i + 1, evaluated - cur, -cur)
        helper(path + '*' + cur, i + 1, evaluated - multed + multed * cur, multed * cur)
      }
    }
  }

  helper('', 0, 0, 0)
  return result
}

function solveHammingEncode(data) {
  const enc = [0]
  const dataBits = data
    .toString(2)
    .split('')
    .reverse()
    .map((value) => parseInt(value, 10))
  let k = dataBits.length
  // Non-power-of-two positions get data bits (LSB-first fill, as in the game)
  for (let i = 1; k > 0; i++) {
    if (i & (i - 1)) {
      enc[i] = dataBits[--k]
    } else {
      enc[i] = 0
    }
  }
  let parityNumber = 0
  for (let i = 0; i < enc.length; i++) {
    if (enc[i]) parityNumber ^= i
  }
  const parityArray = parityNumber
    .toString(2)
    .split('')
    .reverse()
    .map((value) => parseInt(value, 10))
  for (let i = 0; i < parityArray.length; i++) {
    enc[2 ** i] = parityArray[i] ? 1 : 0
  }
  parityNumber = 0
  for (let i = 0; i < enc.length; i++) {
    if (enc[i]) parityNumber++
  }
  enc[0] = parityNumber % 2 === 0 ? 0 : 1
  return enc.join('')
}

function solveHammingDecode(data) {
  let err = 0
  const bits = []
  for (let i = 0; i < data.length; ++i) {
    const bit = parseInt(data[i], 10)
    bits[i] = bit
    if (bit) err ^= +i
  }
  if (err) bits[err] = bits[err] ? 0 : 1 // flip the corrupted bit
  let ans = ''
  for (let i = 1; i < bits.length; i++) {
    if (i & (i - 1)) ans += bits[i] // skip parity positions
  }
  return parseInt(ans, 2)
}

function solveProper2Coloring(data) {
  const n = data[0]
  const edges = data[1]
  const adj = Array.from({ length: n }, () => [])
  for (const [a, b] of edges) {
    adj[a].push(b)
    adj[b].push(a)
  }
  const color = new Array(n).fill(-1)
  for (let start = 0; start < n; start++) {
    if (color[start] !== -1) continue
    color[start] = 0
    const frontier = [start]
    while (frontier.length > 0) {
      const v = frontier.pop()
      for (const u of adj[v]) {
        if (color[u] === -1) {
          color[u] = color[v] === 0 ? 1 : 0
          frontier.push(u)
        } else if (color[u] === color[v]) {
          return [] // odd cycle: no proper 2-coloring exists
        }
      }
    }
  }
  return color
}

function solveRLECompression(plain) {
  if (plain.length === 0) return ''
  let out = ''
  let count = 1
  for (let i = 1; i < plain.length; i++) {
    if (count < 9 && plain[i] === plain[i - 1]) {
      count++
      continue
    }
    out += count + plain[i - 1]
    count = 1
  }
  out += count + plain[plain.length - 1]
  return out
}

// LZ chunk format (Compression II/III): each chunk starts with a length digit
// 1-9; type 1 copies the next L chars literally, type 2 is "L X" (repeat the
// char X positions back L times). A length digit 0 ends the chunk. The two
// types alternate; chunks may also end the string.
function lzDecode(compr) {
  let plain = ''
  for (let i = 0; i < compr.length; ) {
    const literalLength = compr.charCodeAt(i) - 0x30
    if (literalLength < 0 || literalLength > 9 || i + 1 + literalLength > compr.length) {
      return null
    }
    plain += compr.substring(i + 1, i + 1 + literalLength)
    i += 1 + literalLength
    if (i >= compr.length) break
    const backrefLength = compr.charCodeAt(i) - 0x30
    if (backrefLength < 0 || backrefLength > 9) {
      return null
    } else if (backrefLength === 0) {
      ++i
    } else {
      if (i + 1 >= compr.length) return null
      const backrefOffset = compr.charCodeAt(i + 1) - 0x30
      if (
        (backrefLength > 0 && (backrefOffset < 1 || backrefOffset > 9)) ||
        backrefOffset > plain.length
      ) {
        return null
      }
      for (let j = 0; j < backrefLength; ++j) {
        plain += plain[plain.length - backrefOffset]
      }
      i += 2
    }
  }
  return plain
}

function solveLZDecompression(compr) {
  return lzDecode(compr) ?? ''
}

// Minimum-length LZ encoding, same DP as the game's comprLZEncode. State
// [offset][length]: offset 0 = literal of that length, offset i>0 =
// backreference. The game's solver accepts ANY encoding of minimal length
// that decodes correctly, so deterministic tie-breaking is fine.
function lzEncode(plain) {
  const makeState = () => Array.from({ length: 10 }, () => new Array(10).fill(null))
  let curState = makeState()
  let newState = makeState()

  function set(state, i, j, str) {
    const current = state[i][j]
    if (current === null || str.length < current.length) {
      state[i][j] = str
    }
  }

  curState[0][1] = ''
  for (let i = 1; i < plain.length; ++i) {
    for (const row of newState) row.fill(null)
    const c = plain[i]

    // literals
    for (let length = 1; length <= 9; ++length) {
      const string = curState[0][length]
      if (string === null) continue
      if (length < 9) {
        set(newState, 0, length + 1, string)
      } else {
        set(newState, 0, 1, string + '9' + plain.substring(i - 9, i) + '0')
      }
      for (let offset = 1; offset <= Math.min(9, i); ++offset) {
        if (plain[i - offset] === c) {
          set(newState, offset, 1, string + String(length) + plain.substring(i - length, i))
        }
      }
    }

    // backreferences
    for (let offset = 1; offset <= 9; ++offset) {
      for (let length = 1; length <= 9; ++length) {
        const string = curState[offset][length]
        if (string === null) continue
        if (plain[i - offset] === c) {
          if (length < 9) {
            set(newState, offset, length + 1, string)
          } else {
            set(newState, offset, 1, string + '9' + String(offset) + '0')
          }
        }
        set(newState, 0, 1, string + String(length) + String(offset))
        for (let newOffset = 1; newOffset <= Math.min(9, i); ++newOffset) {
          if (plain[i - newOffset] === c) {
            set(newState, newOffset, 1, string + String(length) + String(offset) + '0')
          }
        }
      }
    }

    const tmp = newState
    newState = curState
    curState = tmp
  }

  let result = null
  for (let len = 1; len <= 9; ++len) {
    let string = curState[0][len]
    if (string === null) continue
    string += String(len) + plain.substring(plain.length - len)
    if (result === null || string.length < result.length) result = string
  }
  for (let offset = 1; offset <= 9; ++offset) {
    for (let len = 1; len <= 9; ++len) {
      let string = curState[offset][len]
      if (string === null) continue
      string += String(len) + String(offset)
      if (result === null || string.length < result.length) result = string
    }
  }
  return result ?? ''
}

function solveLZCompression(plain) {
  return lzEncode(plain)
}

function solveCaesarCipher(data) {
  const cipher = [...data[0]]
    .map((a) => (a === ' ' ? a : String.fromCharCode(((a.charCodeAt(0) - 65 - data[1] + 26) % 26) + 65)))
    .join('')
  return cipher
}

function solveVigenereCipher(data) {
  const cipher = [...data[0]]
    .map((a, i) =>
      a === ' '
        ? a
        : String.fromCharCode(((a.charCodeAt(0) - 2 * 65 + data[1].charCodeAt(i % data[1].length)) % 26) + 65),
    )
    .join('')
  return cipher
}

function solveSquareRoot(data) {
  // data is a ~200-digit bigint (getData output); the answer is
  // round(sqrt(data)), submitted as a decimal string (the game converts it
  // with BigInt(ans)). Newton's method on bigints, then round-to-nearest:
  // round(sqrt(x)) = r+1 exactly when x - r^2 > r, with r = floor(sqrt(x)).
  const n = typeof data === 'bigint' ? data : BigInt(data)
  if (n < 0n) throw new Error('square root of a negative number')
  if (n < 2n) return n.toString()
  let x = n
  let y = (x + 1n) / 2n
  while (y < x) {
    x = y
    y = (x + n / x) / 2n
  }
  const d = n - x * x
  return (d > x ? x + 1n : x).toString()
}

function solveTotalPrimes(data) {
  // Segmented sieve, ported from the game's totalPrimesInRange.
  let low = data[0]
  const high = data[1]

  function simpleSieve(max) {
    const primes = []
    const arr = new Array(max + 1)
    for (let i = 2; i * i <= max; i++) {
      if (!arr[i]) {
        for (let p = i * i; p <= max; p += i) {
          arr[p] = 1
        }
      }
    }
    for (let i = 2; i <= max; i++) {
      if (!arr[i]) primes.push(i)
    }
    return primes
  }

  if (low < 2) low = 2
  let primes = 0
  const arr = new Array(high - low + 1)
  const checks = simpleSieve(Math.ceil(Math.sqrt(high)))
  for (const i of checks) {
    const lim = Math.max(i, Math.ceil(low / i)) * i
    for (let j = lim; j <= high; j += i) {
      arr[j - low] = 1
    }
  }
  for (let a = 0; a <= high - low; a++) {
    if (!arr[a]) ++primes
  }
  return primes
}

function solveLargestRectangle(grid) {
  // Histogram method, ported from the game's largestRectangle getAnswer.
  // The game's solver accepts ANY all-zero rectangle whose area equals the
  // optimum, so returning the first maximal one is enough.
  const histograms = Array.from({ length: grid.length }, () => new Array(grid[0].length).fill(0))
  for (let i = 0; i < grid[0].length; i++) {
    let count = 0
    for (let j = 0; j < grid.length; j++) {
      if (grid[j][i] === 0) {
        count++
      } else {
        count = 0
      }
      histograms[j][i] = count
    }
  }
  let maxArea = 0
  let maxL = 0
  let maxR = 0
  let maxU = 0
  let maxD = 0
  for (let i = 0; i < histograms.length; i++) {
    const row = histograms[i]
    for (let j = 0; j < row.length; j++) {
      if (row[j] === 0) continue
      let left = j
      let right = j
      while (row[left - 1] >= row[j]) left--
      while (row[right + 1] >= row[j]) right++
      if ((right - left + 1) * row[j] > maxArea) {
        maxArea = (right - left + 1) * row[j]
        maxL = left
        maxR = right
        maxU = i - row[j] + 1
        maxD = i
      }
    }
  }
  return [
    [maxU, maxL],
    [maxD, maxR],
  ]
}