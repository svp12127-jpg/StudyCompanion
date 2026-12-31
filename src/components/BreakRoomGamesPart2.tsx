import { useRef, useState, type KeyboardEvent } from 'react'
import {
  buildTriviaRound,
  cleanGuess,
  columnClues,
  dailyWord,
  generateMaze,
  GUESS_LENGTH,
  GUESS_TRIES,
  GUESS_WORDS,
  isNonogramSolved,
  MAZE_SIZES,
  mazeGoal,
  NONOGRAM_PUZZLES,
  nonogramMistakes,
  randomInt,
  rowClues,
  scoreGuess,
  stepInMaze,
  systemRng,
  type Direction,
  type NonogramCell,
} from '../data/miniGamesLogic'

/* Same rules as BreakRoomGames.tsx: in-memory only, no props, and keys are
   handled on the focused board rather than on the window. */

/* ==================== 6. FUN TRIVIA ==================== */

export function TriviaGame() {
  const [round, setRound] = useState(() => buildTriviaRound(systemRng))
  const [idx, setIdx] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)

  const item = round[idx]
  const atEnd = idx === round.length - 1

  function next() {
    if (atEnd) {
      setRound(buildTriviaRound(systemRng))
      setIdx(0)
    } else {
      setIdx(idx + 1)
    }
    setPicked(null)
  }

  return (
    <div className="br-game-box">
      <div className="br-game-head">
        <div>
          <h3>Fun Trivia</h3>
          <p className="br-muted">
            Just for fun, with no score. Question {idx + 1} of {round.length}.
          </p>
        </div>
        <button type="button" className="button" onClick={next}>
          {atEnd ? 'Start a new round' : picked === null ? 'Skip' : 'Next question'}
        </button>
      </div>

      <p className="br-trivia-q">{item.question}</p>
      <div className="br-trivia-opts">
        {item.options.map((opt, oIdx) => {
          const revealed = picked !== null
          const cls = [
            'br-chip',
            picked === oIdx ? 'is-selected' : '',
            revealed && oIdx === item.answerIndex ? 'is-correct' : '',
            revealed && picked === oIdx && oIdx !== item.answerIndex ? 'is-missed' : '',
          ].join(' ')
          return (
            <button
              key={opt}
              type="button"
              className={cls}
              // Once an answer is chosen it is locked in.
              disabled={revealed}
              onClick={() => setPicked(oIdx)}
            >
              {opt}
            </button>
          )
        })}
      </div>
      <p className="br-status" role="status">
        {picked === null
          ? ''
          : picked === item.answerIndex
            ? 'Correct!'
            : `Not this one. The answer is “${item.options[item.answerIndex]}”.`}
      </p>
    </div>
  )
}

/* ==================== 7. MAZE ==================== */

const MAZE_KEYS: Record<string, Direction> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
}

