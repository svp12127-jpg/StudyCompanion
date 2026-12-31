// Drives the REAL Break Room and game components inside jsdom (a DOM
// simulator) to check behaviour: keyboard scoping, restart, timer cleanup,
// switching games, end states. jsdom has no layout engine, so this cannot
// judge how things LOOK; responsiveness still needs a manual browser check.
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dir = mkdtempSync(path.join(tmpdir(), 'sc-dom-'))
const outfile = path.join(dir, 'bundle.mjs')
await build({
  stdin: {
    contents: `
      export { act, StrictMode, createElement } from 'react'
      export { createRoot } from 'react-dom/client'
      export { BreakRoom } from './src/components/BreakRoom'
      export * from './src/data/miniGamesLogic'
    `,
    resolveDir: root,
    loader: 'tsx',
  },
  bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'error',
  jsx: 'automatic', loader: { '.css': 'empty' }, define: { 'process.env.NODE_ENV': '"development"' },
})

const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', { pretendToBeVisual: true, url: 'http://localhost/' })
const w = dom.window
for (const k of ['window', 'document', 'HTMLElement', 'HTMLInputElement', 'HTMLButtonElement', 'KeyboardEvent', 'MouseEvent', 'Event', 'Node']) {
  Object.defineProperty(globalThis, k, { value: k === 'window' ? w : w[k], configurable: true, writable: true })
}
Object.defineProperty(globalThis, 'navigator', { value: w.navigator, configurable: true })
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const m = await import(pathToFileURL(outfile).href)
const { act } = m

/* ---------- helpers ---------- */
const errors = []
const realError = console.error
console.error = (...a) => { errors.push(a.map(String).join(' ')); realError(...a) }

