// Verifies Support Space logic. Bundles the real TypeScript modules with esbuild
// (already installed as a Vite dependency) so no extra test dependencies are needed.
//
// IMPORTANT: the "AI path" tests talk to a LOCAL MOCK server that imitates the
// proxy API. They prove the request/response/fallback wiring works. They do not
// prove anything about the quality of a real AI model's replies.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import http from 'node:http'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = mkdtempSync(path.join(tmpdir(), 'sc-support-'))
const outfile = path.join(outDir, 'bundle.mjs')

await build({
  stdin: {
    contents: `
      export * from './src/ai/supportCompanion.ts'
      export * from './src/data/supportData.ts'
      export * from './src/data/externalLinks.ts'
      export * from './src/data/gentleNextStep.ts'
      export { normalizePersistedState, validateBackupPayload, createInitialStudyState } from './src/data/storage.ts'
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

const offlineConfig = {
  provider: 'local-fallback',
  endpoint: '',
  model: 'm',
  sendOnlyCurrentSection: true,
}

function userMsg(text) {
  return { id: `u-${text}`, role: 'user', content: text, timestamp: 0, sourceMode: 'ai' }
}

// ---------- Safety ----------
await test('crisis language is detected, everyday phrases are not', () => {
  const yes = [
    'I want to kill myself',
    "I don't want to be here anymore",
    "I've been thinking about suicide",
    'I keep cutting myself',
    'I just want to end it all',
    'everyone would be better off dead without me',
  ]
  const no = [
    'I need to cut myself some slack',
    'this exam will kill me',
    "I can't stop thinking",
    'my heart is racing',
    'I feel behind everyone',
  ]
  for (const t of yes) assert.equal(m.detectCrisisRisk(t), true, `should detect: ${t}`)
  for (const t of no) assert.equal(m.detectCrisisRisk(t), false, `should not detect: ${t}`)
})

await test('safety reply never calls the AI provider and lists human help', async () => {
  const realFetch = globalThis.fetch
  let called = false
  globalThis.fetch = async () => {
    called = true
    throw new Error('should not be called')
  }
  try {
    const reply = await m.askSupportCompanion({
      config: { ...offlineConfig, provider: 'proxy', endpoint: 'http://127.0.0.1:1/api/ai' },
      thread: [],
      userMessage: 'I want to kill myself',
    })
    assert.equal(reply.sourceMode, 'safety')
    assert.equal(called, false)
    assert.match(reply.content, /trusted adult/i)
    assert.match(reply.content, /emergency/i)
  } finally {
    globalThis.fetch = realFetch
  }
})

// Verify every former fallback scenario fails closed without scripted advice.
async function disconnected(userMessage){
  const reply=await m.askSupportCompanion({config:offlineConfig,thread:[],userMessage})
  assert.equal(reply.sourceMode,'unavailable')
  assert.match(reply.providerLabel,/No AI configured/)
  assert.equal(reply.content,'')
  assert.equal(reply.suggestion,undefined)
}
await test('No scripted chat export or offline reply',async()=>{
  assert.equal(m.buildOfflineSupportReply,undefined)
  await disconnected("I can't stop thinking")
})
await test('Repeated requests never switch to stock replies',async()=>{
  for(const text of ['hmm','hmm','hmm','hmm','I am so scared about the exam','I am so scared about the exam'])await disconnected(text)
})
await test('No manufactured advice for any former fallback theme',async()=>{
  const themes = [
    "I can't stop thinking",
    'I feel behind everyone',
    'My heart is racing',
    'I feel frozen',
    "I don't know what is wrong",
    "I don't want to talk",
    'I just need reassurance',
    'I have an exam tomorrow',
  ]
  for(const text of themes)await disconnected(text)
})
await test('word boundaries stop false crisis matches',async()=>{
  await disconnected('the latest number of things')
})
// ---------- AI request path (against a local MOCK server) ----------
function startMock(handler) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let body = ''
      req.on('data', (c) => (body += c))
      req.on('end', () => handler(req, res, body ? JSON.parse(body) : null))
    })
    server.listen(0, '127.0.0.1', () => resolve(server))
  })
}

await test('AI path (mock proxy): sends one copy of the message, a calm system prompt, and labels the reply', async () => {
  let captured = null
  const server = await startMock((_req, res, body) => {
    captured = body
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ text: 'That sounds heavy.', model: 'mock-model' }))
  })
  try {
    const port = server.address().port
    const config = { provider: 'proxy', endpoint: `http://127.0.0.1:${port}/api/ai`, model: 'x', sendOnlyCurrentSection: true }
    const danger = await m.askSupportCompanion({config,thread:[],userMessage:'I can’t stay safe'})
    assert.equal(danger.sourceMode,'safety')
    const medical = await m.askSupportCompanion({config,thread:[],userMessage:'I am struggling to breathe'})
    assert.equal(medical.sourceMode,'safety')
    assert.equal(captured,null)
    const thread = [userMsg('I can’t stay safe'),danger,userMsg('I feel behind')] // UI appends the user message before calling
    const reply = await m.askSupportCompanion({ config, thread, style:'Listen', userMessage: 'I feel behind' })
    assert.equal(reply.sourceMode, 'ai')
    assert.match(reply.providerLabel, /mock-model/)
    const userTurns = captured.messages.filter((x) => x.role === 'user')
    assert.equal(userTurns.length, 1, 'user message was sent more than once')
    const system = captured.messages[0]
    assert.equal(system.role, 'system')
    assert.match(system.content, /Just listen/)
    assert.equal(captured.messages.length,2)
    assert.match(system.content, /Listen first/)
    assert.match(system.content, /not a therapist/i)
    assert.doesNotMatch(system.content, /courses are/, 'study context leaked without opt-in')
  } finally {
    server.close()
  }
})

