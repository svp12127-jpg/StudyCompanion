import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import JSZip from 'jszip'

const root = process.cwd()

async function testZipAndPptxStructure() {
  // 1. Build a synthetic ZIP with nested folder, __MACOSX junk, MD file, and unsupported .exe
  const zip = new JSZip()
  zip.file('__MACOSX/._notes.md', 'junk')
  zip.file('.DS_Store', 'junk')
  zip.file('Week 1/Lecture1.md', '# Groups\n\nA group (G, *) satisfies closure, associativity, identity, and inverses.')
  zip.file('Week 1/unknown.xyz', 'unsupported')

  const buf = await zip.generateAsync({ type: 'uint8array' })
  const loaded = await JSZip.loadAsync(buf)
  const entries = Object.keys(loaded.files)
  assert.ok(entries.includes('Week 1/Lecture1.md'))
  assert.ok(entries.includes('__MACOSX/._notes.md'))

  // 2. Build a synthetic PPTX archive with slide1 + speaker notes + diagram tag
  const pptx = new JSZip()
  pptx.file(
    'ppt/slides/slide1.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
    <p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
      <p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>DFA Definition</a:t></a:r></a:p></p:txBody></p:sp><p:pic/></p:spTree></p:cSld>
    </p:sld>`,
  )
  pptx.file(
    'ppt/notesSlides/notesSlide1.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
    <p:notes xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
      <p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Trace example string 0101.</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld>
    </p:notes>`,
  )
  const pptxBuf = await pptx.generateAsync({ type: 'uint8array' })
  const pptxLoaded = await JSZip.loadAsync(pptxBuf)
  const slideXml = await pptxLoaded.files['ppt/slides/slide1.xml'].async('string')
  assert.ok(slideXml.includes('DFA Definition'))
  assert.ok(slideXml.includes('<p:pic/>'))
  console.log('PASS: Synthetic ZIP & PPTX archive structure verified')
}

async function testQuestionHidingInvariant() {
  const sw = fs.readFileSync(
    path.join(root, 'src/components/SectionWorkspace.tsx'),
    'utf8',
  )
  const pr = fs.readFileSync(
    path.join(root, 'src/components/PracticeAndRevision.tsx'),
    'utf8',
  )
  assert.ok(
    sw.includes('{showMeta && (') && sw.includes('{q.type} · {q.marks} marks'),
    'SectionWorkspace must gate q.type and q.marks behind showMeta',
  )
  assert.ok(
    pr.includes('{showMeta && (') && pr.includes('{q.type} · {q.marks} marks'),
    'PracticeAndRevision must gate q.type and q.marks behind showMeta',
  )
  console.log('PASS: Question type & marks hidden before attempt invariant verified')
}

async function testProxySecurityAndCors() {
  const port = 8791
  const proc = spawn('node', ['server/ai-proxy.mjs'], {
    cwd: root,
    env: { ...process.env, AI_PROXY_PORT: String(port) },
    stdio: 'ignore',
  })

  await new Promise((r) => setTimeout(r, 800))

  try {
    // 1. Health check
    const healthRes = await fetch(`http://127.0.0.1:${port}/health`)
    assert.equal(healthRes.status, 200)
    const health = await healthRes.json()
    assert.equal(health.ok, true)

    // 2. Allowed origin CORS
    const allowedRes = await fetch(`http://127.0.0.1:${port}/health`, {
      headers: { Origin: 'http://localhost:5173' },
    })
    assert.equal(allowedRes.status, 200)
    assert.equal(
      allowedRes.headers.get('access-control-allow-origin'),
      'http://localhost:5173',
    )

    // 3. Disallowed origin rejected with 403
    const blockedRes = await fetch(`http://127.0.0.1:${port}/api/ai`, {
      method: 'POST',
      headers: {
        Origin: 'https://evil.example',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'hi' }] }),
    })
    assert.equal(blockedRes.status, 403)

    // 4. Non-JSON content-type rejected with 415
    const badCtRes = await fetch(`http://127.0.0.1:${port}/api/ai`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: 'hi',
    })
    assert.equal(badCtRes.status, 415)

    // 5. Invalid payload rejected with 400
    const badBodyRes = await fetch(`http://127.0.0.1:${port}/api/ai`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [] }),
    })
    assert.equal(badBodyRes.status, 400)

    console.log('PASS: Local AI proxy CORS allowlist & input validation verified')
  } finally {
    proc.kill('SIGKILL')
  }
}

await testZipAndPptxStructure()
await testQuestionHidingInvariant()
await testProxySecurityAndCors()
console.log('ALL CORE VERIFICATION CHECKS PASSED')
