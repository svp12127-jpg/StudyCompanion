/*
 * Break Room mini games: the rules, with no React in sight.
 *
 * Why this file exists: game rules are easy to get subtly wrong, and rules that
 * live inside components can't be tested without a browser. Everything here is
 * a plain function: it takes values in and returns new values out, it never
 * changes what it was given, and anything random takes an `Rng` argument so a
 * test can make it predictable.
 *
 * Nothing in this file reads or writes saved study data. Games are in-memory
 * only and never touch academic progress.
 */

/* ------------------------------------------------------------------ */
/* Randomness helpers                                                  */
/* ------------------------------------------------------------------ */

/** A function that returns a number from 0 (inclusive) up to 1 (exclusive). */
export type Rng = () => number

/** The normal random source. Tests pass their own instead. */
export const systemRng: Rng = () => Math.random()

/** A small seedable random source, so tests can replay exactly the same game. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function randomInt(limit: number, rng: Rng): number {
  return Math.floor(rng() * limit)
}

/** Fisher-Yates shuffle. Returns a new array and leaves the input alone. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1, rng)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/* ------------------------------------------------------------------ */
/* 2048                                                                */
/* ------------------------------------------------------------------ */

export type Direction = 'up' | 'down' | 'left' | 'right'
export type Board2048 = number[][]

export type Game2048 = {
  board: Board2048
  score: number
  /** True once a 2048 tile has appeared. */
  won: boolean
  /** True once the player chose to carry on after winning. */
  continuing: boolean
  /** True when the board is full and no move can merge anything. */
  over: boolean
}

export const WIN_TILE = 2048

export function emptyBoard2048(): Board2048 {
  return Array.from({ length: 4 }, () => [0, 0, 0, 0])
}

/** Slide one row to the left, merging equal neighbours once each. */
export function slideLine(line: readonly number[]): { line: number[]; gained: number } {
  const tiles = line.filter((n) => n !== 0)
  const out: number[] = []
  let gained = 0
  for (let i = 0; i < tiles.length; i++) {
    if (i + 1 < tiles.length && tiles[i] === tiles[i + 1]) {
      const merged = tiles[i] * 2
      out.push(merged)
      gained += merged
      i++
    } else {
      out.push(tiles[i])
    }
  }
  while (out.length < line.length) out.push(0)
  return { line: out, gained }
}

function transpose(board: Board2048): Board2048 {
  return board[0].map((_, c) => board.map((row) => row[c]))
}

/** Apply one move. `moved` is false when nothing changed (so no tile should spawn). */
export function moveBoard(
  board: Board2048,
  dir: Direction,
): { board: Board2048; gained: number; moved: boolean } {
  const vertical = dir === 'up' || dir === 'down'
  const reverse = dir === 'right' || dir === 'down'
  const working = vertical ? transpose(board) : board.map((row) => [...row])
  let gained = 0
  const slid = working.map((row) => {
    const input = reverse ? [...row].reverse() : row
    const result = slideLine(input)
    gained += result.gained
    return reverse ? result.line.reverse() : result.line
  })
  const next = vertical ? transpose(slid) : slid
  const moved = next.some((row, r) => row.some((v, c) => v !== board[r][c]))
  return { board: moved ? next : board, gained, moved }
}

export function addRandomTile(board: Board2048, rng: Rng): Board2048 {
  const empty: [number, number][] = []
  board.forEach((row, r) => row.forEach((v, c) => v === 0 && empty.push([r, c])))
  if (empty.length === 0) return board
  const [r, c] = empty[randomInt(empty.length, rng)]
  const copy = board.map((row) => [...row])
  copy[r][c] = rng() < 0.9 ? 2 : 4
  return copy
}

/** True if any move would change the board. */
export function hasMoves2048(board: Board2048): boolean {
  const dirs: Direction[] = ['left', 'right', 'up', 'down']
  return dirs.some((d) => moveBoard(board, d).moved)
}

export function newGame2048(rng: Rng): Game2048 {
  const board = addRandomTile(addRandomTile(emptyBoard2048(), rng), rng)
  return { board, score: 0, won: false, continuing: false, over: false }
}

/**
 * One full turn: slide, add the score once, spawn a tile, then work out
 * win and game-over. Returns the same object when the move does nothing,
 * when the game is over, or while the win banner is waiting for a choice.
 */
