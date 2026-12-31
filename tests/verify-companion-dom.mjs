import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dir = mkdtempSync(path.join(tmpdir(), 'companion-dom-'))
const outfile = path.join(dir, 'bundle.mjs')
await build({ stdin: { contents: "export { act, createElement, useState } from 'react'; export { createRoot } from 'react-dom/client'; export { CompanionChat } from './src/components/CompanionChat'; export { SupportSpace } from './src/components/SupportSpace'", resolveDir: project, loader: 'tsx' }, bundle: true, platform: 'node', format: 'esm', outfile, jsx: 'automatic', loader: { '.css': 'empty' }, define: { 'process.env.NODE_ENV': '"development"' }, logLevel: 'error' })
const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', { pretendToBeVisual: true, url: 'http://localhost:5174/' })
const w = dom.window; for (const k of ['window', 'document', 'HTMLElement', 'HTMLTextAreaElement', 'KeyboardEvent', 'MouseEvent', 'Event', 'Node', 'localStorage']) Object.defineProperty(globalThis, k, { value: k === 'window' ? w : w[k], configurable: true, writable: true })
Object.defineProperty(globalThis, 'navigator', { value: w.navigator, configurable: true })
w.HTMLElement.prototype.scrollTo = () => {}
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const NativeMessageChannel = globalThis.MessageChannel; const channels = []; globalThis.MessageChannel = class extends NativeMessageChannel { constructor() { super(); channels.push(this) } }
const m = await import(pathToFileURL(outfile).href)
const { act, createElement: h } = m
function Harness() { const [draft, onDraft] = m.useState(''); return h(m.CompanionChat, { draft, onDraft, proxyEndpoint: 'http://localhost:8788/api/ai', voiceActive: false, voiceNote: null, onVoice: () => {} }) }
let stream, request
globalThis.fetch = async (url, init) => { request = { url, init }; return new Response(new ReadableStream({ start(c) { stream = c; init.signal.addEventListener('abort', () => c.error(new DOMException('Aborted', 'AbortError'))) } })) }
let root = m.createRoot(document.getElementById('app'))
await act(async () => root.render(h(Harness)))
const input = () => document.querySelector('textarea')
const button = name => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === name)
const type = async value => act(async () => { Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype, 'value').set.call(input(), value); input().dispatchEvent(new w.Event('input', { bubbles: true })) })
await type('Synthetic question')
await act(async () => input().dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })))
assert.match(String(request.url), /\/api\/chat\/stream$/)
assert.equal(JSON.parse(request.init.body).messages.at(-1).content, 'Synthetic question')
const chunk = obj => new TextEncoder().encode('data: ' + JSON.stringify(obj) + '\n\n')
await act(async () => stream.enqueue(chunk({ delta: 'Alpha' })))
assert.match(document.body.textContent, /Alpha/)
await act(async () => { stream.enqueue(chunk({ delta: ' beta' })); stream.enqueue(chunk({ done: true })); stream.close() })
assert.match(document.body.textContent, /Alpha beta/)
assert.equal(w.localStorage.length, 1); assert.equal(w.localStorage.key(0), 'studycompanion-chat-v1'); assert.match(w.localStorage.getItem('studycompanion-chat-v1'), /Alpha beta/); assert.equal(w.sessionStorage.length, 0)
await act(async () => root.unmount())
root = m.createRoot(document.getElementById('app')); await act(async () => root.render(h(Harness)))
assert.match(document.body.textContent, /Alpha beta/)
assert.equal(w.localStorage.length, 1); assert.equal(w.localStorage.key(0), 'studycompanion-chat-v1'); assert.match(w.localStorage.getItem('studycompanion-chat-v1'), /Alpha beta/); assert.equal(w.sessionStorage.length, 0)
await type('Second question')
await act(async () => button('Send').click())
assert.ok(button('Stop')); await act(async () => button('Stop').click())
assert.match(document.body.textContent, /Response stopped/)
await act(async () => root.unmount())
const config={provider:'ollama',model:'test-companion',endpoint:'http://localhost:11434',sendOnlyCurrentSection:true}
function DirectHarness(){const [draft,onDraft]=m.useState('');return h(m.CompanionChat,{draft,onDraft,config,voiceActive:false,onVoice:()=>{}})}
globalThis.fetch=async(url,init)=>{request={url,init};return Response.json({message:{content:'Real provider route selected'}})}
root=m.createRoot(document.getElementById('app'))
await act(async()=>root.render(h(DirectHarness)))
await type('I am nervous about tomorrow')
await act(async()=>button('Send').click())
assert.equal(request.url,'http://localhost:11434/api/chat')
assert.equal(JSON.parse(request.init.body).model,'test-companion')
assert.match(document.body.textContent,/Real provider route selected/)
const previous=request
await type('I cannot breathe')
await act(async()=>button('Send').click())
assert.equal(request,previous)
assert.match(document.body.textContent,/emergency/)
await act(async()=>root.unmount())
root=m.createRoot(document.getElementById('app'))
const props={aiConfig:{provider:'proxy',model:'chosen-model',endpoint:'http://127.0.0.1:8787/api/ai'},preferences:{favoriteActivities:[],customCalmingLinks:[{id:'saved',title:'Saved practice',url:'https://www.youtube.com/watch?v=ClqPtWzozXs'}]},onUpdatePreferences:()=>{}}
await act(async()=>root.render(h(m.SupportSpace,props)))
assert.equal(button('Calming Media'),undefined)
await act(async()=>button('Body Relaxation').click())
assert.equal(document.querySelectorAll('.calm-videos').length,1)
assert.match(document.body.textContent,/Saved practice/)
assert.ok(button('Deep breathing'));assert.ok(button('Guided imagery'));assert.ok(button('Progressive muscle relaxation'))
await act(async()=>button('Companion Chat').click())
assert.equal(document.querySelector('.calm-videos'),null)
globalThis.fetch=async(url,init)=>{request={url,init};return Response.json({error:'No API key configured in proxy environment.'},{status:400})}
await type('Can you help me plan?')
await act(async()=>button('Send').click())
assert.equal(JSON.parse(request.init.body).model,'chosen-model')
assert.match(document.body.textContent,/No server key found/)
globalThis.fetch=async()=>new Response('data: {"delta":"Recovered chat"}\n\ndata: {"done":true}\n\n')
await act(async()=>button('Regenerate response').click())
assert.match(document.body.textContent,/Recovered chat/)
await act(async () => root.unmount()); dom.window.close(); for (const channel of channels) { channel.port1.close(); channel.port2.close() }; globalThis.MessageChannel = NativeMessageChannel; rmSync(dir, { recursive: true, force: true }); console.log('Companion DOM mock-stream checks passed')