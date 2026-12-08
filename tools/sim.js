// Discrete-event simulator of the Bitburner agent fleet, using the exact
// formulas from bitburner-src (Hacking.ts, Server/formulas/grow.ts,
// ServerHelpers.ts, NetscriptHelpers.tsx helpers.hack, Constants.ts).
//
// Model: each agent.js script with L threads runs L concurrent loops; every
// loop's ns.grow/hack/weaken uses the script's full thread count as "power".
// All loops share one target server's state (money M, security S).

const SKILL = 137;

// Fleet from the live save: host -> [scriptThreads, cpuCores].
// A script with T threads runs T concurrent loops; each loop's ns.grow/hack/
// weaken uses ALL T threads (validateHGWOptions defaults to scriptRef.threads).
const HOSTS = [
  ['home', 4, 1], ['n00dles', 1, 1], ['foodnstuff', 6, 1], ['sigma-cosmetics', 6, 1],
  ['joesguns', 6, 1], ['nectar-net', 6, 1], ['hong-fang-tea', 6, 1], ['harakiri-sushi', 6, 1],
  ['phantasy', 13, 2], ['max-hardware', 13, 2], ['iron-gym', 13, 1], ['CSEC', 3, 1],
  ...Array.from({ length: 15 }, (_, i) => ['purch' + i, 3, 1]),
];
const FLEET = [];
for (const [host, T, cores] of HOSTS) {
  for (let i = 0; i < T; i++) FLEET.push({ L: T, cb: coreBonus(cores) });
}

// Candidate targets: [name, req, minSec, serverGrowth, moneyMax]
const TARGETS = {
  'n00dles': [1, 1, 3000, 1.75e6],
  'foodnstuff': [1, 3, 5, 50e6],
  'sigma-cosmetics': [5, 3, 10, 57.5e6],
  'joesguns': [10, 5, 20, 62.5e6],
  'nectar-net': [20, 7, 25, 68.75e6],
  'hong-fang-tea': [30, 5, 20, 75e6],
  'harakiri-sushi': [40, 5, 40, 100e6],
  'neo-net': [50, 8, 25, 125e6],
  'zer0': [75, 8, 40, 187.5e6],
  'max-hardware': [80, 5, 30, 250e6],
  'phantasy': [100, 7, 35, 600e6],
  'iron-gym': [100, 10, 20, 500e6],
};

const MAX_GROWTH_LOG = 0.00349388925425578; // ServerMaxGrowthLog
const FORTIFY = 0.002;                      // ServerFortifyAmount
const WEAKEN_AMT = 0.05;                    // ServerWeakenAmount

function coreBonus(cores) { return 1 + (cores - 1) / 16; }

function hackTime(S, req) { return 5 * (2.5 * req * S + 500) / (SKILL + 50); }
function percent(S, req) { return ((100 - S) / 100) * ((SKILL - req + 1) / SKILL) / 240; }
function hackChance(S, req) {
  const sf = 1.75 * SKILL;
  return ((sf - req) / sf) * ((100 - S) / 100);
}
function growthLog(S, sg, cb) {
  return Math.min(Math.log1p(0.03 / S), MAX_GROWTH_LOG) * (sg / 100) * cb;
}

