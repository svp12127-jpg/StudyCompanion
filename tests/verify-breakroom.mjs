// Verifies Break Room shell logic. Bundles the real TypeScript with esbuild
// (a Vite dependency), so no extra test dependencies are needed.
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outfile = path.join(mkdtempSync(path.join(tmpdir(), 'sc-br-')), 'bundle.mjs')

await build({
  stdin: {
    contents: `
      export * from './src/data/breakRoomCategories.ts'
      export { normalizePersistedState, createInitialStudyState } from './src/data/storage.ts'
    `,
    resolveDir: root,
    loader: 'ts',
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile,
  logLevel: 'error',
})
const m = await import(pathToFileURL(outfile).href)

let passed = 0
let failed = 0
async function test(name, fn) {
  try {
    await fn()
    passed++
    console.log(`PASS: ${name}`)
  } catch (err) {
    failed++
    console.log(`FAIL: ${name}\n      ${err.message}`)
  }
}

await test('Break Room has exactly the six required categories, in order, with unique ids', () => {
  assert.deepEqual(
    m.breakRoomCategories.map((c) => c.id),
    ['games', 'watch', 'music', 'creative', 'random', 'rest'],
  )
  const titles = m.breakRoomCategories.map((c) => c.title)
  assert.deepEqual(titles, ['Mini games', 'Watch something', 'Music and ambience', 'Creative corner', 'Random fun', 'Do nothing'])
  assert.equal(new Set(titles).size, 6)
})

await test('every category has plain copy and an honest status', () => {
  for (const c of m.breakRoomCategories) {
    assert.ok(c.blurb.length > 10 && c.blurb.length <= 100, `blurb length for ${c.id}`)
    assert.ok(c.intro.length > 10, `intro for ${c.id}`)
    assert.equal(typeof c.built, 'boolean')
    if (!c.built) assert.ok(c.arrives.length > 3, `${c.id} is unbuilt but has no arrival note`)
    assert.doesNotMatch(c.blurb + c.intro, /\b(streak|score to beat|hurry|deadline|get back to (?:work|studying))\b/i, `pressure wording in ${c.id}`)
  }
})

await test('no timer is the default, for new and older saved state', () => {
  assert.equal(m.createInitialStudyState().breakRoom.timerPreference, 'none')
  assert.equal(m.normalizePersistedState({ courses: [], breakRoom: { favoriteYoutubeIds: ['x'] } }).breakRoom.timerPreference, 'none')
  assert.equal(m.normalizePersistedState({ courses: [] }).breakRoom.timerPreference, 'none')
  // an explicit choice is never overwritten by the default
  assert.equal(m.normalizePersistedState({ courses: [], breakRoom: { timerPreference: 10 } }).breakRoom.timerPreference, 10)
})

await test('Break Room page code has no timers, auto-close, notifications, popups or autoplay', () => {
  const src = readFileSync(path.join(root, 'src/components/BreakRoom.tsx'), 'utf8')
  assert.doesNotMatch(src, /setTimeout|setInterval|requestAnimationFrame|Notification|alert\(|confirm\(|window\.open|autoplay|autoPlay/i)
})

await test('Break Room is wired into navigation and never gated by study progress', () => {
  const app = readFileSync(path.join(root, 'src/App.tsx'), 'utf8')
  const side = readFileSync(path.join(root, 'src/components/Sidebar.tsx'), 'utf8')
  assert.match(app, /view\.name === 'breakroom'/)
  assert.match(side, /onNavigate\('breakroom'\)/)
  const sideBlock = side.slice(side.indexOf('breakroom-trigger') - 200, side.indexOf('breakroom-trigger') + 300)
  assert.doesNotMatch(sideBlock, /disabled|completed|metrics|sectionPercent/, 'Break Room entry is conditional')
})

console.log(`\n${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
console.log('ALL BREAK ROOM SHELL CHECKS PASSED')