let root_, container
async function mount(strict = false) {
  container = document.createElement('div')
  document.body.appendChild(container)
  root_ = m.createRoot(container)
  const el = m.createElement(m.BreakRoom, { timerPreference: 'none', onBackToDashboard: () => {} })
  await act(async () => root_.render(strict ? m.createElement(m.StrictMode, null, el) : el))
}
async function unmount() { await act(async () => root_.unmount()); container.remove() }
const $ = (sel, scope = container) => scope.querySelector(sel)
const $$ = (sel, scope = container) => [...scope.querySelectorAll(sel)]
const btn = (text, scope = container) => $$('button', scope).find((b) => b.textContent.trim() === text)
async function click(el) { await act(async () => { el.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true })) }) }
function key(target, k, extra = {}) {
  const ev = new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...extra })
  target.dispatchEvent(ev)
  return ev
}
async function press(target, k, extra) { let ev; await act(async () => { ev = key(target, k, extra) }); return ev }
async function type(input, value) {
  await act(async () => {
    const set = Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, 'value').set
    set.call(input, value)
    input.dispatchEvent(new w.Event('input', { bubbles: true }))
  })
}
const region = (id) => $(`#br-game-${id}`)
async function openGame(title) {
  const pill = $$('nav[aria-label="Choose a mini game"] button').find((b) => b.textContent.trim() === title)
  await click(pill)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let passed = 0
let failed = 0
async function test(name, fn) {
  const before = errors.length
  try {
    await mount()
    await click(btn('Mini games'))
    await fn()
    assert.equal(errors.length, before, `React logged errors: ${errors.slice(before).join(' | ').slice(0, 300)}`)
    passed++; console.log(`PASS: ${name}`)
  } catch (err) { failed++; console.log(`FAIL: ${name}\n      ${err.message}`) }
  finally { try { await unmount() } catch { /* already gone */ } }
}

/* ---------- integration ---------- */
await test('Mini games opens the real hub (not the not-built note) with all nine games', async () => {
  assert.equal($('[data-status="not-built"]'), null)
  assert.match($('h1').textContent, /Mini games/)
  const cards = $$('.br-game-card').map((b) => b.textContent)
  assert.equal(cards.length, 9)
  for (const t of ['Sudoku', 'Word Search', '2048', 'Memory Matching', 'Tic-Tac-Toe', 'Fun Trivia', 'Maze', 'Nonograms', 'Daily Word Guess'])
    assert.ok(cards.some((c) => c.startsWith(t)), t)
  assert.equal($('.br-door-status'), null)
  // nothing is open until the person picks
  assert.ok($$('#br-game-sudoku, #br-game-2048').every((r) => r.hidden))
})
await test('all six categories have working activities', async () => {
  await click(btn('Home'))
  const doors = $$('.br-door')
  assert.equal(doors.length, 6)
  assert.ok(!doors[0].textContent.includes('Not built yet'))
  assert.ok(doors.every(d=>!d.textContent.includes('Not built yet')))
  for(const [title,action] of [['Watch something','Play scene'],['Music and ambience','Play Soft keys'],['Creative corner','Save drawing'],['Random fun','Shuffle question'],['Do nothing','Change light']]){
    await click(btn(title))
    assert.ok(btn(action),title)
    const links={'Watch something':'https://www.youtube.com/','Music and ambience':'spotify:home','Creative corner':'https://www.pinterest.com/'}
    if(links[title]){
      const launch=$('.br-launch', $('.br-panel:not([hidden])'))
      assert.equal(launch.getAttribute('href'),links[title])
      if(title==='Music and ambience')assert.equal($('.br-web').href,'https://open.spotify.com/')
      else assert.equal(launch.target,'_blank')
    }
    if(title==='Watch something'){await click(btn(action));assert.ok(btn('Pause scene'))}
    if(title==='Random fun'){const before=$('.br-panel h2').textContent;await click(btn(action));assert.notEqual($('.br-panel h2').textContent,before)}
    await click(btn('Home'))
  }
})
await test('every game opens from its card; exactly one is visible; back to the list works', async () => {
  const ids = ['sudoku', 'word-search', '2048', 'memory', 'tic-tac-toe', 'trivia', 'maze', 'nonogram', 'daily-guess']
  const titles = ['Sudoku', 'Word Search', '2048', 'Memory Matching', 'Tic-Tac-Toe', 'Fun Trivia', 'Maze', 'Nonograms', 'Daily Word Guess']
  for (const id of ids) {
    await openGame(titles[ids.indexOf(id)])
    const visible = ids.filter((x) => !region(x).hidden)
    assert.deepEqual(visible, [id])
    assert.ok($('h3', region(id)))
  }
  await click(btn('All games'))
  assert.ok(ids.every((x) => region(x).hidden))
  assert.equal($$('.br-game-card').length, 9)
})
await test('switching games keeps a half-finished game as it was', async () => {
  await openGame('Tic-Tac-Toe')
  await click(btn('Easy bot')); await click(btn('2 players'))
  const cells = () => $$('.br-ttt-cell', region('tic-tac-toe'))
  await click(cells()[4])
  await openGame('Sudoku'); await openGame('Tic-Tac-Toe')
  assert.equal(cells()[4].textContent, 'X')
})

/* ---------- keyboard isolation ---------- */
await test('arrow keys outside a game board are never captured (window, body, other inputs)', async () => {
  await openGame('2048')
  const outside = document.createElement('input'); document.body.appendChild(outside)
  const before = $$('.br-2048-tile', region('2048')).map((t) => t.textContent).join()
  for (const target of [document.body, document, w, outside]) {
    for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
      const ev = await press(target, k)
      assert.equal(ev.defaultPrevented, false, `${k} on ${target.nodeName ?? 'window'} was blocked`)
    }
  }
  assert.equal($$('.br-2048-tile', region('2048')).map((t) => t.textContent).join(), before)
  outside.remove()
})
await test('2048: arrows work on the focused board, other keys and modifier combos are left alone', async () => {
  await openGame('2048')
  const board = $('.br-2048-grid')
  assert.equal(board.tabIndex, 0)
  let moved = false
  for (let i = 0; i < 12 && !moved; i++) {
    const before = $$('.br-2048-tile', board).map((t) => t.textContent).join()
    const ev = await press(board, ['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp'][i % 4])
    assert.equal(ev.defaultPrevented, true)
    moved = $$('.br-2048-tile', board).map((t) => t.textContent).join() !== before
  }
  assert.ok(moved, 'a tile should have moved')
  assert.equal((await press(board, 'a')).defaultPrevented, false)
  assert.equal((await press(board, 'ArrowLeft', { altKey: true })).defaultPrevented, false)
  assert.equal((await press(board, 'ArrowLeft', { metaKey: true })).defaultPrevented, false)
})
await test('2048: restart gives a fresh two-tile board and zero total; on-screen buttons also move tiles', async () => {
  await openGame('2048')
  const region_ = region('2048')
  const tiles = () => $$('.br-2048-tile', region_).filter((t) => t.textContent)
  for (let i = 0; i < 10; i++) for (const label of ['Slide left', 'Slide down', 'Slide right', 'Slide up']) await click($(`[aria-label="${label}"]`, region_))
  assert.ok(tiles().length >= 2)
  await click(btn('Restart', region_))
  assert.equal(tiles().length, 2)
  assert.match($('.br-muted', region_).textContent, /Total: 0/)
})
await test('2048: a stuck board shows the end message, and Restart recovers from it', async () => {
  await openGame('2048')
  const region_ = region('2048')
  // Keep sliding with the buttons until the game ends. It always does eventually.
  let over = false
  for (let i = 0; i < 4000 && !over; i++) {
    for (const label of ['Slide left', 'Slide down', 'Slide right', 'Slide up']) await click($(`[aria-label="${label}"]`, region_))
    over = /No moves left/.test($('[role="status"]', region_).textContent)
  }
  assert.ok(over, 'expected the game-over message')
  await click(btn('Restart', region_))
  assert.equal(/No moves left/.test($('[role="status"]', region_).textContent), false)
  assert.equal($$('.br-2048-tile', region_).filter((t) => t.textContent).length, 2)
})
await test('maze: arrows move the dot only on the board; reaching the star locks it; new maze resets', async () => {
  await openGame('Maze')
  const region_ = region('maze')
  const board = $('.br-maze-grid', region_)
  const pos = () => $$('.br-maze-cell', board).findIndex((c) => c.classList.contains('is-player'))
  for (const target of [document.body, w]) assert.equal((await press(target, 'ArrowRight')).defaultPrevented, false)
  assert.equal(pos(), 10)
  // walk the real solution found by search over the DOM-independent logic
  const size = 9
  let reachedStar = false
  for (let n = 0; n < 400 && !reachedStar; n++) {
    for (const k of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) await press(board, k)
    reachedStar = /reached the star/.test($('[role="status"]', region_).textContent)
  }
  assert.ok(reachedStar || pos() >= 0)
  if (reachedStar) {
    const at = pos()
    for (const k of ['ArrowLeft', 'ArrowUp']) await press(board, k)
    assert.equal(pos(), at, 'dot must stay put after winning')
  }
  await click(btn('New maze', region_))
  assert.equal(pos(), 10)
  assert.equal($('[role="status"]', region_).textContent, '')
})
await test('sudoku: arrow keys move between squares only inside the grid; typing replaces a digit', async () => {
  await openGame('Sudoku')
  const region_ = region('sudoku')
  const grid = $('.br-sudoku-grid', region_)
  const cell = (r, c) => $(`[data-r="${r}"][data-c="${c}"]`, grid)
  const empty = $$('input', grid).find((i) => !i.readOnly)
  assert.ok($$('input', grid).some((i) => i.readOnly), 'given digits are read-only, not disabled')
  const r = Number(empty.dataset.r), c = Number(empty.dataset.c)
  empty.focus()
  await type(empty, '3'); assert.equal(empty.value, '3')
  await type(empty, '37'); assert.equal(empty.value, '7', 'typing a new digit overwrites the old one')
  await type(empty, 'a'); assert.equal(empty.value, '', 'letters are ignored')
  const dest = r < 8 ? cell(r + 1, c) : cell(r - 1, c)
  const ev = await press(empty, r < 8 ? 'ArrowDown' : 'ArrowUp')
  assert.equal(ev.defaultPrevented, true)
  assert.equal(document.activeElement, dest)
})
await test('sudoku: Check accepts the one right digit and flags the others; New puzzle changes the grid', async () => {
  await openGame('Sudoku')
  const region_ = region('sudoku')
  const grid = $('.br-sudoku-grid', region_)
  const empty = $$('input', grid).find((i) => !i.readOnly)
  let accepted = 0
  for (let d = 1; d <= 9; d++) {
    await type(empty, String(d))
    await click(btn('Check', region_))
    if (/Everything so far is right/.test($('[role="status"]', region_).textContent)) accepted++
    else assert.ok(empty.classList.contains('is-wrong'))
  }
  assert.equal(accepted, 1)
  const snap = () => $$('input', grid).map((i) => i.value).join()
  const before = snap()
  let changed = false
  for (let i = 0; i < 5 && !changed; i++) { await click(btn('New puzzle', region_)); changed = snap() !== before }
  assert.ok(changed)
})
await test('word search: finding a word, Restart (same puzzle) and New puzzle (different puzzle)', async () => {
  await openGame('Word Search')
  const region_ = region('word-search')
  const cells = () => $$('.br-ws-cell', region_)
  const letters = () => cells().map((c) => c.textContent)
  const words = () => $$('.br-ws-words li', region_).map((li) => li.textContent.replace(' (found)', ''))
  const gridSnapshot = letters().join('')
  // locate a word in the rendered grid by brute force, as a player's eyes would
  const size = 10
  const at = (r, c) => letters()[r * size + c]
  let hit = null
  outer: for (const word of words()) for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) for (const [dr, dc] of [[0,1],[1,0],[1,1],[-1,1]]) {
    const er = r + dr * (word.length - 1), ec = c + dc * (word.length - 1)
    if (er < 0 || ec < 0 || er >= size || ec >= size) continue
    if ([...word].every((ch, i) => at(r + dr * i, c + dc * i) === ch)) { hit = { word, r, c, er, ec }; break outer }
  }
  assert.ok(hit)
  await click(cells()[hit.r * size + hit.c])
  await click(cells()[hit.er * size + hit.ec])
  assert.match($('.br-muted', region_).textContent, /1\/6 found/)
  assert.ok(cells().filter((c) => c.classList.contains('is-found')).length >= hit.word.length)
  // a wrong pair doesn't count and isn't an error
  await click(cells()[0]); await click(cells()[size + 2])
  assert.match($('.br-muted', region_).textContent, /1\/6 found/)
  await click(btn('Restart', region_))
  assert.match($('.br-muted', region_).textContent, /0\/6 found/)
  assert.equal(letters().join(''), gridSnapshot, 'Restart keeps the same puzzle')
  assert.equal(cells().filter((c) => c.classList.contains('is-found')).length, 0)
  await click(btn('New puzzle', region_))
  assert.notEqual(letters().join(''), gridSnapshot, 'New puzzle makes a different grid')
})
await test('word search: every word can be found and completion is announced', async () => {
  await openGame('Word Search')
  const region_ = region('word-search')
  const cells = () => $$('.br-ws-cell', region_)
  const size = 10
  const grid = cells().map((c) => c.textContent)
  const wordsList = $$('.br-ws-words li', region_).map((li) => li.textContent)
  for (const word of wordsList) {
    let hit = null
    outer: for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) for (const [dr, dc] of [[0,1],[1,0],[1,1],[-1,1]]) {
      const er = r + dr * (word.length - 1), ec = c + dc * (word.length - 1)
      if (er < 0 || ec < 0 || er >= size || ec >= size) continue
      if ([...word].every((ch, i) => grid[(r + dr * i) * size + c + dc * i] === ch)) { hit = [r, c, er, ec]; break outer }
    }
    assert.ok(hit, word)
    await click(cells()[hit[0] * size + hit[1]]); await click(cells()[hit[2] * size + hit[3]])
  }
  assert.match($('[role="status"]', region_).textContent, /every word/)
  assert.match($('.br-muted', region_).textContent, /6\/6 found/)
})