export function applyMove2048(state: Game2048, dir: Direction, rng: Rng): Game2048 {
  if (state.over || (state.won && !state.continuing)) return state
  const moved = moveBoard(state.board, dir)
  if (!moved.moved) return state
  const board = addRandomTile(moved.board, rng)
  const reachedGoal = board.some((row) => row.some((v) => v >= WIN_TILE))
  return {
    board,
    score: state.score + moved.gained,
    won: state.won || reachedGoal,
    continuing: state.continuing,
    over: !hasMoves2048(board),
  }
}

/* ------------------------------------------------------------------ */
/* Memory matching                                                     */
/* ------------------------------------------------------------------ */

/** Each card is an index into this list, so every pair has an accessible name. */
export const MEMORY_SYMBOLS: { emoji: string; name: string }[] = [
  { emoji: '🌿', name: 'leaf' },
  { emoji: '☕', name: 'coffee cup' },
  { emoji: '🌙', name: 'moon' },
  { emoji: '🌊', name: 'wave' },
  { emoji: '🦊', name: 'fox' },
  { emoji: '🎵', name: 'music note' },
  { emoji: '☁️', name: 'cloud' },
  { emoji: '🌻', name: 'sunflower' },
]

export type MemoryState = {
  deck: number[]
  /** Cards currently face up and not yet matched (0, 1 or 2). */
  flipped: number[]
  matched: number[]
  moves: number
}

export function buildMemoryDeck(pairs: number, rng: Rng): number[] {
  const ids = Array.from({ length: Math.min(pairs, MEMORY_SYMBOLS.length) }, (_, i) => i)
  return shuffle([...ids, ...ids], rng)
}

export function newMemoryState(deck: number[]): MemoryState {
  return { deck, flipped: [], matched: [], moves: 0 }
}

/** Two cards are showing and they do not match. They stay up until hidden. */
export function hasMismatchShowing(state: MemoryState): boolean {
  return state.flipped.length === 2
}

export function isMemoryComplete(state: MemoryState): boolean {
  return state.deck.length > 0 && state.matched.length === state.deck.length
}

export function flipMemoryCard(state: MemoryState, index: number): MemoryState {
  if (index < 0 || index >= state.deck.length) return state
  if (state.matched.includes(index)) return state
  // Clicking while a mismatch is showing just hides it and opens the clicked
  // card (even one of the two that were showing), so nobody has to wait.
  if (state.flipped.length === 2) return { ...state, flipped: [index] }
  if (state.flipped.includes(index)) return state
  if (state.flipped.length === 0) return { ...state, flipped: [index] }
  const first = state.flipped[0]
  const moves = state.moves + 1
  if (state.deck[first] === state.deck[index]) {
    return { ...state, flipped: [], matched: [...state.matched, first, index], moves }
  }
  return { ...state, flipped: [first, index], moves }
}

export function hideMemoryMismatch(state: MemoryState): MemoryState {
  return state.flipped.length === 2 ? { ...state, flipped: [] } : state
}

/* ------------------------------------------------------------------ */
/* Tic-tac-toe                                                         */
/* ------------------------------------------------------------------ */

export type Mark = 'X' | 'O'
export type TttCell = Mark | null
export type TttLevel = 'easy' | 'smart'

const TTT_LINES: readonly (readonly [number, number, number])[] = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
]

export function emptyTttBoard(): TttCell[] {
  return Array<TttCell>(9).fill(null)
}

export function tttWinningLine(board: readonly TttCell[]): readonly number[] | null {
  for (const line of TTT_LINES) {
    const [a, b, c] = line
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return line
  }
  return null
}

export function tttWinner(board: readonly TttCell[]): Mark | null {
  const line = tttWinningLine(board)
  return line ? board[line[0]] : null
}

export function tttIsDraw(board: readonly TttCell[]): boolean {
  return !tttWinner(board) && board.every((c) => c !== null)
}

export function tttIsOver(board: readonly TttCell[]): boolean {
  return tttWinner(board) !== null || board.every((c) => c !== null)
}

/** Whose turn it is, worked out from the board itself so it can never go stale. */
export function tttNextMark(board: readonly TttCell[]): Mark {
  const x = board.filter((c) => c === 'X').length
  const o = board.filter((c) => c === 'O').length
  return x > o ? 'O' : 'X'
}

/** Place the next mark. Returns the same array if the move is not allowed. */
export function tttPlace(board: readonly TttCell[], index: number): TttCell[] {
  if (index < 0 || index > 8 || board[index] !== null || tttIsOver(board)) {
    return board as TttCell[]
  }
  const next = [...board]
  next[index] = tttNextMark(board)
  return next
}

