// Stand-in for ../ContractTypes.ts (the game file mixes type definitions with
// two helpers; only the helpers are needed at runtime here).
export const CodingContractTypes = {}

export function parseArrayString(answer: string, isArrayOfArray = false): unknown {
  let modifiedAnswer = answer.trim()
  if (isArrayOfArray && modifiedAnswer === '[]') {
    return []
  }
  if (!modifiedAnswer.startsWith('[')) {
    modifiedAnswer = `[${modifiedAnswer}]`
  } else if (isArrayOfArray && !modifiedAnswer.startsWith('[[')) {
    modifiedAnswer = `[${modifiedAnswer}]`
  }
  try {
    return JSON.parse(modifiedAnswer)
  } catch (error) {
    console.error(`Invalid answer: ${answer}`)
    console.error(error)
    return null
  }
}

export function convert2DArrayToString(arr: number[][]): string {
  const components: string[] = []
  for (const e of arr) {
    const s = '[' + String(e) + ']'
    components.push(s)
  }
  return components.join(',').replace(/\s/g, '')
}