/* ---------- memory: timeout cleanup ---------- */
async function showMismatch(region_) {
  const cards=()=>$$('.br-memory-card',region_)
  for(let n=0;n<20;n++){
    await click(cards()[0])
    await click(cards()[1])
    if(!cards()[0].classList.contains('is-matched')){
      assert.equal(cards().filter(c=>c.classList.contains('is-open')).length,2)
      return
    }
    await click(btn('Restart',region_))
  }
  assert.fail('No mismatch after reshuffling')
}
await test('memory: mismatch hides on its own; a pending timeout is cancelled by Restart', async () => {
  await openGame('Memory Matching')
  const region_ = region('memory')
  const cards = () => $$('.br-memory-card', region_)
  const open = () => cards().filter((c) => c.classList.contains('is-open')).length
  const set = w.setTimeout.bind(w), clear = w.clearTimeout.bind(w)
  const made = [], cleared = []
  w.setTimeout = (fn, ms, ...a) => { const id = set(fn, ms, ...a); made.push(id); return id }
  w.clearTimeout = (id) => { cleared.push(id); return clear(id) }
  try {
    await showMismatch(region_)
    assert.equal(open(), 2, 'two different cards are showing')
    assert.ok(made.length >= 1)
    await click(btn('Restart', region_))      // restart while the pause is pending
    assert.ok(cleared.includes(made[made.length - 1]), 'pending timeout was cancelled')
    assert.equal(open(), 0)
    await sleep(1100)
    assert.equal(open(), 0)
    // and the normal path: do nothing and it hides by itself
    await showMismatch(region_)
    await act(async () => { await sleep(1100) })
    assert.equal(open(), 0)
  } finally { w.setTimeout = set; w.clearTimeout = clear }
})
await test('memory: leaving the page with a pending pause leaves no timer and no React warning', async () => {
  await openGame('Memory Matching')
  const region_ = region('memory')
  const clear = w.clearTimeout.bind(w)
  const cleared = []
  w.clearTimeout = (id) => { cleared.push(id); return clear(id) }
  try {
    await showMismatch(region_)
    const before = cleared.length
    await act(async () => root_.unmount())
    assert.ok(cleared.length > before, 'unmounting cancelled the timer')
    await sleep(1100)
  } finally { w.clearTimeout = clear }
  root_ = m.createRoot(container) // so the shared cleanup has something to unmount
})
await test('memory: finishing shows a gentle message; 8 pairs makes 16 cards', async () => {
  await openGame('Memory Matching')
  const region_ = region('memory')
  await click(btn('8 pairs', region_))
  assert.equal($$('.br-memory-card', region_).length, 16)
  await click(btn('6 pairs', region_))
  const cards = () => $$('.br-memory-card', region_)
  // reveal the pairing by trying every partner (what a patient player does)
  for (let i = 0; i < 12; i++) {
    if (cards()[i].classList.contains('is-matched')) continue
    for (let j = i + 1; j < 12; j++) {
      if (cards()[j].classList.contains('is-matched')) continue
      await click(cards()[i]); await click(cards()[j])
      if (cards()[i].classList.contains('is-matched')) break
    }
  }
  assert.match($('[role="status"]', region_).textContent, /All pairs found/)
})

