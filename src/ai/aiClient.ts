import {safeEndpoint} from '../data/endpoint'
import {puterChat} from './puter'
import {readStream} from './stream'
import {report,describeError} from './connection'
import type { AIConfig } from '../types'

export type AIRequestMessage = {
  role: 'system' | 'user' | 'assistant'
  content: string
  image?: string
}

export type AIResponse = {
  text: string
  providerLabel: string
  usedFallback: boolean
}

// In-memory-only API key (never persisted to IndexedDB or localStorage)
let sessionApiKey = ''

export function setSessionApiKey(key: string) {
  sessionApiKey = key.trim()
  report(undefined,'Untested')
}

export function getSessionApiKey(): string {
  return sessionApiKey
}

export function isLiveAIEnabled(config: AIConfig): boolean {
  return config.provider !== 'local-fallback'
}

export async function callAIProvider(config:AIConfig,messages:AIRequestMessage[],options?:{temperature?:number;jsonMode?:boolean;signal?:AbortSignal;onDelta?:(text:string)=>void}):Promise<AIResponse>{
  report(config,'Connecting…')
  try{
    const response=await requestAI(config,messages,options)
    report(config,'Connected')
    return response
  }catch(error){
    if(options?.signal?.aborted){report(config,'Untested');throw error}
    const detail=describeError(error,config)
    report(config,'Disconnected',detail)
    throw new Error(detail,{cause:error})
  }
}

async function requestAI(
  config: AIConfig,
  messages: AIRequestMessage[],
  options?: { temperature?: number; jsonMode?: boolean; signal?:AbortSignal;onDelta?:(text:string)=>void },
): Promise<AIResponse> {
  if (config.provider === 'local-fallback') {
    throw new Error('LOCAL_FALLBACK_MODE')
  }

  const timeout=AbortSignal.timeout(90000)
  const signal=options?.signal?AbortSignal.any([timeout,options.signal]):timeout
  const temperature = options?.temperature ?? 0.3

  if(config.provider==='puter')return puterChat(messages,signal,options?.jsonMode,options?.onDelta)
  if (config.provider === 'proxy') {
    const endpoint=config.endpoint||'http://127.0.0.1:8787/api/ai'
    const live=options?.onDelta&&/^http:\/\/(localhost|127\.0\.0\.1):[0-9]+\/api\/ai$/.test(endpoint)
    const res = await fetch(live?endpoint.replace(/ai$/,'chat/stream'):endpoint, {
      method: 'POST', redirect: 'error',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature,
        jsonMode: Boolean(options?.jsonMode),
      }),
    })

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText)
      throw new Error(`AI proxy error (${res.status}): ${errText}`)
    }

    if(live&&res.headers.get('content-type')?.includes('text/event-stream')){
      let text=''
      await readStream(res,delta=>{text+=delta;options?.onDelta?.(text)})
      return {text,providerLabel:'Local proxy',usedFallback:false}
    }
    const data = (await res.json()) as { text?: string; model?: string }
    if (!data.text) {
      throw new Error('AI proxy returned an empty response.')
    }

    return {
      text: data.text,
      providerLabel: `Local Proxy (${data.model || config.model})`,
      usedFallback: false,
    }
  }

  if (config.provider === 'ollama') {
    const base = (config.endpoint || 'http://localhost:11434').replace(/\/$/, '')
    if(!safeEndpoint(base))throw new Error('Check the endpoint in Settings. Use HTTPS or localhost without credentials or query parameters.')
    const url = base.endsWith('/api/chat') ? base : `${base}/api/chat`

    const res = await fetch(url, {
      method: 'POST', redirect: 'error',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.model || 'llama3.1',
        messages: messages.map(({image,...m})=>image?{...m,images:[image]}:m),
        stream: false,
        format: options?.jsonMode ? 'json' : undefined,
        options: { temperature },
      }),
    })

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText)
      throw new Error(`Ollama error (${res.status}): ${errText}`)
    }

    const data = (await res.json()) as { message?: { content?: string } }
    const text = data.message?.content ?? ''
    if (!text) throw new Error('Ollama returned an empty response.')

    return {
      text,
      providerLabel: `Ollama (${config.model || 'llama3.1'})`,
      usedFallback: false,
    }
  }

  if (config.provider === 'openai-compatible') {
    if (!sessionApiKey) {
      throw new Error('API key is required in memory for OpenAI-compatible mode (or use Local Proxy).')
    }
    const base = (config.endpoint || 'https://api.openai.com/v1').replace(/\/$/, '')
    if(!safeEndpoint(base))throw new Error('Check the endpoint in Settings. Use HTTPS or localhost without credentials or query parameters.')
    const url = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`

    const res = await fetch(url, {
      method: 'POST', redirect: 'error',
      signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessionApiKey}`,
      },
      body: JSON.stringify({
        model: config.model || 'gpt-4o-mini',
        messages: messages.map(({image,...m})=>image?{...m,content:[{type:"text",text:m.content},{type:"image_url",image_url:{url:"data:image/jpeg;base64,"+image}}]}:m),
        temperature,
        response_format: options?.jsonMode ? { type: 'json_object' } : undefined,
      }),
    })

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText)
      throw new Error(`OpenAI-compatible error (${res.status}): ${errText}`)
    }

    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[]
    }
    const text = data.choices?.[0]?.message?.content ?? ''
    if (!text) throw new Error('Provider returned an empty response.')

    return {
      text,
      providerLabel: `OpenAI-compatible (${config.model || 'gpt-4o-mini'})`,
      usedFallback: false,
    }
  }

  if (config.provider === 'gemini') {
    if (!sessionApiKey) {
      throw new Error('Gemini API key is required in memory (or use Local Proxy so keys stay off the browser).')
    }
    const model = config.model || 'gemini-2.5-flash'
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model,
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
      signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': sessionApiKey },
      body: JSON.stringify({
        systemInstruction: systemMsg ? { parts: [{ text: systemMsg }] } : undefined,
        contents,
        generationConfig: {
          temperature,
          responseMimeType: options?.jsonMode ? 'application/json' : undefined,
        },
      }),
    })

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText)
      throw new Error(`Gemini error (${res.status}): ${errText}`)
    }

    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[]
    }
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? ''
    if (!text) throw new Error('Gemini returned an empty response.')

    return {
      text,
      providerLabel: `Gemini (${model})`,
      usedFallback: false,
    }
  }

  throw new Error(`Unsupported AI provider: ${config.provider}`)
}

export function extractJsonFromResponse<T>(raw: string): T {
  const trimmed = raw.trim()
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const jsonText = fenced ? fenced[1].trim() : trimmed
  return JSON.parse(jsonText) as T
}
