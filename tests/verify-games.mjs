// Verifies the mini game rules (src/data/miniGamesLogic.ts) and a few
// structural promises about the game components. Bundles the real TypeScript
// with esbuild, same approach as the other verify scripts.
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outfile = path.join(mkdtempSync(path.join(tmpdir(), 'sc-games-')), 'bundle.mjs')
await build({
  entryPoints: [path.join(root, 'src/data/miniGamesLogic.ts')],
  bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'error',
})
const m = await import(pathToFileURL(outfile).href)

let passed = 0
let failed = 0
async function test(name, fn) {
  try { await fn(); passed++; console.log(`PASS: ${name}`) }
  catch (err) { failed++; console.log(`FAIL: ${name}\n      ${err.message}`) }
}
const read = (p) => readFileSync(path.join(root, p), 'utf8')

/* ---------- shared ---------- */
await test('shuffle returns a permutation and never changes its input', () => {
  const input = [1, 2, 3, 4, 5, 6, 7, 8]
  const copy = [...input]
  const out = m.shuffle(input, m.seededRng(7))
  assert.deepEqual(input, copy)
  assert.deepEqual([...out].sort(), copy)
})

/* ---------- 2048 ---------- */
await test('2048: slideLine merges each pair once and scores correctly', () => {
  assert.deepEqual(m.slideLine([2, 2, 2, 2]), { line: [4, 4, 0, 0], gained: 8 })
  assert.deepEqual(m.slideLine([2, 2, 4, 0]), { line: [4, 4, 0, 0], gained: 4 })
  assert.deepEqual(m.slideLine([4, 2, 2, 0]), { line: [4, 4, 0, 0], gained: 4 })
  assert.deepEqual(m.slideLine([0, 2, 0, 2]), { line: [4, 0, 0, 0], gained: 4 })
  assert.deepEqual(m.slideLine([2, 4, 8, 16]), { line: [2, 4, 8, 16], gained: 0 })
})
await test('2048: all four directions move tiles the right way', () => {
  const b = [[0,0,0,2],[0,0,0,0],[0,0,0,0],[2,0,0,0]]
  assert.deepEqual(m.moveBoard(b, 'left').board[0], [2,0,0,0])
  assert.deepEqual(m.moveBoard(b, 'right').board[3], [0,0,0,2])
  assert.equal(m.moveBoard(b, 'up').board[0][3], 2)
  assert.equal(m.moveBoard(b, 'down').board[3][3], 2)
  assert.equal(m.moveBoard(b, 'down').board[3][0], 2)
})
await test('2048: a move that changes nothing spawns nothing and returns the same state', () => {
  const state = { board: [[2,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0]], score: 0, won: false, continuing: false, over: false }
  assert.equal(m.applyMove2048(state, 'left', m.seededRng(1)), state)
  assert.equal(m.applyMove2048(state, 'up', m.seededRng(1)), state)
})
await test('2048: a real move adds score once and spawns exactly one tile', () => {
  const state = { board: [[2,2,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0]], score: 10, won: false, continuing: false, over: false }
  const next = m.applyMove2048(state, 'left', m.seededRng(3))
  assert.equal(next.score, 14)
  assert.equal(next.board.flat().filter((v) => v > 0).length, 2)
})
await test('2048: game over is detected only when full with no merges', () => {
  const stuck = [[2,4,2,4],[4,2,4,2],[2,4,2,4],[4,2,4,2]]
  assert.equal(m.hasMoves2048(stuck), false)
  const mergeable = [[2,4,2,4],[4,2,4,2],[2,4,2,4],[4,2,4,4]]
  assert.equal(m.hasMoves2048(mergeable), true)
  // After sliding right the only free square (bottom-left) gets a 2 or 4 that
  // touches only 8, 32 and bigger tiles, so the board is dead for any spawn.
  const nearly = { board: [[8,16,8,16],[16,8,16,8],[8,16,8,16],[32,64,128,0]], score: 0, won: false, continuing: false, over: false }
  for (let seed = 1; seed <= 20; seed++) {
    const r = m.applyMove2048(nearly, 'right', m.seededRng(seed))
    assert.equal(r.over, true, `seed ${seed}`)
    assert.equal(m.hasMoves2048(r.board), false)
  }
  const over = { ...nearly, over: true }
  assert.equal(m.applyMove2048(over, 'right', m.seededRng(1)), over)
})
await test('2048: reaching 2048 pauses for a choice, and continuing unlocks play', () => {
  const state = { board: [[1024,1024,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0]], score: 0, won: false, continuing: false, over: false }
  const won = m.applyMove2048(state, 'left', m.seededRng(2))
  assert.equal(won.won, true)
  assert.equal(won.score, 2048)
  assert.equal(m.applyMove2048(won, 'right', m.seededRng(2)), won)
  const go = { ...won, continuing: true }
  assert.notEqual(m.applyMove2048(go, 'right', m.seededRng(2)), go)
})
await test('2048: a new game starts with two tiles, zero score, not over', () => {
  const g = m.newGame2048(m.seededRng(9))
  assert.equal(g.board.flat().filter((v) => v > 0).length, 2)
  assert.equal(g.score, 0)
  assert.equal(g.over || g.won, false)
})

