// Stubs for the game-source modules the contract files import.
export function getRandomIntInclusive(min: number, max: number): number {
  if (!Number.isInteger(min) || !Number.isInteger(max)) {
    throw new Error(`getRandomIntInclusive: min/max must be integers (got ${min}, ${max})`)
  }
  if (min > max) throw new Error(`getRandomIntInclusive: min ${min} > max ${max}`)
  return Math.floor(Math.random() * (max - min + 1)) + min
}

export function exceptionAlert(e: unknown, _isPlayerSafe = false): void {
  console.error('exceptionAlert:', e instanceof Error ? e.stack : String(e))
}

export function randomBigIntExclusive(maxExclusive: bigint): bigint {
  if (maxExclusive <= 0n) return 0n
  const bits = maxExclusive.toString(2).length
  for (;;) {
    let v = 0n
    for (let i = 0; i < bits; i++) v = (v << 1n) | BigInt(Math.random() < 0.5 ? 0 : 1)
    if (v < maxExclusive) return v
  }
}