function minimax(board: readonly TttCell[], bot: Mark): number {
  const winner = tttWinner(board)
  if (winner) return winner === bot ? 10 : -10
  if (board.every((c) => c !== null)) return 0
  const turn = tttNextMark(board)
  const scores = board.flatMap((c, i) => {
    if (c !== null) return []
    const next = [...board]
    next[i] = turn
    // Prefer faster wins and slower losses by nudging the score.
    const s = minimax(next, bot)
    return [s > 0 ? s - 1 : s < 0 ? s + 1 : 0]
  })
  return turn === bot ? Math.max(...scores) : Math.min(...scores)
}

/**
 * Choose a square for the bot (always the player whose turn it is).
 * 'easy' picks any free square. 'smart' plays perfectly, so the best a
 * human can do against it is a draw.
 */
export function tttBotMove(board: readonly TttCell[], level: TttLevel, rng: Rng): number | null {
  if (tttIsOver(board)) return null
  const free = board.flatMap((c, i) => (c === null ? [i] : []))
  if (free.length === 0) return null
  if (level === 'easy') return free[randomInt(free.length, rng)]
  const bot = tttNextMark(board)
  let best = -Infinity
  let bestMoves: number[] = []
  for (const i of free) {
    const next = [...board]
    next[i] = bot
    const score = minimax(next, bot)
    if (score > best) {
      best = score
      bestMoves = [i]
    } else if (score === best) {
      bestMoves.push(i)
    }
  }
  return bestMoves[randomInt(bestMoves.length, rng)]
}

/* ------------------------------------------------------------------ */
/* Word search                                                         */
/* ------------------------------------------------------------------ */

export const WORD_SEARCH_BANK: readonly string[] = [
  'COFFEE', 'CLOUD', 'MUSIC', 'GARDEN', 'BREEZE', 'SMILE', 'RIVER', 'SUNSET',
  'BLANKET', 'PILLOW', 'LANTERN', 'MEADOW', 'WHISPER', 'FOREST', 'SUNRISE',
  'PEBBLE', 'BREATHE', 'QUIET', 'COZY', 'HONEY', 'OCEAN', 'MOSS', 'CANDLE',
  'RAINY', 'LAVENDER', 'FEATHER', 'HARBOR', 'CLOVER', 'DAISY', 'WARMTH',
]

export type PlacedWord = { word: string; r: number; c: number; dr: number; dc: number }
export type WordSearchPuzzle = { size: number; grid: string[][]; words: PlacedWord[] }

/** Directions words may run: right, down, down-right and up-right. */
const WS_DIRECTIONS: readonly [number, number][] = [
  [0, 1], [1, 0], [1, 1], [-1, 1],
]

export const WORD_SEARCH_SIZE = 10
export const WORD_SEARCH_WORD_COUNT = 6

function canPlace(grid: string[][], word: string, r: number, c: number, dr: number, dc: number) {
  const size = grid.length
  for (let i = 0; i < word.length; i++) {
    const rr = r + dr * i
    const cc = c + dc * i
    if (rr < 0 || cc < 0 || rr >= size || cc >= size) return false
    if (grid[rr][cc] !== '' && grid[rr][cc] !== word[i]) return false
  }
  return true
}

export function buildWordSearch(rng: Rng): WordSearchPuzzle {
  const size = WORD_SEARCH_SIZE
  // Retry with a fresh word set in the (very rare) case a word cannot fit.
  for (let attempt = 0; attempt < 50; attempt++) {
    const grid: string[][] = Array.from({ length: size }, () => Array<string>(size).fill(''))
    const chosen = shuffle(WORD_SEARCH_BANK, rng).slice(0, WORD_SEARCH_WORD_COUNT)
    const placed: PlacedWord[] = []
    let ok = true
    for (const word of chosen) {
      let done = false
      for (let tries = 0; tries < 200 && !done; tries++) {
        const [dr, dc] = WS_DIRECTIONS[randomInt(WS_DIRECTIONS.length, rng)]
        const r = randomInt(size, rng)
        const c = randomInt(size, rng)
        if (!canPlace(grid, word, r, c, dr, dc)) continue
        for (let i = 0; i < word.length; i++) grid[r + dr * i][c + dc * i] = word[i]
        placed.push({ word, r, c, dr, dc })
        done = true
      }
      if (!done) {
        ok = false
        break
      }
    }
    if (!ok) continue
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (grid[r][c] === '') grid[r][c] = letters[randomInt(letters.length, rng)]
      }
    }
    return { size, grid, words: placed }
  }
  throw new Error('Could not build a word search')
}

