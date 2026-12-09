// Registry of the game's REAL contract definitions, imported from the official
// source (copied into this directory with import paths rewritten).
import { algorithmicStockTrader } from './contracts/AlgorithmicStockTrader.ts'
import { arrayJumpingGame } from './contracts/ArrayJumpingGame.ts'
import { compression } from './contracts/Compression.ts'
import { encryption } from './contracts/Encryption.ts'
import { findAllValidMathExpressions } from './contracts/FindAllValidMathExpressions.ts'
import { findLargestPrimeFactor } from './contracts/FindLargestPrimeFactor.ts'
import { generateIPAddresses } from './contracts/GenerateIPAddresses.ts'
import { hammingCode } from './contracts/HammingCode.ts'
import { largestRectangle } from './contracts/LargestRectangle.ts'
import { mergeOverlappingIntervals } from './contracts/MergeOverlappingIntervals.ts'
import { minimumPathSumInATriangle } from './contracts/MinimumPathSumInATriangle.ts'
import { proper2ColoringOfAGraph } from './contracts/Proper2ColoringOfAGraph.ts'
import { sanitizeParenthesesInExpression } from './contracts/SanitizeParenthesesInExpression.ts'
import { shortestPathInAGrid } from './contracts/ShortestPathInAGrid.ts'
import { spiralizeMatrix } from './contracts/SpiralizeMatrix.ts'
import { squareRoot } from './contracts/SquareRoot.ts'
import { subarrayWithMaximumSum } from './contracts/SubarrayWithMaximumSum.ts'
import { totalPrimesInRange } from './contracts/TotalPrimesInRange.ts'
import { totalWaysToSum } from './contracts/TotalWaysToSum.ts'
import { uniquePathsInAGrid } from './contracts/UniquePathsInAGrid.ts'

export const GAME_TYPES: Record<string, any> = {
  ...algorithmicStockTrader,
  ...arrayJumpingGame,
  ...compression,
  ...encryption,
  ...findAllValidMathExpressions,
  ...findLargestPrimeFactor,
  ...generateIPAddresses,
  ...hammingCode,
  ...largestRectangle,
  ...mergeOverlappingIntervals,
  ...minimumPathSumInATriangle,
  ...proper2ColoringOfAGraph,
  ...sanitizeParenthesesInExpression,
  ...shortestPathInAGrid,
  ...spiralizeMatrix,
  ...squareRoot,
  ...subarrayWithMaximumSum,
  ...totalPrimesInRange,
  ...totalWaysToSum,
  ...uniquePathsInAGrid,
}