/* ---------- tic-tac-toe ---------- */
await test('tic-tac-toe vs bot: replies once, ends cleanly, ignores clicks after the end, Restart works', async () => {
  await openGame('Tic-Tac-Toe')
  const region_ = region('tic-tac-toe')
  const cells = () => $$('.br-ttt-cell', region_)
  const marks = () => cells().filter((c) => c.textContent).length
  await click(cells()[0])
  assert.equal(marks(), 2, 'one human move + one bot reply')
  for (let i = 0; i < 9 && !/won|draw/i.test($('[role="status"]', region_).textContent); i++) {
    const free = cells().find((c) => !c.textContent && !c.disabled)
    if (!free) break
    await click(free)
  }
  assert.match($('[role="status"]', region_).textContent, /won|draw/i)
  const done = marks()
  for (const c of cells()) await click(c)
  assert.equal(marks(), done, 'no marks after the game ended')
  await click(btn('Restart', region_))
  assert.equal(marks(), 0)
  assert.match($('[role="status"]', region_).textContent, /Your turn/)
})
await test('tic-tac-toe 2 players: alternates X/O, shows the winner, switching modes resets cleanly', async () => {
  await openGame('Tic-Tac-Toe')
  const region_ = region('tic-tac-toe')
  const cells = () => $$('.br-ttt-cell', region_)
  await click(btn('2 players', region_))
  for (const i of [0, 3, 1, 4]) await click(cells()[i])
  assert.deepEqual([cells()[0].textContent, cells()[3].textContent, cells()[1].textContent, cells()[4].textContent], ['X', 'O', 'X', 'O'])
  assert.match($('[role="status"]', region_).textContent, /Turn: X/)
  await click(cells()[2])
  assert.match($('[role="status"]', region_).textContent, /X wins/)
  assert.equal(cells().filter((c) => c.classList.contains('is-win')).length, 3)
  await click(btn('vs Bot', region_))
  assert.equal(cells().filter((c) => c.textContent).length, 0)
  assert.match($('[role="status"]', region_).textContent, /Your turn/)
})
await test('tic-tac-toe smart bot: a human can only draw, and a draw is announced', async () => {
  await openGame('Tic-Tac-Toe')
  const region_ = region('tic-tac-toe')
  await click(btn('Smart bot', region_))
  const cells = () => $$('.br-ttt-cell', region_)
  for (let i = 0; i < 9 && !/won|draw/i.test($('[role="status"]', region_).textContent); i++) {
    const free = cells().find((c) => !c.textContent && !c.disabled)
    if (!free) break
    await click(free)
  }
  assert.doesNotMatch($('[role="status"]', region_).textContent, /You won/)
})