/**
 * The cells on the straight line from `start` to `end` (inclusive), or null
 * if the two squares are not on a horizontal, vertical or diagonal line.
 */
export function lineBetween(
  start: readonly [number, number],
  end: readonly [number, number],
): [number, number][] | null {
  const dr = end[0] - start[0]
  const dc = end[1] - start[1]
  if (dr !== 0 && dc !== 0 && Math.abs(dr) !== Math.abs(dc)) return null
  const steps = Math.max(Math.abs(dr), Math.abs(dc))
  const sr = Math.sign(dr)
  const sc = Math.sign(dc)
  return Array.from({ length: steps + 1 }, (_, i) => [start[0] + sr * i, start[1] + sc * i])
}

/** Which not-yet-found word, if any, does the line from start to end spell (either direction)? */
export function matchWordSelection(
  puzzle: WordSearchPuzzle,
  found: readonly string[],
  start: readonly [number, number],
  end: readonly [number, number],
): { word: string; cells: [number, number][] } | null {
  const cells = lineBetween(start, end)
  if (!cells || cells.length < 2) return null
  const spelled = cells.map(([r, c]) => puzzle.grid[r][c]).join('')
  const reversed = [...spelled].reverse().join('')
  const hit = puzzle.words.find(
    (w) => !found.includes(w.word) && (w.word === spelled || w.word === reversed),
  )
  return hit ? { word: hit.word, cells } : null
}

/* ------------------------------------------------------------------ */
/* Sudoku                                                              */
/* ------------------------------------------------------------------ */

export type SudokuGrid = number[][]
export type SudokuDifficulty = 'easy' | 'medium'
export type SudokuPuzzle = { puzzle: SudokuGrid; solution: SudokuGrid }

const SUDOKU_SOLUTION: SudokuGrid = [
  [5, 3, 4, 6, 7, 8, 9, 1, 2],
  [6, 7, 2, 1, 9, 5, 3, 4, 8],
  [1, 9, 8, 3, 4, 2, 5, 6, 7],
  [8, 5, 9, 7, 6, 1, 4, 2, 3],
  [4, 2, 6, 8, 5, 3, 7, 9, 1],
  [7, 1, 3, 9, 2, 4, 8, 5, 6],
  [9, 6, 1, 5, 3, 7, 2, 8, 4],
  [2, 8, 7, 4, 1, 9, 6, 3, 5],
  [3, 4, 5, 2, 8, 6, 1, 7, 9],
]

/** Both start grids have exactly one solution; the tests prove it with a solver. */
export const SUDOKU_BASES: Record<SudokuDifficulty, SudokuPuzzle> = {
  easy: {
    puzzle: [
      [5, 3, 0, 0, 7, 0, 0, 0, 0],
      [6, 0, 0, 1, 9, 5, 0, 0, 0],
      [0, 9, 8, 0, 0, 0, 0, 6, 0],
      [8, 0, 0, 0, 6, 0, 0, 0, 3],
      [4, 0, 0, 8, 0, 3, 0, 0, 1],
      [7, 0, 0, 0, 2, 0, 0, 0, 6],
      [0, 6, 0, 0, 0, 0, 2, 8, 0],
      [0, 0, 0, 4, 1, 9, 0, 0, 5],
      [0, 0, 0, 0, 8, 0, 0, 7, 9],
    ],
    solution: SUDOKU_SOLUTION,
  },
  medium: {
    puzzle: [
      [0, 0, 0, 0, 0, 8, 0, 0, 0],
      [6, 0, 0, 0, 9, 0, 3, 4, 0],
      [0, 9, 8, 0, 0, 0, 0, 6, 0],
      [0, 0, 0, 7, 0, 1, 0, 0, 3],
      [4, 0, 6, 8, 0, 3, 7, 0, 1],
      [7, 0, 3, 0, 2, 4, 0, 0, 6],
      [9, 6, 0, 5, 0, 7, 2, 8, 4],
      [2, 8, 7, 0, 1, 9, 0, 0, 0],
      [0, 4, 0, 0, 0, 0, 0, 7, 0],
    ],
    solution: SUDOKU_SOLUTION,
  },
}