await test('study context is only sent when explicitly provided, and holds course names only', async () => {
  let captured = null
  const server = await startMock((_req, res, body) => {
    captured = body
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ text: 'ok', model: 'mock' }))
  })
  try {
    const port = server.address().port
    const config = { provider: 'proxy', endpoint: `http://127.0.0.1:${port}/api/ai`, model: 'x', sendOnlyCurrentSection: true }
    await m.askSupportCompanion({ config, thread: [], userMessage: 'hi', studyContext: 'Abstract Algebra, DBMS' })
    assert.match(captured.messages[0].content, /Abstract Algebra, DBMS/)
    assert.match(captured.messages[0].content, /Never use it to steer/i)
  } finally {
    server.close()
  }
})

await test('AI failures yield no generated text (500 and unreachable)', async () => {
  const server = await startMock((_req, res) => {
    res.statusCode = 500
    res.end('boom')
  })
  try {
    const port = server.address().port
    const bad = { provider: 'proxy', endpoint: `http://127.0.0.1:${port}/api/ai`, model: 'x', sendOnlyCurrentSection: true }
    const r1 = await m.askSupportCompanion({ config: bad, thread: [], userMessage: "I'm scared" })
    assert.equal(r1.sourceMode,'unavailable');assert.equal(r1.content,'')
    assert.match(r1.providerLabel, /unreachable/i)
  } finally {
    server.close()
  }
  const down = { provider: 'proxy', endpoint: 'http://127.0.0.1:1/api/ai', model: 'x', sendOnlyCurrentSection: true }
  const r2 = await m.askSupportCompanion({ config: down, thread: [], userMessage: "I'm scared" })
  assert.equal(r2.sourceMode,'unavailable');assert.equal(r2.content,'')
})

// ---------- Calming media ----------
await test('calming media: every entry is honestly typed and links are well-formed', () => {
  const ids = new Set()
  for (const item of m.calmingMediaLibrary) {
    assert.ok(!ids.has(item.id), `duplicate id ${item.id}`)
    ids.add(item.id)
    assert.ok(['search', 'video'].includes(item.linkKind))
    if (item.linkKind === 'search') {
      assert.match(item.youtubeUrl, /^https:\/\/www\.youtube\.com\/results\?search_query=/)
    } else {
      assert.match(item.youtubeUrl, /^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/)
    }
  }
})

await test('calming media: covers every required theme with several entries', () => {
  const need = [
    'Nature and scenery',
    'Rain and thunderstorms',
    'Ocean and waterfalls',
    'Forest ambience',
    'Guided meditation',
    'Sleep and rest',
    'Short calming sessions',
  ]
  for (const cat of need) {
    const n = m.calmingMediaLibrary.filter((i) => i.category === cat).length
    assert.ok(n >= 2, `${cat} has only ${n}`)
  }
  assert.ok(
    m.calmingMediaLibrary.some((i) => i.category === 'Guided relaxation' || i.category === 'Progressive muscle relaxation'),
    'body relaxation missing',
  )
  assert.ok(m.calmingMediaLibrary.length >= 25)
})

// ---------- YouTube URL parsing ----------
await test('parseYouTubeUrl accepts real YouTube shapes and rejects others', () => {
  const id = 'dQw4w9WgXcQ'
  const ok = [
    `https://www.youtube.com/watch?v=${id}`,
    `https://youtube.com/watch?v=${id}&t=30s&utm_source=x`,
    `https://m.youtube.com/watch?v=${id}`,
    `https://youtu.be/${id}?si=abc`,
    `https://www.youtube.com/shorts/${id}`,
    `youtube.com/watch?v=${id}`,
  ]
  for (const u of ok) {
    const p = m.parseYouTubeUrl(u)
    assert.ok(p, `should parse ${u}`)
    assert.equal(p.url, `https://www.youtube.com/watch?v=${id}`)
  }
  const list = m.parseYouTubeUrl('https://www.youtube.com/playlist?list=PLabcdefghij123')
  assert.equal(list.kind, 'playlist')
  const bad = ['', 'not a url', 'https://example.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube.com/watch?v=short', 'javascript:alert(1)', 'https://www.youtube.com/results?search_query=rain']
  for (const u of bad) assert.equal(m.parseYouTubeUrl(u), null, `should reject ${u}`)
})