export function MazeGame() {
  const [size, setSize] = useState<number>(MAZE_SIZES.small)
  const [maze, setMaze] = useState(() => generateMaze(MAZE_SIZES.small, systemRng))
  const [pos, setPos] = useState<[number, number]>([1, 1])
  const boardRef = useRef<HTMLDivElement>(null)

  const goal = mazeGoal(size)
  const won = pos[0] === goal[0] && pos[1] === goal[1]

  function reset(nextSize = size) {
    setSize(nextSize)
    setMaze(generateMaze(nextSize, systemRng))
    setPos([1, 1])
    boardRef.current?.focus()
  }

  function step(dir: Direction) {
    if (won) return
    setPos((p) => stepInMaze(maze, p, dir))
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const dir = MAZE_KEYS[e.key]
    if (!dir) return
    e.preventDefault()
    step(dir)
  }

  return (
    <div className="br-game-box">
      <div className="br-game-head">
        <div>
          <h3>Maze</h3>
          <p className="br-muted">
            Guide the dot to the star. Click the maze (or Tab to it) and use the arrow keys, or use the buttons.
          </p>
        </div>
        <div className="br-row">
          <button type="button" className="br-toggle" aria-pressed={size === MAZE_SIZES.small} onClick={() => reset(MAZE_SIZES.small)}>Small</button>
          <button type="button" className="br-toggle" aria-pressed={size === MAZE_SIZES.medium} onClick={() => reset(MAZE_SIZES.medium)}>Medium</button>
          <button type="button" className="br-toggle" aria-pressed={size === MAZE_SIZES.large} onClick={() => reset(MAZE_SIZES.large)}>Large</button>
          <button type="button" className="button" onClick={() => reset(size)}>New maze</button>
        </div>
      </div>

      <div
        ref={boardRef}
        className="br-maze-grid"
        style={{ gridTemplateColumns: `repeat(${size}, 1fr)` }}
        tabIndex={0}
        role="group"
        aria-label="Maze. Use the arrow keys to move the dot to the star."
        onKeyDown={onKeyDown}
        onClick={() => boardRef.current?.focus()}
      >
        {maze.map((row, r) =>
          row.map((cell, c) => {
            const isPlayer = pos[0] === r && pos[1] === c
            const isGoal = goal[0] === r && goal[1] === c
            return (
              <div
                key={`${r}-${c}`}
                className={`br-maze-cell ${cell === 1 ? 'is-wall' : ''} ${isPlayer ? 'is-player' : ''}`}
                aria-hidden="true"
              >
                {isPlayer ? '●' : isGoal ? '★' : ''}
              </div>
            )
          }),
        )}
      </div>

      <div className="br-dpad" aria-label="Move buttons">
        <button type="button" className="button" aria-label="Move left" onClick={() => step('left')}>←</button>
        <button type="button" className="button" aria-label="Move up" onClick={() => step('up')}>↑</button>
        <button type="button" className="button" aria-label="Move down" onClick={() => step('down')}>↓</button>
        <button type="button" className="button" aria-label="Move right" onClick={() => step('right')}>→</button>
      </div>
      <p className="br-status" role="status">
        {won ? 'You reached the star. Make a new maze whenever you like.' : ''}
      </p>
    </div>
  )
}

/* ==================== 8. NONOGRAMS ==================== */

const blankGrid = (n: number): NonogramCell[][] =>
  Array.from({ length: n }, () => Array<NonogramCell>(n).fill(0))

export function NonogramGame() {
  const [puzIdx, setPuzIdx] = useState(0)
  const [grid, setGrid] = useState<NonogramCell[][]>(() => blankGrid(5))
  const [crossMode, setCrossMode] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  const puzzle = NONOGRAM_PUZZLES[puzIdx]
  const rows = rowClues(puzzle.solution)
  const cols = columnClues(puzzle.solution)
  const n = puzzle.solution.length
  const solved = isNonogramSolved(puzzle, grid)

  function load(index: number) {
    setPuzIdx(index)
    setGrid(blankGrid(NONOGRAM_PUZZLES[index].solution.length))
    setNote(null)
  }

  function toggle(r: number, c: number) {
    if (solved) return
    const target: NonogramCell = crossMode ? 2 : 1
    setGrid((prev) =>
      prev.map((row, ri) =>
        ri === r ? row.map((v, ci) => (ci === c ? (v === target ? 0 : target) : v)) : row,
      ),
    )
    setNote(null)
  }

  function check() {
    const wrong = nonogramMistakes(puzzle, grid)
    setNote(
      wrong === 0
        ? 'Every filled square belongs in the picture so far.'
        : `${wrong} filled square${wrong === 1 ? '' : 's'} ${wrong === 1 ? 'isn’t' : 'aren’t'} part of the picture.`,
    )
  }

  return (
    <div className="br-game-box">
      <div className="br-game-head">
        <div>
          <h3>Nonogram: {puzzle.name}</h3>
          <p className="br-muted">
            Numbers show runs of filled squares in each row and column. Use ✕ to mark squares you know are empty.
          </p>
        </div>
        <div className="br-row">
          <button type="button" className="br-toggle" aria-pressed={!crossMode} onClick={() => setCrossMode(false)}>Fill</button>
          <button type="button" className="br-toggle" aria-pressed={crossMode} onClick={() => setCrossMode(true)}>✕ Mark empty</button>
          <button type="button" className="button" onClick={check}>Check</button>
          <button type="button" className="button" onClick={() => load(puzIdx)}>Reset</button>
          <button type="button" className="button" onClick={() => load((puzIdx + 1) % NONOGRAM_PUZZLES.length)}>Next picture</button>
        </div>
      </div>

      <div className="br-nono" style={{ gridTemplateColumns: `auto repeat(${n}, 1fr)` }}>
        <div />
        {cols.map((cl, i) => (
          <div key={i} className="br-nono-clue br-nono-col-clue" aria-label={`Column ${i + 1} clue: ${cl.join(' ')}`}>
            {cl.map((v, k) => <span key={k}>{v}</span>)}
          </div>
        ))}
        {grid.map((row, r) => [
          <div key={`rc-${r}`} className="br-nono-clue br-nono-row-clue" aria-label={`Row ${r + 1} clue: ${rows[r].join(' ')}`}>
            {rows[r].join(' ')}
          </div>,
          ...row.map((val, c) => (
            <button
              key={`${r}-${c}`}
              type="button"
              className={`br-nono-cell ${val === 1 ? 'is-filled' : ''} ${val === 2 ? 'is-crossed' : ''}`}
              aria-label={`Row ${r + 1}, column ${c + 1}: ${val === 1 ? 'filled' : val === 2 ? 'marked empty' : 'empty'}`}
              onClick={() => toggle(r, c)}
            >
              {val === 2 ? '✕' : ''}
            </button>
          )),
        ])}
      </div>
      <p className="br-status" role="status">
        {solved ? `Solved: it’s a ${puzzle.name.toLowerCase()}. Nicely done.` : note}
      </p>
    </div>
  )
}