function permutedIndexes(rng: Rng): number[] {
  // Shuffle the three bands, and the three lines inside each band.
  const bands = shuffle([0, 1, 2], rng)
  return bands.flatMap((b) => shuffle([0, 1, 2], rng).map((i) => b * 3 + i))
}

/**
 * A fresh-looking puzzle with the same difficulty: relabel the digits and
 * shuffle rows/columns only within their bands, optionally transposing.
 * These changes keep every Sudoku rule intact, so a puzzle with a single
 * solution still has a single solution.
 */
export function newSudoku(difficulty: SudokuDifficulty, rng: Rng): SudokuPuzzle {
  const base = SUDOKU_BASES[difficulty]
  const digits = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rng)
  const rows = permutedIndexes(rng)
  const cols = permutedIndexes(rng)
  const flip = rng() < 0.5
  const remap = (grid: SudokuGrid): SudokuGrid =>
    rows.map((r) =>
      cols.map((c) => {
        const v = flip ? grid[c][r] : grid[r][c]
        return v === 0 ? 0 : digits[v - 1]
      }),
    )
  return { puzzle: remap(base.puzzle), solution: remap(base.solution) }
}

/** Keys like "r-c" for every filled cell that repeats a digit in its row, column or box. */
export function sudokuConflicts(grid: SudokuGrid): Set<string> {
  const bad = new Set<string>()
  const mark = (cells: [number, number][]) => {
    const seen = new Map<number, [number, number]>()
    for (const [r, c] of cells) {
      const v = grid[r][c]
      if (v === 0) continue
      const prev = seen.get(v)
      if (prev) {
        bad.add(`${prev[0]}-${prev[1]}`)
        bad.add(`${r}-${c}`)
      } else {
        seen.set(v, [r, c])
      }
    }
  }
  for (let i = 0; i < 9; i++) {
    mark(Array.from({ length: 9 }, (_, j) => [i, j]))
    mark(Array.from({ length: 9 }, (_, j) => [j, i]))
    const br = Math.floor(i / 3) * 3
    const bc = (i % 3) * 3
    mark(Array.from({ length: 9 }, (_, j) => [br + Math.floor(j / 3), bc + (j % 3)]))
  }
  return bad
}

/** Solved means every cell is filled and no rule is broken. No stored answer needed. */
export function isSudokuSolved(grid: SudokuGrid): boolean {
  return grid.every((row) => row.every((v) => v >= 1 && v <= 9)) && sudokuConflicts(grid).size === 0
}

/** Count solutions (stops at `limit`). Used by the tests to prove puzzles are fair. */
export function countSudokuSolutions(puzzle: SudokuGrid, limit = 2): number {
  const g = puzzle.map((r) => [...r])
  let found = 0
  const allowed = (r: number, c: number, v: number) => {
    for (let i = 0; i < 9; i++) if (g[r][i] === v || g[i][c] === v) return false
    const br = r - (r % 3)
    const bc = c - (c % 3)
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (g[br + a][bc + b] === v) return false
    return true
  }
  const solve = () => {
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (g[r][c] !== 0) continue
        for (let v = 1; v <= 9; v++) {
          if (!allowed(r, c, v)) continue
          g[r][c] = v
          solve()
          g[r][c] = 0
          if (found >= limit) return
        }
        return
      }
    }
    found++
  }
  solve()
  return found
}

/* ------------------------------------------------------------------ */
/* Maze                                                                */
/* ------------------------------------------------------------------ */

export type Maze = number[][] // 1 = wall, 0 = path

export const MAZE_SIZES = { small: 9, medium: 13, large: 17 } as const

/** Depth-first maze on odd-sized grids. Loop-based, so it cannot overflow the call stack. */
export function generateMaze(size: number, rng: Rng): Maze {
  const maze: Maze = Array.from({ length: size }, () => Array<number>(size).fill(1))
  maze[1][1] = 0
  const stack: [number, number][] = [[1, 1]]
  const steps: [number, number][] = [[0, 2], [0, -2], [2, 0], [-2, 0]]
  while (stack.length > 0) {
    const [r, c] = stack[stack.length - 1]
    const options = shuffle(steps, rng).filter(([dr, dc]) => {
      const nr = r + dr
      const nc = c + dc
      return nr > 0 && nr < size - 1 && nc > 0 && nc < size - 1 && maze[nr][nc] === 1
    })
    if (options.length === 0) {
      stack.pop()
      continue
    }
    const [dr, dc] = options[0]
    maze[r + dr / 2][c + dc / 2] = 0
    maze[r + dr][c + dc] = 0
    stack.push([r + dr, c + dc])
  }
  return maze
}

