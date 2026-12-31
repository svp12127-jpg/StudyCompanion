import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { streamChat } from '../server/chat-stream.mjs'
class ResponseSink extends EventEmitter {
  constructor() { super(); this.headersSent = false; this.destroyed = false; this.writableEnded = false; this.chunks = [] }
  writeHead(status) { this.status = status; this.headersSent = true }
  write(chunk) { this.chunks.push(chunk) }
  end() { this.writableEnded = true }
}
const oldFetch = globalThis.fetch
const oldGemini = process.env.GEMINI_API_KEY
const oldOpenAI = process.env.OPENAI_API_KEY
const messages = [{ role: 'system', content: 'Be helpful' }, { role: 'user', content: 'Hello' }]
const stream = chunks => new ReadableStream({ start(c) { for (const chunk of chunks) c.enqueue(new TextEncoder().encode(chunk)); c.close() } })
try {
  delete process.env.GEMINI_API_KEY; delete process.env.OPENAI_API_KEY
  await assert.rejects(streamChat({ messages }, new ResponseSink()), e => e.status === 400)
  process.env.GEMINI_API_KEY = 'test-only'
  globalThis.fetch = async () => ({ ok: true, body: stream(['data: {"candidates":[{"content":{"parts":[{"text":"Hel', 'lo"}]}}]}\r\n\r\n']) })
  let sink = new ResponseSink()
  await streamChat({ messages }, sink)
  assert.equal(sink.status, 200)
  assert.deepEqual(sink.chunks.map(x => JSON.parse(x.slice(6))), [{ delta: 'Hello' }, { done: true }])
  delete process.env.GEMINI_API_KEY; process.env.OPENAI_API_KEY = 'test-only'
  globalThis.fetch = async () => ({ ok: true, body: stream(['data: {"choices":[{"delta":{"content":"Hi"}}]}\n\n', 'data: [DONE]\n\n']) })
  sink = new ResponseSink()
  await streamChat({ messages }, sink)
  assert.deepEqual(sink.chunks.map(x => JSON.parse(x.slice(6))), [{ delta: 'Hi' }, { done: true }])
} finally {
  globalThis.fetch = oldFetch
  if (oldGemini === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = oldGemini
  if (oldOpenAI === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = oldOpenAI
}
console.log('Chat stream tests passed')