// Streaming adapter for the local proxy. Keys remain in the server environment.
export async function streamChat(payload, res) {
  const controller = new AbortController()
  const onClose = () => { if (!res.writableEnded) controller.abort() }
  res.on('close', onClose)
  const timeout = setTimeout(() => controller.abort(), 85000)
  try {
    const messages = payload.messages.map(({ role, content }) => ({ role, content }))
    if (messages.some(m => !['system', 'user', 'assistant'].includes(m.role) || typeof m.content !== 'string')) {
      throw Object.assign(new Error('Invalid messages'), { status: 400 })
    }
    const chosenModel = payload.model && payload.model !== 'auto' ? payload.model : process.env.AI_MODEL
    let url, headers, body, provider
    if (process.env.GEMINI_API_KEY) {
      provider = 'gemini'
      const model = chosenModel || 'gemini-2.5-flash'
      url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`
      headers = { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY }
      const system = messages.filter(m => m.role === 'system').map(m => m.content).join('\n')
      body = {
        systemInstruction: system ? { parts: [{ text: system }] } : undefined,
        contents: messages.filter(m => m.role !== 'system').map(m => ({
          role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }],
        })),
        generationConfig: { temperature: payload.temperature ?? 0.6 },
      }
    } else if (process.env.OPENAI_API_KEY) {
      provider = 'openai'
      url = 'https://api.openai.com/v1/chat/completions'
      headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENAI_API_KEY}` }
      body = { model: chosenModel || 'gpt-4o-mini', messages, temperature: payload.temperature ?? 0.6, stream: true }
    } else {
      throw Object.assign(new Error('No provider configured'), { status: 400 })
    }
    const upstream = await fetch(url, { method: 'POST', redirect: 'error', headers, body: JSON.stringify(body), signal: controller.signal })
    if (!upstream.ok) throw Object.assign(new Error('Upstream failure'), { status: upstream.status })
    if (!upstream.body) throw new Error('Empty upstream stream')
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', Connection: 'keep-alive' })
    const decoder = new TextDecoder()
    let buffer = '', received = false
    function event(block) {
      const data = block.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n')
      if (!data || data === '[DONE]') return
      const parsed = JSON.parse(data)
      if (parsed.error) throw new Error('Upstream stream error')
      const delta = provider === 'gemini'
        ? (parsed.candidates?.[0]?.content?.parts || []).map(part => part.text || '').join('')
        : (parsed.choices?.[0]?.delta?.content || '')
      if (typeof delta === 'string' && delta) {
        received = true
        res.write(`data: ${JSON.stringify({ delta })}\n\n`)
      }
    }
    function consume(final = false) {
      let match
      while ((match = /\r?\n\r?\n/.exec(buffer))) {
        event(buffer.slice(0, match.index))
        buffer = buffer.slice(match.index + match[0].length)
      }
      if (final && buffer.trim()) event(buffer)
    }
    for await (const chunk of upstream.body) {
      buffer += decoder.decode(chunk, { stream: true })
      consume()
    }
    buffer += decoder.decode()
    consume(true)
    if (!received) throw new Error('Provider returned no text')
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`)
    res.end()
  } catch (error) {
    if (res.destroyed) return
    if (!res.headersSent) throw error
    res.write(`data: ${JSON.stringify({ error: 'The response was interrupted or empty. Please try again.' })}\n\n`)
    res.end()
  } finally {
    clearTimeout(timeout)
    res.off('close', onClose)
  }
}