export function mazeGoal(size: number): [number, number] {
  return [size - 2, size - 2]
}

/** Try to step; walls and the outer edge block the move. */
export function stepInMaze(
  maze: Maze,
  pos: readonly [number, number],
  dir: Direction,
): [number, number] {
  const [dr, dc] =
    dir === 'up' ? [-1, 0] : dir === 'down' ? [1, 0] : dir === 'left' ? [0, -1] : [0, 1]
  const nr = pos[0] + dr
  const nc = pos[1] + dc
  return maze[nr]?.[nc] === 0 ? [nr, nc] : [pos[0], pos[1]]
}

/** Is the goal reachable from the start? Always true for generated mazes. */
export function mazeIsSolvable(maze: Maze): boolean {
  const size = maze.length
  const goal = mazeGoal(size)
  const seen = new Set<string>(['1-1'])
  const queue: [number, number][] = [[1, 1]]
  while (queue.length > 0) {
    const [r, c] = queue.shift() as [number, number]
    if (r === goal[0] && c === goal[1]) return true
    for (const d of ['up', 'down', 'left', 'right'] as Direction[]) {
      const [nr, nc] = stepInMaze(maze, [r, c], d)
      const key = `${nr}-${nc}`
      if (!seen.has(key)) {
        seen.add(key)
        queue.push([nr, nc])
      }
    }
  }
  return false
}

/* ------------------------------------------------------------------ */
/* Nonograms                                                           */
/* ------------------------------------------------------------------ */

/** 0 = empty, 1 = filled, 2 = marked as "not filled" (a cross). */
export type NonogramCell = 0 | 1 | 2
export type NonogramPuzzle = { name: string; solution: number[][] }

/** Every picture below has exactly one solution; the tests prove it. */
export const NONOGRAM_PUZZLES: readonly NonogramPuzzle[] = [
  { name: 'Heart', solution: [[0,1,0,1,0],[1,1,1,1,1],[1,1,1,1,1],[0,1,1,1,0],[0,0,1,0,0]] },
  { name: 'Smiley', solution: [[0,1,0,1,0],[0,1,0,1,0],[0,0,0,0,0],[1,0,0,0,1],[0,1,1,1,0]] },
  { name: 'House', solution: [[0,0,1,0,0],[0,1,1,1,0],[1,1,1,1,1],[1,1,0,1,1],[1,1,0,1,1]] },
  { name: 'Tree', solution: [[0,0,1,0,0],[0,1,1,1,0],[1,1,1,1,1],[0,0,1,0,0],[0,0,1,0,0]] },
  { name: 'Mug', solution: [[1,1,1,1,0],[1,1,1,1,1],[1,1,1,1,1],[1,1,1,1,0],[0,1,1,1,0]] },
  { name: 'Sailboat', solution: [[0,0,1,0,0],[0,1,1,0,0],[1,1,1,1,0],[0,0,1,0,0],[1,1,1,1,1]] },
  { name: 'Flower', solution: [[0,1,0,1,0],[1,1,1,1,1],[0,1,1,1,0],[0,0,1,0,0],[0,1,1,1,0]] },
]

/** Run lengths of filled squares in one line, e.g. [1,1,0,1,1,1] gives [2, 3]. Empty line gives [0]. */
export function lineClues(line: readonly number[]): number[] {
  const runs: number[] = []
  let count = 0
  for (const v of line) {
    if (v === 1) count++
    else if (count > 0) {
      runs.push(count)
      count = 0
    }
  }
  if (count > 0) runs.push(count)
  return runs.length > 0 ? runs : [0]
}

export function rowClues(solution: readonly (readonly number[])[]): number[][] {
  return solution.map((row) => lineClues(row))
}

export function columnClues(solution: readonly (readonly number[])[]): number[][] {
  return solution[0].map((_, c) => lineClues(solution.map((row) => row[c])))
}

const sameClues = (a: number[][], b: number[][]) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Solved means the filled squares produce exactly the clues. That accepts any
 * grid that satisfies the clues, not only one stored answer. Crosses (2) count as empty.
 */