/* ---------- Memory ---------- */
await test('memory: deck holds each symbol exactly twice', () => {
  for (const pairs of [6, 8]) {
    const deck = m.buildMemoryDeck(pairs, m.seededRng(pairs))
    assert.equal(deck.length, pairs * 2)
    for (let id = 0; id < pairs; id++) assert.equal(deck.filter((x) => x === id).length, 2)
  }
})
await test('memory: match, mismatch, hide, and completion all behave', () => {
  const deck = [0, 1, 0, 1]
  let s = m.newMemoryState(deck)
  s = m.flipMemoryCard(s, 0)
  s = m.flipMemoryCard(s, 1)
  assert.equal(m.hasMismatchShowing(s), true)
  assert.equal(s.moves, 1)
  s = m.hideMemoryMismatch(s)
  assert.deepEqual(s.flipped, [])
  s = m.flipMemoryCard(s, 0); s = m.flipMemoryCard(s, 2)
  assert.deepEqual(s.matched, [0, 2])
  assert.equal(m.isMemoryComplete(s), false)
  s = m.flipMemoryCard(s, 1); s = m.flipMemoryCard(s, 3)
  assert.equal(m.isMemoryComplete(s), true)
  assert.equal(s.moves, 3)
})
await test('memory: same card twice, matched cards, and a third card during a mismatch are handled', () => {
  let s = m.newMemoryState([0, 1, 0, 1])
  s = m.flipMemoryCard(s, 0)
  assert.equal(m.flipMemoryCard(s, 0), s)
  s = m.flipMemoryCard(s, 1)
  const s3 = m.flipMemoryCard(s, 2)
  assert.deepEqual(s3.flipped, [2])
  assert.equal(s3.moves, s.moves)
  // clicking one of the two showing cards retries from that card
  assert.deepEqual(m.flipMemoryCard(s, 1).flipped, [1])
  assert.equal(m.flipMemoryCard(s, 1).moves, s.moves)
})