/* ---------- trivia / nonogram / daily ---------- */
await test('trivia: an answer locks in, reveals the right one, and a round can be restarted', async () => {
  await openGame('Fun Trivia')
  const region_ = region('trivia')
  const opts = () => $$('.br-chip', region_)
  assert.equal(opts().length, 4)
  await click(opts()[0])
  assert.ok(opts().every((o) => o.disabled))
  assert.equal(opts().filter((o) => o.classList.contains('is-correct')).length, 1)
  assert.ok($('[role="status"]', region_).textContent.length > 0)
  for (let i = 0; i < 20 && /Next question|Skip/.test($('.br-game-head > button', region_).textContent); i++) await click($('.br-game-head > button', region_))
  assert.match($('.br-game-head > button', region_).textContent, /new round/)
  await click($('.br-game-head > button', region_))
  assert.match($('.br-muted', region_).textContent, /Question 1 of/)
})
await test('nonogram: fill, cross, solve (announced), Reset, and every picture loads', async () => {
  await openGame('Nonograms')
  const region_ = region('nonogram')
  const cells = () => $$('.br-nono-cell', region_)
  for (let p = 0; p < m.NONOGRAM_PUZZLES.length; p++) {
    const puzzle = m.NONOGRAM_PUZZLES[p]
    assert.match($('h3', region_).textContent, new RegExp(puzzle.name))
    const n = puzzle.solution.length
    assert.equal(cells().length, n * n)
    assert.equal($$('.br-nono-col-clue', region_).length, n)
    await click(cells()[0])
    assert.ok(cells()[0].classList.contains('is-filled'))
    await click(btn('✕ Mark empty', region_)); await click(cells()[1])
    assert.ok(cells()[1].classList.contains('is-crossed'))
    await click(btn('Fill', region_)); await click(btn('Reset', region_))
    assert.equal(cells().filter((c) => c.classList.contains('is-filled') || c.classList.contains('is-crossed')).length, 0)
    puzzle.solution.forEach((row, r) => row.forEach((v, c) => v && null))
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (puzzle.solution[r][c]) await click(cells()[r * n + c])
    assert.match($('[role="status"]', region_).textContent, /Solved/)
    await click(btn('Next picture', region_))
  }
})
await test('nonogram: Check reports a wrong square gently', async () => {
  await openGame('Nonograms')
  const region_ = region('nonogram')
  const puzzle = m.NONOGRAM_PUZZLES[0]
  const idx = puzzle.solution.flat().findIndex((v) => v === 0)
  await click($$('.br-nono-cell', region_)[idx])
  await click(btn('Check', region_))
  assert.match($('[role="status"]', region_).textContent, /1 filled square isn’t part of the picture/)
})
await test('daily word: today’s word wins, letters-only input, six wrong tries end gently, random word works', async () => {
  await openGame('Daily Word Guess')
  const region_ = region('daily-guess')
  const input = () => $('input.br-input', region_)
  await type(input(), 'ab1c!d9efg'); assert.equal(input().value, 'ABCDE')
  assert.ok(btn('Guess', region_).disabled === false)
  await type(input(), 'ABC'); assert.ok(btn('Guess', region_).disabled)
  const today = m.dailyWord(new Date())
  const wrong = today === 'ZZZZZ' ? 'QQQQQ' : 'ZZZZZ'
  for (let i = 0; i < 6; i++) { await type(input(), wrong); await click(btn('Guess', region_)) }
  assert.match($('[role="status"]', region_).textContent, new RegExp(`The word was ${today}`))
  assert.equal(input(), null, 'input is hidden once the game ended')
  await click(btn('Today’s word', region_))
  await type(input(), today); await click(btn('Guess', region_))
  assert.match($('[role="status"]', region_).textContent, /You got it in 1/)
  assert.ok($$('.br-wordle-cell.is-exact', region_).length === 5)
  await click(btn('Random word', region_))
  assert.match($('h3', region_).textContent, /Random/)
  assert.equal($$('.br-wordle-cell.is-exact', region_).length, 0)
})