export function isNonogramSolved(
  puzzle: NonogramPuzzle,
  grid: readonly (readonly number[])[],
): boolean {
  return (
    sameClues(rowClues(grid), rowClues(puzzle.solution)) &&
    sameClues(columnClues(grid), columnClues(puzzle.solution))
  )
}

/** How many filled squares are not part of the picture. Used for a gentle "Check". */
export function nonogramMistakes(puzzle: NonogramPuzzle, grid: readonly (readonly number[])[]): number {
  let wrong = 0
  grid.forEach((row, r) =>
    row.forEach((v, c) => {
      if (v === 1 && puzzle.solution[r][c] !== 1) wrong++
    }),
  )
  return wrong
}

/** Count grids that satisfy the clues (stops at `limit`). Used by the tests. */
export function countNonogramSolutions(puzzle: NonogramPuzzle, limit = 2): number {
  const n = puzzle.solution.length
  const rows = rowClues(puzzle.solution)
  const cols = columnClues(puzzle.solution)
  const candidates = rows.map((clue) => {
    const out: number[][] = []
    for (let mask = 0; mask < 1 << n; mask++) {
      const line = Array.from({ length: n }, (_, i) => (mask >> i) & 1)
      if (JSON.stringify(lineClues(line)) === JSON.stringify(clue)) out.push(line)
    }
    return out
  })
  let found = 0
  const grid: number[][] = []
  const walk = (r: number) => {
    if (found >= limit) return
    if (r === n) {
      if (sameClues(columnClues(grid), cols)) found++
      return
    }
    for (const line of candidates[r]) {
      grid.push(line)
      walk(r + 1)
      grid.pop()
    }
  }
  walk(0)
  return found
}

/* ------------------------------------------------------------------ */
/* Fun trivia                                                          */
/* ------------------------------------------------------------------ */

/**
 * Only well-established facts. If a question has a disputed answer it does
 * not belong here. `correct` is stored separately so the order of options
 * can be shuffled every time without losing track of the right one.
 */
export type TriviaItem = { question: string; correct: string; wrong: [string, string, string] }

export const TRIVIA_ITEMS: readonly TriviaItem[] = [
  { question: 'Which planet is known as the Red Planet?', correct: 'Mars', wrong: ['Venus', 'Mercury', 'Jupiter'] },
  { question: 'What is the only mammal capable of true, sustained flight?', correct: 'Bat', wrong: ['Flying squirrel', 'Sugar glider', 'Colugo'] },
  { question: 'How many hearts does an octopus have?', correct: 'Three', wrong: ['One', 'Two', 'Eight'] },
  { question: 'What colour is a polar bear’s skin underneath its white-looking fur?', correct: 'Black', wrong: ['Pink', 'White', 'Grey'] },
  { question: 'Which is the largest ocean on Earth?', correct: 'Pacific', wrong: ['Atlantic', 'Indian', 'Arctic'] },
  { question: 'What is a group of crows traditionally called?', correct: 'A murder', wrong: ['A parliament', 'A gaggle', 'A pod'] },
  { question: 'What is the hardest naturally occurring material?', correct: 'Diamond', wrong: ['Quartz', 'Granite', 'Steel'] },
  { question: 'How many legs does a spider have?', correct: 'Eight', wrong: ['Six', 'Ten', 'Twelve'] },
  { question: 'Which is the tallest animal in the world?', correct: 'Giraffe', wrong: ['Elephant', 'Ostrich', 'Camel'] },
  { question: 'Which gas do plants take in from the air for photosynthesis?', correct: 'Carbon dioxide', wrong: ['Oxygen', 'Nitrogen', 'Helium'] },
  { question: 'How many keys does a standard piano have?', correct: '88', wrong: ['72', '66', '100'] },
  { question: 'What is the smallest prime number?', correct: '2', wrong: ['0', '1', '3'] },
  { question: 'What do you call a baby kangaroo?', correct: 'A joey', wrong: ['A cub', 'A pup', 'A kit'] },
  { question: 'Mixing blue and yellow paint gives which colour?', correct: 'Green', wrong: ['Purple', 'Orange', 'Brown'] },
  { question: 'How many strings does a standard violin have?', correct: 'Four', wrong: ['Three', 'Five', 'Six'] },
  { question: 'What is the largest planet in our solar system?', correct: 'Jupiter', wrong: ['Saturn', 'Neptune', 'Earth'] },
  { question: 'Which planet is closest to the Sun?', correct: 'Mercury', wrong: ['Venus', 'Mars', 'Earth'] },
  { question: 'Botanically speaking, a banana is a type of what?', correct: 'Berry', wrong: ['Nut', 'Drupe', 'Citrus fruit'] },
  { question: 'How do honeybees tell each other where flowers are?', correct: 'A waggle dance', wrong: ['A buzzing song', 'A scent trail only', 'Tiny flags'] },
  { question: 'What mostly gives flamingos their pink colour?', correct: 'Pigments in their food', wrong: ['Sunburn', 'Pink water', 'Their feathers are dyed by mud'] },
  { question: 'What is the study of weather called?', correct: 'Meteorology', wrong: ['Geology', 'Astronomy', 'Ecology'] },
  { question: 'How many sides does a hexagon have?', correct: 'Six', wrong: ['Five', 'Seven', 'Eight'] },
  { question: 'In My Neighbor Totoro, what comes to pick Totoro up at the bus stop?', correct: 'The Catbus', wrong: ['A train', 'A boat', 'A taxi'] },
  { question: 'Which planet has the most known moons?', correct: 'Saturn', wrong: ['Mars', 'Earth', 'Venus'] },
]