// Simulate one (target, policy) for `duration` seconds; report the tail half.
function simulate(targetName, opts) {
  const [req, minSec, sg, maxMoney] = TARGETS[targetName];
  const { r, buffer, duration = 14400, seed = 12345 } = opts;

  // deterministic RNG
  let s = seed;
  const rand = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;

  const loops = FLEET.map((lp) => ({ L: lp.L, cb: lp.cb, next: rand() * 20 }));
  let M = opts.startM != null ? opts.startM : maxMoney * 0.05;
  let S = opts.startS != null ? opts.startS : minSec;

  let income = 0, incomeTail = 0, tTail = duration / 2;
  const timeFrac = { hack: 0, grow: 0, weaken: 0 };
  const counts = { hack: 0, grow: 0, weaken: 0 };
  let growAdded = 0, hackDrain = 0;
  let sumM = 0, sumS = 0, n = 0;
  let sumMHack = 0;

  // event queue: [time, loopIdx]
  const queue = loops.map((lp, i) => [lp.next, i]);
  queue.sort((a, b) => a[0] - b[0]);
  // simple binary heap
  const heap = [...queue];
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, rr = 2 * i + 2;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (rr < heap.length && heap[rr][0] < heap[m][0]) m = rr;
        if (m === i) break;
        [heap[i], heap[m]] = [heap[m], heap[i]];
        i = m;
      }
    }
    return top;
  };
  const push = (item) => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };

  let t = 0;
  while (heap.length) {
    const [et, li] = pop();
    if (et > duration) break;
    t = et;
    const lp = loops[li];
    const p = percent(S, req);
    let action, dt;
    const S0 = S; // action time uses the security at action start (game behavior)

    if (S > minSec + buffer) {
      action = 'weaken';
      counts.weaken++;
      S = Math.max(minSec, S - WEAKEN_AMT * lp.L * lp.cb);
      dt = 4 * hackTime(S0, req);
    } else if (M < r * maxMoney) {
      action = 'grow';
      counts.grow++;
      const k = growthLog(S0, sg, lp.cb);
      const mult = Math.exp(k * lp.L);
      const newM = Math.min(maxMoney, (M + lp.L) * mult);
      // usedCycles for fortify: cycles actually consumed, capped at threads
      let used = lp.L;
      if (newM >= maxMoney && M > 0) {
        used = Math.min(lp.L, Math.ceil(Math.log(maxMoney / M) / k));
      }
      used = Math.max(0, Math.min(used, lp.L));
      growAdded += newM - M;
      M = newM;
      S += 0.004 * used;
      dt = 3.2 * hackTime(S0, req);
    } else {
      action = 'hack';
      counts.hack++;
      dt = hackTime(S0, req);
      if (rand() < hackChance(S, req)) {
        const drain = Math.min(M, M * p * lp.L);
        M -= drain;
        income += drain;
        hackDrain += drain;
        sumMHack += M;
        if (t >= tTail) incomeTail += drain;
        S += FORTIFY * Math.min(lp.L, Math.ceil(1 / p));
      }
      // failure: no money, no fortify
    }

    timeFrac[action] += dt;
    if (t >= tTail) { sumM += M; sumS += S; n++; }
    lp.next = t + dt;
    push([lp.next, li]);
  }

  const total = timeFrac.hack + timeFrac.grow + timeFrac.weaken;
  return {
    target: targetName, r, buffer,
    incomePerSec: Math.round(incomeTail / (duration / 2)),
    growPerSec: Math.round(growAdded / duration),
    hackPerSec: Math.round(hackDrain / duration),
    counts,
    frac: { hack: +(timeFrac.hack / total).toFixed(3), grow: +(timeFrac.grow / total).toFixed(3), weaken: +(timeFrac.weaken / total).toFixed(3) },
    avgM: n ? Math.round(sumM / n / 1e6 * 10) / 10 : 0,
    avgMHack: counts.hack ? Math.round(sumMHack / counts.hack / 1e6 * 10) / 10 : 0,
    avgS: n ? Math.round(sumS / n * 10) / 10 : 0,
  };
}

// ---- final ranking at the new policy (r=0.9, buffer=0.5) ----
console.log('=== all targets, r=0.9, buffer=0.5 ===');
const ranked = [];
for (const name of Object.keys(TARGETS)) {
  const s = simulate(name, { r: 0.9, buffer: 0.5 });
  ranked.push(s);
}
ranked.sort((a, b) => b.incomePerSec - a.incomePerSec);
for (const s of ranked) {
  console.log(JSON.stringify({ t: s.target, income: s.incomePerSec, hack: s.frac.hack, grow: s.frac.grow, weak: s.frac.weaken, avgM: s.avgM, avgMHack: s.avgMHack, avgS: s.avgS }));
}
// formula check: min(growCapacity, hackCapacity) * max, in relative units
console.log('=== formula score (min of grow/hack capacity, x maxMoney) ===');
const SK = 137;
const frows = [];
for (const [name, [req, minSec, sg, max]] of Object.entries(TARGETS)) {
  const growthLog = Math.min(Math.log1p(0.03 / minSec), 0.00349388925425578) * (sg / 100);
  const hackTime = (5 * (2.5 * req * minSec + 500)) / (SK + 50);
  const growTime = 3.2 * hackTime;
  const percent = ((100 - minSec) / 100) * ((SK - req + 1) / SK) / 240;
  const growCap = growthLog * max / growTime;
  const hackCap = percent * max / hackTime;
  frows.push({ t: name, score: Math.round(Math.min(growCap, hackCap)), binding: growCap < hackCap ? 'grow' : 'hack' });
}
frows.sort((a, b) => b.score - a.score);
for (const f of frows) console.log(JSON.stringify(f));