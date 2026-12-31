import { useEffect, useReducer, useRef, useState, type KeyboardEvent } from 'react'
import {
  DailyGuessGame,
  MazeGame,
  NonogramGame,
  TriviaGame,
} from './BreakRoomGamesPart2'
import {
  applyMove2048,
  buildMemoryDeck,
  buildWordSearch,
  emptyTttBoard,
  flipMemoryCard,
  hasMismatchShowing,
  hideMemoryMismatch,
  isMemoryComplete,
  isSudokuSolved,
  matchWordSelection,
  MEMORY_SYMBOLS,
  newGame2048,
  newMemoryState,
  newSudoku,
  systemRng,
  tttBotMove,
  tttIsDraw,
  tttIsOver,
  tttNextMark,
  tttPlace,
  tttWinner,
  tttWinningLine,
  WIN_TILE,
  type Direction,
  type SudokuDifficulty,
  type TttCell,
  type TttLevel,
} from '../data/miniGamesLogic'
import './BreakRoomGames.css'

/*
 * Mini games. Everything here lives in memory only: nothing is saved, and
 * nothing touches courses, attempts or revision data. The games take no props
 * on purpose, so they cannot reach study progress.
 *
 * Keyboard rule: arrow keys are handled on the game board itself (it can take
 * focus), never on the whole window, so the rest of the app is never affected.
 */

export type MiniGameId =
  | 'sudoku'
  | 'word-search'
  | '2048'
  | 'memory'
  | 'tic-tac-toe'
  | 'trivia'
  | 'maze'
  | 'nonogram'
  | 'daily-guess'

const gameCards: { id: MiniGameId; title: string; tag: string }[] = [
  { id: 'sudoku', title: 'Sudoku', tag: 'Numbers · easy or medium' },
  { id: 'word-search', title: 'Word Search', tag: 'Find six hidden words' },
  { id: '2048', title: '2048', tag: 'Slide and merge tiles' },
  { id: 'memory', title: 'Memory Matching', tag: 'Cards · 6 or 8 pairs' },
  { id: 'tic-tac-toe', title: 'Tic-Tac-Toe', tag: 'Bot or two players' },
  { id: 'trivia', title: 'Fun Trivia', tag: 'Light questions, no score' },
  { id: 'maze', title: 'Maze', tag: 'A new maze every time' },
  { id: 'nonogram', title: 'Nonograms', tag: 'Picture logic' },
  { id: 'daily-guess', title: 'Daily Word Guess', tag: 'Five letters, six tries' },
]