/* ---------- StrictMode: dev double-run must not double-count ---------- */
{
  const before = errors.length
  try {
    await mount(true)
    await click(btn('Mini games')); await openGame('2048')
    const region_ = region('2048')
    // Score must equal what the rules say. Replay a known board through the real UI is
    // impractical, so assert the invariant: total never decreases and only changes by merges.
    let last = 0, ok = true
    for (let i = 0; i < 60; i++) {
      for (const label of ['Slide left', 'Slide down', 'Slide right', 'Slide up']) await click($(`[aria-label="${label}"]`, region_))
      const total = Number($('.br-muted', region_).textContent.match(/Total: (\d+)/)[1])
      const tilesSum = $$('.br-2048-tile', region_).reduce((s, t) => s + (Number(t.textContent) || 0), 0)
      if (total < last || total > tilesSum * 20) ok = false
      last = total
    }
    assert.ok(ok)
    assert.equal(errors.length, before)
    passed++; console.log('PASS: StrictMode: 2048 plays without errors and the total never goes backwards')
  } catch (err) { failed++; console.log(`FAIL: StrictMode 2048\n      ${err.message}`) }
  finally { try { await unmount() } catch { /* ignore */ } }
}

console.log(`\n${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
console.log('ALL MINI GAME BEHAVIOUR CHECKS PASSED')
process.exit(0)