export type TriviaQuestion = { question: string; options: string[]; answerIndex: number }

export const TRIVIA_ROUND_LENGTH = 8

/** A shuffled round of questions, each with shuffled options. */
export function buildTriviaRound(rng: Rng, length = TRIVIA_ROUND_LENGTH): TriviaQuestion[] {
  return shuffle(TRIVIA_ITEMS, rng)
    .slice(0, length)
    .map((item) => {
      const options = shuffle([item.correct, ...item.wrong], rng)
      return { question: item.question, options, answerIndex: options.indexOf(item.correct) }
    })
}

/* ------------------------------------------------------------------ */
/* Daily word guess                                                    */
/* ------------------------------------------------------------------ */

export const GUESS_WORDS: readonly string[] = [
  'CLOUD', 'SMILE', 'PEACE', 'RIVER', 'MUSIC', 'LIGHT', 'QUIET', 'BREAD', 'CHAIR', 'DREAM',
  'EARTH', 'FIELD', 'GRASS', 'HAPPY', 'HEART', 'HONEY', 'LEMON', 'MANGO', 'OCEAN', 'PAPER',
  'PIANO', 'PLANT', 'RAINY', 'SLEEP', 'SOUND', 'STONE', 'SUNNY', 'SWEET', 'TABLE', 'TIGER',
  'TRAIN', 'WATER', 'WHALE', 'WORLD', 'BEACH', 'BLOOM', 'BRAVE', 'BRUSH', 'CANDY', 'CLEAN',
  'CLOCK', 'COAST', 'CRANE', 'DAISY', 'DANCE', 'FLAME', 'FRESH', 'GLOBE', 'GREEN', 'LAUGH',
  'MAPLE', 'PEARL', 'PLAIN', 'ROBIN', 'SCARF', 'SHINE', 'SKATE', 'SNACK', 'SPARK', 'STORM',
  'SUGAR', 'TOAST', 'TULIP', 'VOICE', 'WHEAT', 'LUCKY',
]

export const GUESS_LENGTH = 5
export const GUESS_TRIES = 6
export type LetterResult = 'exact' | 'near' | 'miss'

/** The same word for everyone on a given local calendar day. */
export function dailyWord(date: Date, words: readonly string[] = GUESS_WORDS): string {
  const days = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000)
  return words[((days % words.length) + words.length) % words.length]
}

/**
 * Score a guess like the classic word game. Handles repeated letters properly:
 * a letter is only marked "near" as many times as it still appears unmatched
 * in the target.
 */
export function scoreGuess(guess: string, target: string): LetterResult[] {
  const result: LetterResult[] = Array<LetterResult>(guess.length).fill('miss')
  const remaining = new Map<string, number>()
  for (let i = 0; i < target.length; i++) {
    if (guess[i] === target[i]) result[i] = 'exact'
    else remaining.set(target[i], (remaining.get(target[i]) ?? 0) + 1)
  }
  for (let i = 0; i < guess.length; i++) {
    if (result[i] === 'exact') continue
    const left = remaining.get(guess[i]) ?? 0
    if (left > 0) {
      result[i] = 'near'
      remaining.set(guess[i], left - 1)
    }
  }
  return result
}

/** Clean typed input down to the letters A-Z. */
export function cleanGuess(raw: string): string {
  return raw.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, GUESS_LENGTH)
}