export function MiniGamesHub() {
  // null means "show the list of games". Nothing starts until the person picks one.
  const [activeGame, setActiveGame] = useState<MiniGameId | null>(null)

  const panel = (id: MiniGameId, children: React.ReactNode) => (
    // Every game stays mounted and is only hidden, so switching games never
    // throws away a half-finished puzzle.
    <div
      key={id}
      id={`br-game-${id}`}
      role="region"
      aria-label={gameCards.find((g) => g.id === id)?.title}
      hidden={activeGame !== id}
    >
      {children}
    </div>
  )

  return (
    <div className="br-games-wrap">
      <nav className="br-game-pills" aria-label="Choose a mini game">
        <button
          type="button"
          className="br-pill"
          aria-current={activeGame === null ? 'true' : undefined}
          onClick={() => setActiveGame(null)}
        >
          <strong>All games</strong>
        </button>
        {gameCards.map((g) => (
          <button
            key={g.id}
            type="button"
            className="br-pill"
            aria-current={activeGame === g.id ? 'true' : undefined}
            onClick={() => setActiveGame(g.id)}
          >
            <strong>{g.title}</strong>
          </button>
        ))}
      </nav>

      {activeGame === null && (
        <ul className="br-game-list">
          {gameCards.map((g) => (
            <li key={g.id}>
              <button type="button" className="br-game-card" onClick={() => setActiveGame(g.id)}>
                <span className="br-game-card-title">{g.title}</span>
                <span className="br-game-card-tag">{g.tag}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="br-game-stage">
        {panel('sudoku', <SudokuGame />)}
        {panel('word-search', <WordSearchGame />)}
        {panel('2048', <Game2048 />)}
        {panel('memory', <MemoryGame />)}
        {panel('tic-tac-toe', <TicTacToeGame />)}
        {panel('trivia', <TriviaGame />)}
        {panel('maze', <MazeGame />)}
        {panel('nonogram', <NonogramGame />)}
        {panel('daily-guess', <DailyGuessGame />)}
      </div>
    </div>
  )
}

/* ==================== 1. SUDOKU ==================== */

function SudokuGame() {
  const [diff, setDiff] = useState<SudokuDifficulty>('easy')
  const [game, setGame] = useState(() => newSudoku('easy', systemRng))
  const [board, setBoard] = useState<number[][]>(() => game.puzzle.map((r) => [...r]))
  const [wrong, setWrong] = useState<Set<string>>(new Set())
  const [status, setStatus] = useState<string | null>(null)
  const gridRef = useRef<HTMLDivElement>(null)

  const solved = isSudokuSolved(board)

  function start(nextDiff: SudokuDifficulty, fresh: boolean) {
    // fresh = a new puzzle; otherwise restart the one on screen.
    const next = fresh || nextDiff !== diff ? newSudoku(nextDiff, systemRng) : game
    setDiff(nextDiff)
    setGame(next)
    setBoard(next.puzzle.map((r) => [...r]))
    setWrong(new Set())
    setStatus(null)
  }

  function checkBoard() {
    const bad = new Set<string>()
    let empty = 0
    board.forEach((row, r) =>
      row.forEach((v, c) => {
        if (v === 0) empty++
        // Safe to compare with the stored answer: each puzzle has exactly one solution.
        else if (v !== game.solution[r][c]) bad.add(`${r}-${c}`)
      }),
    )
    setWrong(bad)
    if (bad.size === 0 && empty === 0) setStatus('Solved. Nicely done.')
    else if (bad.size === 0) setStatus(`Everything so far is right. ${empty} squares left.`)
    else setStatus(`${bad.size} square${bad.size === 1 ? '' : 's'} don’t match yet (marked).`)
  }

  function onGridKey(e: KeyboardEvent<HTMLDivElement>) {
    const t = e.target as HTMLElement
    if (!(t instanceof HTMLInputElement) || e.altKey || e.ctrlKey || e.metaKey) return
    const r = Number(t.dataset.r)
    const c = Number(t.dataset.c)
    const move: Record<string, [number, number]> = {
      ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
    }
    const d = move[e.key]
    if (!d) return
    const nr = r + d[0]
    const nc = c + d[1]
    if (nr < 0 || nr > 8 || nc < 0 || nc > 8) return
    e.preventDefault()
    gridRef.current?.querySelector<HTMLInputElement>(`[data-r="${nr}"][data-c="${nc}"]`)?.focus()
  }

  return (
    <div className="br-game-box">
      <div className="br-game-head">
        <div>
          <h3>Sudoku</h3>
          <p className="br-muted">Fill every row, column and 3×3 box with 1–9. Arrow keys move between squares.</p>
        </div>
        <div className="br-row">
          <button type="button" className="br-toggle" aria-pressed={diff === 'easy'} onClick={() => start('easy', false)}>Easy</button>
          <button type="button" className="br-toggle" aria-pressed={diff === 'medium'} onClick={() => start('medium', false)}>Medium</button>
          <button type="button" className="button" onClick={checkBoard}>Check</button>
          <button type="button" className="button" onClick={() => start(diff, false)}>Restart</button>
          <button type="button" className="button" onClick={() => start(diff, true)}>New puzzle</button>
        </div>
      </div>

      <div className="br-sudoku-grid" ref={gridRef} onKeyDown={onGridKey}>
        {board.map((row, r) =>
          row.map((val, c) => {
            const fixed = game.puzzle[r][c] !== 0
            const cls = [
              'br-sudoku-cell',
              fixed ? 'is-fixed' : '',
              wrong.has(`${r}-${c}`) ? 'is-wrong' : '',
              c % 3 === 2 && c < 8 ? 'br-box-r' : '',
              r % 3 === 2 && r < 8 ? 'br-box-b' : '',
            ].join(' ')
            return (
              <input
                key={`${r}-${c}`}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                readOnly={fixed}
                data-r={r}
                data-c={c}
                aria-label={`Row ${r + 1}, column ${c + 1}${fixed ? ', given' : ''}`}
                className={cls}
                value={val === 0 ? '' : String(val)}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => {
                  if (fixed) return
                  // Keep only the last digit typed so a filled square can be overwritten.
                  const digits = e.target.value.replace(/[^1-9]/g, '')
                  const n = digits ? Number(digits[digits.length - 1]) : 0
                  setBoard((prev) =>
                    prev.map((rr, ri) => (ri === r ? rr.map((cc, ci) => (ci === c ? n : cc)) : rr)),
                  )
                  setWrong(new Set())
                  setStatus(null)
                }}
              />
            )
          }),
        )}
      </div>
      <p className="br-status" role="status">
        {solved ? 'Solved. Nicely done.' : status}
      </p>
    </div>
  )
}

/* ==================== 2. WORD SEARCH ==================== */

function WordSearchGame() {
  const [puzzle, setPuzzle] = useState(() => buildWordSearch(systemRng))
  const [start, setStart] = useState<[number, number] | null>(null)
  const [found, setFound] = useState<string[]>([])
  const [foundCells, setFoundCells] = useState<string[]>([])
  const [hint, setHint] = useState<string | null>(null)
  const [message, setMessage] = useState('Pick the first letter of a word, then its last letter.')

  const words = puzzle.words.map((w) => w.word)
  const complete = found.length === words.length

  function clearProgress() {
    setStart(null)
    setFound([])
    setFoundCells([])
    setHint(null)
  }

  function restart() {
    clearProgress()
    setMessage('Back to the start. Same puzzle, fresh progress.')
  }

  function newPuzzle() {
    setPuzzle(buildWordSearch(systemRng))
    clearProgress()
    setMessage('A new puzzle. Pick a first letter, then a last letter.')
  }

  function pick(r: number, c: number) {
    setHint(null)
    if (complete) return
    if (!start) {
      setStart([r, c])
      setMessage('Now pick the last letter of the word.')
      return
    }
    if (start[0] === r && start[1] === c) {
      setStart(null)
      setMessage('Selection cleared.')
      return
    }
    const hit = matchWordSelection(puzzle, found, start, [r, c])
    if (hit) {
      const nextFound = [...found, hit.word]
      setFound(nextFound)
      setFoundCells((p) => [...p, ...hit.cells.map(([rr, cc]) => `${rr}-${cc}`)])
      setStart(null)
      setMessage(
        nextFound.length === words.length
          ? 'You found every word. Nicely done.'
          : `Found ${hit.word}.`,
      )
    } else {
      // Treat the second pick as a new starting point so a slip is easy to fix.
      setStart([r, c])
      setMessage('That isn’t one of the words. Starting again from this letter.')
    }
  }

  function showHint() {
    const next = puzzle.words.find((w) => !found.includes(w.word))
    if (!next) return
    setHint(`${next.r}-${next.c}`)
    setMessage(`One of the words starts with ${next.word[0]} at the highlighted square.`)
  }

  return (
    <div className="br-game-box">
      <div className="br-game-head">
        <div>
          <h3>Word Search</h3>
          <p className="br-muted">
            Words run across, down or diagonally, and may read forwards or backwards.{' '}
            {found.length}/{words.length} found.
          </p>
        </div>
        <div className="br-row">
          <button type="button" className="button" onClick={showHint} disabled={complete}>Hint</button>
          <button type="button" className="button" onClick={restart}>Restart</button>
          <button type="button" className="button" onClick={newPuzzle}>New puzzle</button>
        </div>
      </div>

      <div className="br-ws-layout">
        <div
          className="br-ws-grid"
          style={{ gridTemplateColumns: `repeat(${puzzle.size}, 1fr)` }}
        >
          {puzzle.grid.map((row, r) =>
            row.map((ch, c) => {
              const key = `${r}-${c}`
              const isStart = start?.[0] === r && start?.[1] === c
              const cls = [
                'br-ws-cell',
                isStart ? 'is-sel' : '',
                foundCells.includes(key) ? 'is-found' : '',
                hint === key ? 'is-hint' : '',
              ].join(' ')
              return (
                <button
                  key={key}
                  type="button"
                  className={cls}
                  aria-label={`${ch}, row ${r + 1}, column ${c + 1}`}
                  aria-pressed={isStart}
                  onClick={() => pick(r, c)}
                >
                  {ch}
                </button>
              )
            }),
          )}
        </div>
        <ul className="br-ws-words" aria-label="Words to find">
          {words.map((w) => (
            <li key={w} className={found.includes(w) ? 'is-found' : ''}>
              {w}
              {found.includes(w) && <span className="br-visually-hidden"> (found)</span>}
            </li>
          ))}
        </ul>
      </div>
      <p className="br-status" role="status">{message}</p>
    </div>
  )
}

/* ==================== 3. 2048 ==================== */

const ARROW_TO_DIR: Record<string, Direction> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
}

function Game2048() {
  const [game, setGame] = useState(() => newGame2048(systemRng))
  const boardRef = useRef<HTMLDivElement>(null)

  function move(dir: Direction) {
    setGame((prev) => applyMove2048(prev, dir, systemRng))
  }

  function restart() {
    setGame(newGame2048(systemRng))
    boardRef.current?.focus()
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const dir = ARROW_TO_DIR[e.key]
    if (!dir) return
    e.preventDefault()
    move(dir)
  }

  return (
    <div className="br-game-box">
      <div className="br-game-head">
        <div>
          <h3>2048</h3>
          <p className="br-muted">
            Merge matching tiles. Click the board (or Tab to it), then use the arrow keys, or use the buttons. Total: {game.score}
          </p>
        </div>
        <button type="button" className="button" onClick={restart}>Restart</button>
      </div>

      <div
        ref={boardRef}
        className="br-2048-grid"
        tabIndex={0}
        role="group"
        aria-label="2048 board. Use the arrow keys to slide tiles."
        onKeyDown={onKeyDown}
        onClick={() => boardRef.current?.focus()}
      >
        {game.board.flat().map((val, idx) => (
          <div key={idx} className={`br-2048-tile ${val ? `v-${Math.min(val, 4096)}` : ''}`}>
            {val || ''}
          </div>
        ))}
      </div>

      <div className="br-dpad" aria-label="Move buttons">
        <button type="button" className="button" aria-label="Slide left" onClick={() => move('left')}>←</button>
        <button type="button" className="button" aria-label="Slide up" onClick={() => move('up')}>↑</button>
        <button type="button" className="button" aria-label="Slide down" onClick={() => move('down')}>↓</button>
        <button type="button" className="button" aria-label="Slide right" onClick={() => move('right')}>→</button>
      </div>

      <div role="status">
        {game.won && !game.continuing && (
          <p className="br-status">
            You made {WIN_TILE}. Keep going, or start fresh?{' '}
            <button type="button" className="button" onClick={() => setGame((g) => ({ ...g, continuing: true }))}>
              Keep going
            </button>
          </p>
        )}
        {game.over && (
          <p className="br-status">No moves left. That’s the end of this board. Restart whenever you like.</p>
        )}
      </div>
    </div>
  )
}

/* ==================== 4. MEMORY MATCHING ==================== */

type MemoryAction =
  | { type: 'flip'; index: number }
  | { type: 'hide' }
  | { type: 'restart'; deck: number[] }

function memoryReducer(state: ReturnType<typeof newMemoryState>, action: MemoryAction) {
  if (action.type === 'flip') return flipMemoryCard(state, action.index)
  if (action.type === 'hide') return hideMemoryMismatch(state)
  return newMemoryState(action.deck)
}

function MemoryGame() {
  const [pairs, setPairs] = useState(6)
  const [state, dispatch] = useReducer(memoryReducer, undefined, () =>
    newMemoryState(buildMemoryDeck(6, systemRng)),
  )

  // When two different cards are showing, hide them after a short pause.
  // The cleanup cancels the pause if the game restarts or the page closes first.
  const mismatch = hasMismatchShowing(state)
  useEffect(() => {
    if (!mismatch) return
    const id = window.setTimeout(() => dispatch({ type: 'hide' }), 900)
    return () => window.clearTimeout(id)
  }, [mismatch, state.flipped])

  function restart(nextPairs = pairs) {
    setPairs(nextPairs)
    dispatch({ type: 'restart', deck: buildMemoryDeck(nextPairs, systemRng) })
  }

  const complete = isMemoryComplete(state)

  return (
    <div className="br-game-box">
      <div className="br-game-head">
        <div>
          <h3>Memory Matching</h3>
          <p className="br-muted">
            Moves: {state.moves} · Pairs found: {state.matched.length / 2}/{pairs}
          </p>
        </div>
        <div className="br-row">
          <button type="button" className="br-toggle" aria-pressed={pairs === 6} onClick={() => restart(6)}>6 pairs</button>
          <button type="button" className="br-toggle" aria-pressed={pairs === 8} onClick={() => restart(8)}>8 pairs</button>
          <button type="button" className="button" onClick={() => restart(pairs)}>Restart</button>
        </div>
      </div>

      <div className="br-memory-grid">
        {state.deck.map((id, idx) => {
          const open = state.flipped.includes(idx) || state.matched.includes(idx)
          const sym = MEMORY_SYMBOLS[id]
          return (
            <button
              key={idx}
              type="button"
              className={`br-memory-card ${open ? 'is-open' : ''} ${state.matched.includes(idx) ? 'is-matched' : ''}`}
              aria-label={open ? `Card ${idx + 1}: ${sym.name}` : `Card ${idx + 1}, face down`}
              onClick={() => dispatch({ type: 'flip', index: idx })}
            >
              {open ? sym.emoji : ''}
            </button>
          )
        })}
      </div>
      <p className="br-status" role="status">
        {complete ? `All pairs found in ${state.moves} moves. Nicely done.` : ''}
      </p>
    </div>
  )
}

/* ==================== 5. TIC-TAC-TOE ==================== */

function TicTacToeGame() {
  const [board, setBoard] = useState<TttCell[]>(emptyTttBoard)
  const [vsBot, setVsBot] = useState(true)
  const [level, setLevel] = useState<TttLevel>('easy')

  const winner = tttWinner(board)
  const line = tttWinningLine(board)
  const draw = tttIsDraw(board)

  function reset(nextVsBot = vsBot) {
    setVsBot(nextVsBot)
    setBoard(emptyTttBoard())
  }

  function play(index: number) {
    // The turn comes from the board itself, so it can't get out of step.
    let next = tttPlace(board, index)
    if (next === board) return
    if (vsBot && !tttIsOver(next)) {
      const reply = tttBotMove(next, level, systemRng)
      if (reply !== null) next = tttPlace(next, reply)
    }
    setBoard(next)
  }

  const turn = tttNextMark(board)
  const statusText = winner
    ? vsBot
      ? winner === 'X' ? 'You won. Well played.' : 'The bot won this one.'
      : `${winner} wins.`
    : draw
      ? 'A draw. Nobody loses.'
      : vsBot ? 'Your turn (X).' : `Turn: ${turn}`

  return (
    <div className="br-game-box">
      <div className="br-game-head">
        <div>
          <h3>Tic-Tac-Toe</h3>
          <p className="br-muted">{vsBot ? 'You are X.' : 'Two players share this screen.'}</p>
        </div>
        <div className="br-row">
          <button type="button" className="br-toggle" aria-pressed={vsBot} onClick={() => reset(true)}>vs Bot</button>
          <button type="button" className="br-toggle" aria-pressed={!vsBot} onClick={() => reset(false)}>2 players</button>
          {vsBot && (
            <>
              <button type="button" className="br-toggle" aria-pressed={level === 'easy'} onClick={() => { setLevel('easy'); reset() }}>Easy bot</button>
              <button type="button" className="br-toggle" aria-pressed={level === 'smart'} onClick={() => { setLevel('smart'); reset() }}>Smart bot</button>
            </>
          )}
          <button type="button" className="button" onClick={() => reset()}>Restart</button>
        </div>
      </div>

      <div className="br-ttt-grid">
        {board.map((cell, i) => (
          <button
            key={i}
            type="button"
            className={`br-ttt-cell ${line?.includes(i) ? 'is-win' : ''}`}
            aria-label={`Square ${i + 1}: ${cell ?? 'empty'}`}
            disabled={tttIsOver(board) && cell === null}
            onClick={() => play(i)}
          >
            {cell ?? ''}
          </button>
        ))}
      </div>
      <p className="br-status" role="status">{statusText}</p>
    </div>
  )
}
