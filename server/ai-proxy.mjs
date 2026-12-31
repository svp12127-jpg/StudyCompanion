/**
 * Optional Local AI Proxy Server for StudyCompanion
 * Keeps API keys on your machine (in .env / environment variables) and out of browser code.
 *
 * Usage:
 *   set GEMINI_API_KEY=your_key   (or OPENAI_API_KEY / ANTHROPIC_API_KEY)
 *   node server/ai-proxy.mjs
 */

import http from 'node:http'
import { streamChat } from './chat-stream.mjs'

const PORT = Number(process.env.AI_PROXY_PORT || 8787)
const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
]
const ALLOWED_ORIGINS = new Set(
  process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean)
    : DEFAULT_ALLOWED_ORIGINS,
)

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = ''
    req.on('data', (chunk) => {
      data += chunk
      if (data.length > 2_000_000) {
        reject(new Error('Payload too large'))
      }
    })
    req.on('end', () => resolve(data))
    req.on('error', reject)
  })
}

async function handleGemini({ model, messages, temperature, jsonMode }) {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) throw new Error('GEMINI_API_KEY not set')

  const targetModel = model || 'gemini-2.5-flash'
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    targetModel,
  )}:generateContent`

  const systemMsg = messages.find((m) => m.role === 'system')?.content
  const contents = messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content },...(m.image?[{inlineData:{mimeType:'image/jpeg',data:m.image}}]:[])],
    }))

  const res = await fetch(url, {
    method: 'POST', redirect: 'error',
    signal: AbortSignal.timeout(85000),
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      systemInstruction: systemMsg ? { parts: [{ text: systemMsg }] } : undefined,
      contents,
      generationConfig: {
        temperature: temperature ?? 0.3,
        responseMimeType: jsonMode ? 'application/json' : undefined,
      },
    }),
  })

  if (!res.ok) {
    throw Object.assign(new Error('Upstream failure'),{status:res.status})
  }

  const data = await res.json()
  return {
    text: data.candidates?.[0]?.content?.parts?.[0]?.text || '',
    model: targetModel,
  }
}

async function handleOpenAI({ model, messages, temperature, jsonMode }) {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) throw new Error('OPENAI_API_KEY not set')

  const targetModel = model || 'gpt-4o-mini'
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST', redirect: 'error',
    signal: AbortSignal.timeout(85000),
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: targetModel,
      messages: messages.map(({image,...m})=>image?{...m,content:[{type:"text",text:m.content},{type:"image_url",image_url:{url:"data:image/jpeg;base64,"+image}}]}:m),
      temperature: temperature ?? 0.3,
      response_format: jsonMode ? { type: 'json_object' } : undefined,
    }),
  })

  if (!res.ok) {
    throw Object.assign(new Error('Upstream failure'),{status:res.status})
  }

  const data = await res.json()
  return {
    text: data.choices?.[0]?.message?.content || '',
    model: targetModel,
  }
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin
  const originAllowed = !origin || ALLOWED_ORIGINS.has(origin)

  res.setHeader('Vary', 'Origin')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Cache-Control', 'no-store')

  if (origin && originAllowed) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  }

  if (!originAllowed) {
    res.writeHead(403, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ error: 'Origin not allowed by local AI proxy CORS policy.' }))
    return
  }

  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return
  }

  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(
      JSON.stringify({
        ok: true,
        configured: Boolean(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY),
        allowedOrigins: Array.from(ALLOWED_ORIGINS),
      }),
    )
    return
  }

  if (req.method === 'POST' && (req.url === '/api/ai' || req.url === '/api/chat/stream')) {
    const contentType = req.headers['content-type'] || ''
    if (!contentType.includes('application/json')) {
      res.writeHead(415, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: 'Expected application/json content-type.' }))
      return
    }

    try {
      const raw = await readBody(req)
      const payload = JSON.parse(raw)

      if (!payload || !Array.isArray(payload.messages) || payload.messages.length === 0) {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Invalid payload: non-empty messages array required.' }))
        return
      }

      if (!process.env.GEMINI_API_KEY && !process.env.OPENAI_API_KEY) {
        res.writeHead(400, {'Content-Type':'application/json'})
        res.end(JSON.stringify({error:'No API key configured in proxy environment.'}))
        return
      }
      if (req.url === '/api/chat/stream') { await streamChat(payload, res); return }
      if(payload.model==='auto'||!payload.model)payload.model=process.env.AI_MODEL||undefined
      let result
      if (process.env.GEMINI_API_KEY) {
        result = await handleGemini(payload)
      } else {
        result = await handleOpenAI(payload)
      }
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(result))
    } catch (error) {
      const status=[400,401,403,404,422,429].includes(error?.status)?error.status:502
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(
        JSON.stringify({
          error: 'AI request failed. Check the model, key, quota and provider availability.',
        }),
      )
    }
    return
  }

  res.writeHead(404)
  res.end('Not found')
})

server.listen(PORT, '127.0.0.1', () => {
  if(!process.env.OPENAI_API_KEY&&!process.env.GEMINI_API_KEY)console.log('For online AI without a key, open Tutor and choose Sign in to AI.')
  console.log(`StudyCompanion AI Proxy listening on http://127.0.0.1:${PORT}`)
})