/* ---------- Tic-tac-toe ---------- */
await test('tic-tac-toe: detects all 8 winning lines, draws, and over', () => {
  const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]]
  for (const l of lines) {
    const b = Array(9).fill(null); l.forEach((i) => (b[i] = 'O'))
    assert.equal(m.tttWinner(b), 'O')
    assert.deepEqual([...m.tttWinningLine(b)], l)
    assert.equal(m.tttIsOver(b), true)
  }
  const draw = ['X','O','X','X','O','O','O','X','X']
  assert.equal(m.tttWinner(draw), null)
  assert.equal(m.tttIsDraw(draw), true)
})
await test('tic-tac-toe: turn comes from the board, and nothing can be placed after the game ends', () => {
  let b = m.emptyTttBoard()
  assert.equal(m.tttNextMark(b), 'X')
  b = m.tttPlace(b, 0); assert.equal(m.tttNextMark(b), 'O')
  assert.equal(m.tttPlace(b, 0), b)
  const won = ['X','X','X','O','O',null,null,null,null]
  assert.equal(m.tttPlace(won, 8), won)
})
await test('tic-tac-toe: smart bot never loses against any human play (exhaustive)', () => {
  let games = 0
  const explore = (board) => {
    if (m.tttIsOver(board)) {
      games++
      assert.notEqual(m.tttWinner(board), 'X', 'human beat the smart bot')
      return
    }
    for (let i = 0; i < 9; i++) {
      if (board[i] !== null) continue
      let next = m.tttPlace(board, i)
      if (!m.tttIsOver(next)) next = m.tttPlace(next, m.tttBotMove(next, 'smart', m.seededRng(i + games)))
      explore(next)
    }
  }
  explore(m.emptyTttBoard())
  assert.ok(games > 100)
})
await test('tic-tac-toe: smart bot takes a win and blocks a loss; easy bot only picks free squares', () => {
  const win = ['O','O',null,'X','X',null,'X',null,null] // O to move, wins at 2
  assert.equal(m.tttBotMove(win, 'smart', m.seededRng(1)), 2)
  const block = ['X','X',null,'O',null,null,null,null,null]
  assert.equal(m.tttBotMove(block, 'smart', m.seededRng(1)), 2)
  for (let seed = 0; seed < 50; seed++) {
    const pick = m.tttBotMove(['X','O','X','O','X',null,null,null,null], 'easy', m.seededRng(seed))
    assert.ok([5,6,7,8].includes(pick))
  }
  assert.equal(m.tttBotMove(['X','X','X',null,null,null,'O','O',null], 'easy', m.seededRng(1)), null)
})

/* ---------- Word search ---------- */
await test('word search: every word is really at its recorded place, for many seeds', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const p = m.buildWordSearch(m.seededRng(seed))
    assert.equal(p.words.length, m.WORD_SEARCH_WORD_COUNT)
    assert.equal(new Set(p.words.map((w) => w.word)).size, p.words.length)
    for (const w of p.words) {
      const spelled = [...w.word].map((_, i) => p.grid[w.r + w.dr * i][w.c + w.dc * i]).join('')
      assert.equal(spelled, w.word, `seed ${seed}`)
    }
    assert.ok(p.grid.every((row) => row.every((ch) => /^[A-Z]$/.test(ch))))
  }
})
await test('word search: selection must be a straight line and matches both directions', () => {
  const p = m.buildWordSearch(m.seededRng(11))
  const w = p.words[0]
  const a = [w.r, w.c]
  const b = [w.r + w.dr * (w.word.length - 1), w.c + w.dc * (w.word.length - 1)]
  assert.equal(m.matchWordSelection(p, [], a, b).word, w.word)
  assert.equal(m.matchWordSelection(p, [], b, a).word, w.word)
  assert.equal(m.matchWordSelection(p, [w.word], a, b), null, 'already-found words do not match twice')
  assert.equal(m.lineBetween([0, 0], [1, 2]), null, 'knight-move is not a line')
  assert.equal(m.lineBetween([0, 0], [2, 2]).length, 3)
  assert.equal(m.matchWordSelection(p, [], a, a), null)
})
await test('word search: new puzzles differ from each other (restart is not a replay)', () => {
  const a = JSON.stringify(m.buildWordSearch(m.seededRng(1)).grid)
  const b = JSON.stringify(m.buildWordSearch(m.seededRng(2)).grid)
  assert.notEqual(a, b)
})

