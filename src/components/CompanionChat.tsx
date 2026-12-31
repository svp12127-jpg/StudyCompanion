import {readStream} from '../ai/stream'
import type {AIConfig} from '../types'
import {callAIProvider} from '../ai/aiClient'
import {describeError, proxyConfig, useConnection} from '../ai/connection'
import {authorize, puterConfig, usePuterStatus} from '../ai/puter'
import {urgentSymptoms,urgentHelp} from '../ai/urgent'
import {detectCrisisRisk,CRISIS_SUPPORT_MESSAGE} from '../ai/supportCompanion'
import { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import rehypeHighlight from 'rehype-highlight'
import 'katex/dist/katex.min.css'

import './CompanionChat.css'
type Message = { id: string; role: 'user' | 'assistant'; content: string; complete?: boolean }
type Conversation = { id: string; title: string; messages: Message[] }
type Props = { config?:AIConfig; onSettings?:()=>void; draft: string; onDraft: (value: string) => void; studyContext?: string; proxyEndpoint?: string; draftError?: string; voiceActive: boolean; voiceNote: string | null; onVoice: () => void }
const STORAGE = 'studycompanion-chat-v1'
const id = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
const fresh = (): Conversation => ({ id: id(), title: 'New chat', messages: [] })
function loadHistory() {
  try {
    const raw = localStorage.getItem(STORAGE)
    if (!raw) { const chat = fresh(); return { chats: [chat], selected: chat.id, error: '' } }
    const parsed = JSON.parse(raw) as { chats?: Conversation[]; selected?: string }
    if (!Array.isArray(parsed.chats) || !parsed.chats.length || !parsed.chats.every(c => c && typeof c.id === 'string' && typeof c.title === 'string' && Array.isArray(c.messages) && c.messages.every(m => m && typeof m.id === 'string' && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string'))) throw new Error('Invalid history')
    return { chats: parsed.chats, selected: parsed.chats.some(c => c.id === parsed.selected) ? parsed.selected! : parsed.chats[0].id, error: '' }
  } catch {
    const chat = fresh()
    return { chats: [chat], selected: chat.id, error: 'Chat history could not be read. It has not been overwritten.' }
  }
}
function localStreamUrl(endpoint?: string) {
  try {
    const url = new URL(endpoint || 'http://127.0.0.1:8787/api/ai')
    if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || !['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error()
    const path = url.pathname.replace(/\/$/, '')
    if (path === '/api/ai') url.pathname = '/api/chat/stream'
    else if (path !== '/api/chat/stream') throw new Error()
    return url.toString()
  } catch { throw new Error('The proxy endpoint must be a local /api/ai URL without credentials or query parameters.') }
}
export function CompanionChat({ config,onSettings,draft, onDraft, studyContext, proxyEndpoint, draftError, voiceActive, voiceNote, onVoice }: Props) {
  const activeConfig = config ?? (proxyEndpoint ? proxyConfig : puterConfig)
  const puter = usePuterStatus()
  const connection=useConnection(activeConfig,true)
  const liveDraft=useRef(draft)
  useEffect(()=>{liveDraft.current=draft},[draft])
  const [initial] = useState(loadHistory)
  const [chats, setChats] = useState<Conversation[]>(initial.chats)
  const [selected, setSelected] = useState(initial.selected)
  const [storageError, setStorageError] = useState(initial.error)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState('')
  const controller = useRef<AbortController | null>(null)
  const mounted = useRef(true)
  const log = useRef<HTMLDivElement>(null)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; controller.current?.abort() } }, [])
  useEffect(() => {
    if (initial.error) return
    let live = true
    try { localStorage.setItem(STORAGE, JSON.stringify({ chats, selected })) } catch { queueMicrotask(() => { if (live) setStorageError('Chat history could not be saved in this browser.') }) }
    return () => { live = false }
  }, [chats, selected, initial.error])
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }) }, [chats, selected])
  const active = chats.find(c => c.id === selected) ?? chats[0]
  function update(chatId: string, change: (chat: Conversation) => Conversation) {
    setChats(prev => prev.map(c => c.id === chatId ? change(c) : c))
  }
  async function run(base: Message[], chatId: string) {
    if (controller.current) return
    const question=base.at(-1)?.content??''
    if(urgentSymptoms(question)||detectCrisisRisk(question)){
      setError(urgentSymptoms(question)?urgentHelp:CRISIS_SUPPORT_MESSAGE)
      return
    }
    const abort = new AbortController(); controller.current = abort
    const replyId = id()
    update(chatId, c => ({ ...c, messages: [...base, { id: replyId, role: 'assistant', content: '', complete: false }] }))
    setBusy(true); setError(''); setCopied('')
    const system = `You're helping a student through a specific moment. Use their language and tone. Pay attention to what changed since the previous turn. If they ask a concrete question, answer it first. If they are venting, listen and reflect one specific concern without guessing how they feel. If they ask for help, offer one small action suited to the actual obstacle and the time available. Avoid repeating advice they tried or declined. Skip stock openings, motivational slogans, and generic lists. Do not default to breathing exercises. Ask at most one relevant question, only if it helps. Usually 2–4 short sentences. Never invent personal details. Do not diagnose, recommend medication, provide treatment or guarantee outcomes. Encourage support from a trusted adult or professional for serious distress. For immediate danger encourage local emergency help and a trusted adult.` + (studyContext ? ` The student opted to share these course names: ${studyContext}` : '')
    const messages=[{role:'system' as const,content:system},...base.filter(m=>m.complete!==false).slice(-12).map(({role,content})=>({role,content}))]
    try {
      if(activeConfig.provider==='local-fallback')throw new Error('Select an AI provider in Settings to enable chat.')
      if(activeConfig.provider!=='proxy'){
        const answer=await callAIProvider(activeConfig,messages,{signal:abort.signal,temperature:.6,onDelta:text=>{
          if(mounted.current&&!abort.signal.aborted)update(chatId,c=>({...c,messages:c.messages.map(m=>m.id===replyId?{...m,content:text}:m)}))
        }})
        if(mounted.current&&!abort.signal.aborted)update(chatId,c=>({...c,messages:c.messages.map(m=>m.id===replyId?{...m,content:answer.text,complete:true}:m)}))
        return
      }
      const response = await fetch(localStreamUrl(proxyEndpoint||activeConfig.endpoint), { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.any([abort.signal,AbortSignal.timeout(90000)]), body: JSON.stringify({messages,model:activeConfig.model}) })
      if(!response.ok){
        const detail=await response.text()
        throw new Error(describeError(new Error('Proxy '+response.status+' '+detail),activeConfig))
      }
      await readStream(response,delta=>{
        if(mounted.current)update(chatId,c=>({...c,messages:c.messages.map(m=>m.id===replyId?{...m,content:m.content+delta}:m)}))
      })
      if (mounted.current) update(chatId, c => ({ ...c, messages: c.messages.map(m => m.id === replyId ? { ...m, complete: true } : m) }))
    } catch (cause) {
      if (mounted.current) {
        update(chatId, c => ({ ...c, messages: c.messages.filter(m => m.id !== replyId || m.content) }))
        const lastUser = base.at(-1)?.content
        if (!abort.signal.aborted && lastUser && (!liveDraft.current.trim()||liveDraft.current===lastUser)) onDraft(lastUser)
        setError(abort.signal.aborted ? 'Response stopped.' : cause instanceof TypeError ? 'Could not reach the local AI proxy. Start the proxy and try again.' : cause instanceof Error ? cause.message : 'The response failed. Please try again.')
      }
    } finally {
      controller.current = null
      if (mounted.current) setBusy(false)
    }
  }
  function send() {
    const clean = draft.trim()
    if (!clean || controller.current) return
    if(urgentSymptoms(clean)||detectCrisisRisk(clean)){setError(urgentSymptoms(clean)?urgentHelp:CRISIS_SUPPORT_MESSAGE);onDraft('');return}
    if(activeConfig.provider==='puter'&&puter.status!=='signed-in'){
      setError(puter.detail||'Sign in to AI and send your question again.')
      return
    }
    if(connection.state==='Key missing'){setError(connection.detail);return}
    const message: Message = { id: id(), role: 'user', content: clean }
    const previous=active.messages.at(-1)
    const base = previous?.role==='user'&&previous.content===clean?active.messages:[...active.messages,message]
    update(active.id, c => ({ ...c, title: c.title === 'New chat' ? clean.slice(0, 48) : c.title }))
    if (voiceActive) onVoice()
    onDraft('')
    void run(base, active.id)
  }
  function regenerate() {
    const base = active.messages.at(-1)?.role === 'assistant' ? active.messages.slice(0, -1) : active.messages
    if (base.at(-1)?.role !== 'user') return
    if (active.messages.at(-1)?.role === 'assistant') { const branch = { ...fresh(), title: active.title + ' (new response)', messages: base }; setChats(prev => [branch, ...prev]); setSelected(branch.id); void run(base, branch.id) } else void run(base, active.id)
  }
  async function copy(message: Message) {
    try { await navigator.clipboard.writeText(message.content); setCopied(message.id) } catch { setError('Could not copy to the clipboard.') }
  }
  return (
    <section className="companion-chat" aria-label="Companion chat">
      <aside className="cc-history" aria-label="Chat history">
        <button type="button" disabled={busy} onClick={() => { const chat = fresh(); setChats(prev => [chat, ...prev]); setSelected(chat.id); setError('') }}>+ New chat</button>
        <h3>History</h3>
        <div className="cc-history-list">{chats.map(chat => <button type="button" key={chat.id} disabled={busy} aria-current={chat.id === selected ? 'page' : undefined} onClick={() => { setSelected(chat.id); setError('') }}>{chat.title}</button>)}</div>
      </aside>
      <div className="cc-main">
        <header><h2>Companion</h2><p>Study, code or talk about whatever is on your mind.</p></header>
        <div className="cc-log" ref={log} role="log" aria-label="Conversation" aria-live="off">
          {active.messages.length === 0 && <p className="cc-empty">What would you like to talk about?</p>}
          {active.messages.map(message => <article className={`cc-message ${message.role}`} key={message.id}>
            <strong>{message.role === 'user' ? 'You' : 'Companion'}</strong>
            {message.content ? <div className="cc-markdown"><ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex, rehypeHighlight]}>{message.content}</ReactMarkdown></div> : <p>{busy && message.id === active.messages.at(-1)?.id ? 'Thinking...' : 'Response interrupted.'}</p>}
            {message.role === 'assistant' && message.content && <div className="cc-actions"><button type="button" onClick={() => void copy(message)}>{copied === message.id ? 'Copied' : 'Copy'}</button>{message.complete === false && !busy && <span>Interrupted</span>}</div>}
          </article>)}
        </div>
        <div className="cc-status" aria-live="polite">{busy ? (active.messages.at(-1)?.content?'':'Responding…') : error || storageError || draftError}</div>
        {activeConfig.provider==='proxy'&&(connection.state==='Key missing'||error.includes('No server key'))&&<button className="button" onClick={()=>window.dispatchEvent(new Event('study-open-tutor'))}>Connect online</button>}
        {activeConfig.provider === 'puter' && puter.status !== 'signed-in' && puter.status !== 'rate-limited' && (
          <div className="cc-actions">
            <button
              type="button"
              className="button button-primary"
              disabled={busy || puter.status === 'loading'}
              onClick={() => {
                setError('')
                void authorize().catch((err) => {
                  setError(err instanceof Error ? err.message : 'Sign-in incomplete.')
                })
              }}
            >
              {puter.status === 'loading' ? 'Connecting…' : 'Sign in to AI'}
            </button>
          </div>
        )}
        {!busy&&error&&onSettings&&<button type="button" onClick={onSettings}>AI settings</button>}
        {!busy && active.messages.length > 0 && <button className="cc-regenerate" type="button" onClick={regenerate}>Regenerate response</button>}
        <form className="cc-compose" onSubmit={event => { event.preventDefault(); send() }}>
          <label htmlFor="cc-input">Message Companion</label>
          <textarea id="cc-input" value={draft} onChange={event => onDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send() } }} placeholder="Message Companion..." rows={3} />
          <div className="cc-compose-actions"><button type="button" onClick={onVoice}>{voiceActive ? 'Stop voice input' : 'Voice input'}</button>{busy ? <button type="button" onClick={() => controller.current?.abort()}>Stop</button> : <button type="submit" disabled={!draft.trim()}>Send</button>}</div>
          {voiceNote && <p role="status">{voiceNote}</p>}
        </form>
        <p className="cc-privacy">History is stored in this browser. Recent messages go to your selected provider ({activeConfig.provider}).</p>
      </div>
    </section>
  )
}