/* ==================== 9. DAILY WORD GUESS ==================== */

export function DailyGuessGame() {
  // `today` is read once when the game opens.
  const [today] = useState(() => dailyWord(new Date()))
  const [mode, setMode] = useState<'daily' | 'random'>('daily')
  const [target, setTarget] = useState(today)
  const [guesses, setGuesses] = useState<string[]>([])
  const [input, setInput] = useState('')

  const won = guesses.includes(target)
  const lost = !won && guesses.length >= GUESS_TRIES

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const clean = cleanGuess(input)
    if (clean.length !== GUESS_LENGTH || won || lost) return
    setGuesses((p) => [...p, clean])
    setInput('')
  }

  function play(nextMode: 'daily' | 'random') {
    setMode(nextMode)
    setTarget(nextMode === 'daily' ? today : GUESS_WORDS[randomInt(GUESS_WORDS.length, systemRng)])
    setGuesses([])
    setInput('')
  }

  const label = { exact: 'right spot', near: 'in the word, wrong spot', miss: 'not in the word' }

  return (
    <div className="br-game-box">
      <div className="br-game-head">
        <div>
          <h3>{mode === 'daily' ? 'Daily Word Guess' : 'Random Word Guess'}</h3>
          <p className="br-muted">
            Guess the five-letter word in six tries. Green is the right spot, amber is in the word.
            Any five letters are accepted; there is no dictionary check.
          </p>
        </div>
        <div className="br-row">
          <button type="button" className="br-toggle" aria-pressed={mode === 'daily'} onClick={() => play('daily')}>Today’s word</button>
          <button type="button" className="br-toggle" aria-pressed={mode === 'random'} onClick={() => play('random')}>Random word</button>
        </div>
      </div>

      <div className="br-wordle-rows">
        {Array.from({ length: GUESS_TRIES }).map((_, rIdx) => {
          const word = guesses[rIdx] ?? ''
          const result = word ? scoreGuess(word, target) : []
          return (
            <div key={rIdx} className="br-wordle-row">
              {Array.from({ length: GUESS_LENGTH }).map((__, cIdx) => {
                const ch = word[cIdx] ?? ''
                const res = result[cIdx]
                return (
                  <div
                    key={cIdx}
                    className={`br-wordle-cell ${res ? `is-${res}` : ''}`}
                    aria-label={ch ? `${ch}: ${label[res]}` : 'empty'}
                  >
                    {ch}
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>

      {!won && !lost && (
        <form className="br-row" onSubmit={submit}>
          <input
            type="text"
            className="br-input"
            maxLength={GUESS_LENGTH}
            autoComplete="off"
            spellCheck={false}
            aria-label="Your five-letter guess"
            placeholder="5 letters"
            value={input}
            onChange={(e) => setInput(cleanGuess(e.target.value))}
          />
          <button type="submit" className="button" disabled={input.length !== GUESS_LENGTH}>Guess</button>
        </form>
      )}
      <p className="br-status" role="status">
        {won ? `You got it in ${guesses.length}. The word was ${target}.` : lost ? `The word was ${target}. Try another whenever you like.` : ''}
      </p>
    </div>
  )
}