/* ---------- Sudoku ---------- */
await test('sudoku: both starting puzzles are valid and have exactly one solution', () => {
  for (const level of ['easy', 'medium']) {
    const { puzzle, solution } = m.SUDOKU_BASES[level]
    assert.equal(m.isSudokuSolved(solution), true)
    assert.ok(puzzle.every((row, r) => row.every((v, c) => v === 0 || v === solution[r][c])))
    assert.equal(m.countSudokuSolutions(puzzle), 1, `${level} must have one solution`)
  }
})
await test('sudoku: shuffled puzzles stay valid and unique', () => {
  for (let seed = 1; seed <= 12; seed++) {
    for (const level of ['easy', 'medium']) {
      const { puzzle, solution } = m.newSudoku(level, m.seededRng(seed))
      assert.equal(m.isSudokuSolved(solution), true)
      assert.ok(puzzle.every((row, r) => row.every((v, c) => v === 0 || v === solution[r][c])))
      assert.equal(m.countSudokuSolutions(puzzle), 1)
    }
  }
})
await test('sudoku: conflicts are found, and completion is judged by the rules', () => {
  const g = m.SUDOKU_BASES.easy.puzzle.map((r) => [...r])
  assert.equal(m.sudokuConflicts(g).size, 0)
  g[0][2] = 5 // clashes with the 5 at row 0, col 0
  assert.ok(m.sudokuConflicts(g).has('0-2') && m.sudokuConflicts(g).has('0-0'))
  assert.equal(m.isSudokuSolved(g), false)
  assert.equal(m.isSudokuSolved(m.SUDOKU_BASES.easy.solution), true)
})

/* ---------- Maze ---------- */
await test('maze: every generated maze is solvable, walled in, with open start and goal', () => {
  for (const size of Object.values(m.MAZE_SIZES)) {
    for (let seed = 1; seed <= 100; seed++) {
      const maze = m.generateMaze(size, m.seededRng(seed))
      assert.equal(maze.length, size)
      assert.equal(maze[1][1], 0)
      const g = m.mazeGoal(size)
      assert.equal(maze[g[0]][g[1]], 0)
      assert.equal(m.mazeIsSolvable(maze), true, `size ${size} seed ${seed}`)
      for (let i = 0; i < size; i++) assert.ok(maze[0][i] === 1 && maze[size-1][i] === 1 && maze[i][0] === 1 && maze[i][size-1] === 1)
    }
  }
})
await test('maze: walls and edges block movement, open squares allow it', () => {
  const maze = [[1,1,1],[1,0,0],[1,1,1]]
  assert.deepEqual(m.stepInMaze(maze, [1, 1], 'right'), [1, 2])
  assert.deepEqual(m.stepInMaze(maze, [1, 1], 'up'), [1, 1])
  assert.deepEqual(m.stepInMaze(maze, [1, 2], 'right'), [1, 2])
})

/* ---------- Nonograms ---------- */
await test('nonogram: clue calculation', () => {
  assert.deepEqual(m.lineClues([1,1,0,1,1,1]), [2, 3])
  assert.deepEqual(m.lineClues([0,0,0]), [0])
  assert.deepEqual(m.lineClues([1,0,1]), [1, 1])
})
await test('nonogram: every shipped picture is square and has exactly one solution', () => {
  assert.ok(m.NONOGRAM_PUZZLES.length >= 5)
  for (const p of m.NONOGRAM_PUZZLES) {
    assert.ok(p.solution.every((r) => r.length === p.solution.length), p.name)
    assert.equal(m.countNonogramSolutions(p), 1, p.name)
  }
})
await test('nonogram: solved is judged by clues, crosses count as empty, mistakes are counted', () => {
  const p = m.NONOGRAM_PUZZLES[0]
  const blank = p.solution.map((r) => r.map(() => 0))
  assert.equal(m.isNonogramSolved(p, blank), false)
  assert.equal(m.isNonogramSolved(p, p.solution), true)
  const withCrosses = p.solution.map((r) => r.map((v) => (v ? 1 : 2)))
  assert.equal(m.isNonogramSolved(p, withCrosses), true)
  const wrong = p.solution.map((r) => [...r]); wrong[0][0] = 1
  assert.equal(m.nonogramMistakes(p, wrong), 1)
})