// ---------- Persistence & migration ----------
await test('older saved state loads with safe defaults and keeps existing data', () => {
  const old = {
    courses: [{ id: 'c1', name: 'Old course' }],
    preferences: { user: { name: 'Vai' }, ai: { provider: 'proxy' } },
    breakRoom: { favoriteYoutubeIds: ['abc'] },
  }
  const s = m.normalizePersistedState(old)
  assert.equal(s.courses[0].name, 'Old course')
  assert.equal(s.preferences.user.name, 'Vai')
  assert.equal(s.preferences.user.institution, 'IIIT Delhi')
  assert.equal(s.preferences.ai.provider, 'proxy')
  assert.equal(s.preferences.support.rememberPreferences, true)
  assert.deepEqual(s.preferences.support.favoriteActivities, [])
  assert.deepEqual(s.breakRoom.favoriteYoutubeIds, ['abc'])
  assert.equal(s.breakRoom.timerPreference, 'none')
  assert.deepEqual(s.breakRoom.savedCreations, [])
})

await test('restoring an old backup does not lose support or break room defaults', () => {
  const restored = m.validateBackupPayload({ state: { courses: [], preferences: { user: { name: 'A' } } } })
  assert.ok(restored.preferences.support, 'support preferences missing after restore')
  assert.equal(restored.breakRoom.timerPreference, 'none')
  assert.equal(m.validateBackupPayload({ nope: 1 }), null)
})

await test('no-timer is the default and saved support preferences survive a round trip', () => {
  const fresh = m.createInitialStudyState()
  assert.equal(fresh.breakRoom.timerPreference, 'none')
  const saved = JSON.parse(JSON.stringify({
    ...fresh,
    preferences: {
      ...fresh.preferences,
      support: { rememberPreferences: true, preferredStyle: 'silence', favoriteActivities: ['5-4-3-2-1 Grounding'], shareStudyContext: false, customCalmingLinks: [{ id: 'a', title: 'T', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }] },
    },
  }))
  const back = m.normalizePersistedState(saved)
  assert.equal(back.preferences.support.preferredStyle, 'silence')
  assert.equal(back.preferences.support.customCalmingLinks.length, 1)
})

// ---------- Gentle next step ----------
await test('gentle next step: none without sections; prefers an unresolved weak concept', () => {
  const course = { id: 'c', name: 'Algo' }
  assert.equal(m.pickGentleNextStep({ courses: [course], sections: [], attempts: [], weakConcepts: [] }), null)
  const sections = [
    { id: 's1', courseId: 'c', title: 'Intro', completed: false },
    { id: 's2', courseId: 'c', title: 'Greedy', completed: false },
  ]
  const step = m.pickGentleNextStep({
    courses: [course],
    sections,
    attempts: [],
    weakConcepts: [{ id: 'w', courseId: 'c', sectionId: 's2', concept: 'x', resolved: false }],
  })
  assert.equal(step.sectionId, 's2')
  assert.equal(step.courseName, 'Algo')
})

// ---------- Privacy invariants (source-level) ----------
await test('support exercises remain private and chat draft is isolated from academic metrics', () => {
  const files = ['src/components/SupportSpace.tsx', 'src/ai/supportCompanion.ts', 'src/components/OverthinkingExercises.tsx']
  for (const f of files) {
    const src = readFileSync(path.join(root, f), 'utf8')
    if (f === 'src/components/SupportSpace.tsx') {
      const uses = src.match(/localStorage\.(?:getItem|setItem)\([^)]*\)/g) ?? []
      assert.deepEqual(uses, ["localStorage.getItem('studycompanion-chat-draft-v1')", "localStorage.setItem('studycompanion-chat-draft-v1', chatInput)"])
      assert.equal((src.match(/localStorage/g) ?? []).length, 2)
    } else assert.doesNotMatch(src, /localStorage/)
    assert.doesNotMatch(src, /sessionStorage|indexedDB|saveStudyState/, `${f} persists data`)
    const imports = src.split('\n').filter((l) => /^import |^} from /.test(l)).join('\n')
    assert.doesNotMatch(imports, /storage|studyData|QuestionAttempt|WeakConcept/, `${f} imports academic or storage modules`)
  }
  const space = readFileSync(path.join(root, 'src/components/SupportSpace.tsx'), 'utf8')
  const props = space.slice(space.indexOf('type SupportSpaceProps'), space.indexOf('type SpeechRecLike'))
  assert.doesNotMatch(props, /attempts|weakConcepts|sections|courses|onRecordAttempt|onLogActivity/, 'SupportSpace receives academic data')
})

console.log(`\n${passed} passed, ${failed} failed`)
if (failed > 0) process.exitCode = 1
else console.log('ALL SUPPORT VERIFICATION CHECKS PASSED')