/* ---------- Trivia ---------- */
await test('trivia: every question is well formed, with 4 distinct options', () => {
  const qs = new Set()
  for (const t of m.TRIVIA_ITEMS) {
    assert.equal(new Set([t.correct, ...t.wrong]).size, 4, t.question)
    assert.ok(!qs.has(t.question)); qs.add(t.question)
  }
  assert.ok(m.TRIVIA_ITEMS.length >= m.TRIVIA_ROUND_LENGTH * 2)
})
await test('trivia: a round shuffles options but always points at the right answer', () => {
  const answerOf = new Map(m.TRIVIA_ITEMS.map((t) => [t.question, t.correct]))
  const positions = new Set()
  for (let seed = 1; seed <= 60; seed++) {
    const round = m.buildTriviaRound(m.seededRng(seed))
    assert.equal(round.length, m.TRIVIA_ROUND_LENGTH)
    assert.equal(new Set(round.map((q) => q.question)).size, round.length)
    for (const q of round) {
      assert.equal(q.options[q.answerIndex], answerOf.get(q.question))
      positions.add(q.answerIndex)
    }
  }
  assert.equal(positions.size, 4, 'correct answer should appear in every position')
})

/* ---------- Daily word guess ---------- */
await test('word guess: word list is clean (5 letters, A-Z, no duplicates)', () => {
  assert.ok(m.GUESS_WORDS.length >= 50)
  assert.ok(m.GUESS_WORDS.every((w) => /^[A-Z]{5}$/.test(w)))
  assert.equal(new Set(m.GUESS_WORDS).size, m.GUESS_WORDS.length)
})
await test('word guess: scoring handles repeated letters like the classic game', () => {
  assert.deepEqual(m.scoreGuess('CLOUD', 'CLOUD'), Array(5).fill('exact'))
  assert.deepEqual(m.scoreGuess('SPEED', 'ABIDE'), ['miss','miss','near','miss','near'])
  assert.deepEqual(m.scoreGuess('ALLOY', 'LLAMA'), ['near','exact','near','miss','miss'])
  assert.deepEqual(m.scoreGuess('EERIE', 'GREEN'), ['near','near','near','miss','miss'])
})
await test('word guess: daily word is stable within a day, changes day to day, and cycles the list', () => {
  const a = m.dailyWord(new Date(2026, 5, 10, 0, 5))
  assert.equal(a, m.dailyWord(new Date(2026, 5, 10, 23, 55)))
  assert.notEqual(a, m.dailyWord(new Date(2026, 5, 11, 12, 0)))
  const seen = new Set()
  for (let d = 0; d < m.GUESS_WORDS.length; d++) seen.add(m.dailyWord(new Date(2026, 0, 1 + d)))
  assert.equal(seen.size, m.GUESS_WORDS.length)
  assert.equal(m.cleanGuess('ab1c-d eF'), 'ABCDE')
})

/* ---------- Structure: keyboard, timers, isolation ---------- */
const files = ['src/components/BreakRoomGames.tsx', 'src/components/BreakRoomGamesPart2.tsx']
await test('no game listens for keys on window or document', () => {
  for (const f of files) {
    const src = read(f)
    assert.doesNotMatch(src, /(window|document)\.addEventListener/, f)
    assert.doesNotMatch(src, /useEffect\([^)]*keydown/s, f)
  }
})
await test('no countdown, interval or animation loop; the one timeout is cleaned up', () => {
  const src = files.map(read).join('\n')
  assert.doesNotMatch(src, /setInterval|requestAnimationFrame|Notification|alert\(|confirm\(|window\.open|autoPlay/i)
  assert.equal((src.match(/setTimeout/g) ?? []).length, 1)
  assert.match(src, /clearTimeout/)
})
await test('games cannot reach study data: no storage, types or app-state imports', () => {
  for (const f of [...files, 'src/data/miniGamesLogic.ts']) {
    const imports = [...read(f).matchAll(/from '([^']+)'/g)].map((x) => x[1])
    for (const i of imports) {
      assert.ok(['react', './BreakRoomGamesPart2', '../data/miniGamesLogic'].includes(i), `${f} imports ${i}`)
    }
    assert.doesNotMatch(read(f), /indexedDB|localStorage|sessionStorage/)
  }
})
await test('Break Room shows the real games hub and marks Mini games as built', () => {
  assert.match(read('src/components/BreakRoom.tsx'), /<MiniGamesHub \/>/)
  assert.match(read('src/data/breakRoomCategories.ts'), /id: 'games'[\s\S]*?built: true/)
})

console.log(`\n${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
console.log('ALL MINI GAME RULE CHECKS PASSED')
