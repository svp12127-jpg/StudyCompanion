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
await build({ stdin: { contents: "export { act, createElement, useState } from 'react'; export { createRoot } from 'react-dom/client'; export { Music } from './src/components/BreakActivities'; export { CalmEntry } from './src/components/CalmEntry'", resolveDir: project, loader: 'tsx' }, bundle: true, platform: 'node', format: 'esm', outfile, jsx: 'automatic', loader: { '.css': 'empty' }, define: { 'process.env.NODE_ENV': '"development"' }, logLevel: 'error' })
const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', { pretendToBeVisual: true, url: 'http://localhost:5174/' })
const w = dom.window; for (const k of ['window', 'document', 'HTMLElement', 'HTMLTextAreaElement', 'KeyboardEvent', 'MouseEvent', 'Event', 'Node', 'localStorage']) Object.defineProperty(globalThis, k, { value: k === 'window' ? w : w[k], configurable: true, writable: true })
Object.defineProperty(globalThis, 'navigator', { value: w.navigator, configurable: true })
w.HTMLElement.prototype.scrollTo = () => {}
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const NativeMessageChannel = globalThis.MessageChannel; const channels = []; globalThis.MessageChannel = class extends NativeMessageChannel { constructor() { super(); channels.push(this) } }
const m = await import(pathToFileURL(outfile).href)
const { act, createElement: h } = m
const contexts = []
class FakeAudio {
  constructor() { this.sampleRate = 100; this.currentTime = 0; this.destination = {}; this.events = []; contexts.push(this) }
  createBuffer(_channels, length) { const samples = new Float32Array(length); return { getChannelData: () => samples } }
  createBufferSource() { const ctx = this; return { connect(target) { return target }, start() { ctx.events.push(['start']) }, stop(t) { ctx.events.push(['stop', t]) } } }
  createGain() { const ctx = this; return { connect() {}, gain: { value: 0, cancelScheduledValues(t) { ctx.events.push(['cancel', t]) }, setValueAtTime(v,t) { this.value = v; ctx.events.push(['set',v,t]) }, linearRampToValueAtTime(v,t) { ctx.events.push(['ramp',v,t]) } } } }
  resume() { return Promise.resolve() }
  close() { return Promise.resolve() }
}
globalThis.AudioContext = FakeAudio
let root = m.createRoot(document.getElementById('app'))
const button = name => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === name)
const click = async name => { assert.ok(button(name), name); await act(async () => button(name).click()) }
await act(async () => root.render(h(m.Music)))
assert.equal(contexts.length, 0)
assert.deepEqual([...document.querySelectorAll('input[type=range]')].map(e => e.value), ['20','20','20'])
await click('Play Rain')
assert.equal(contexts.length, 1)
assert.ok(contexts[0].events.some(e => e[0] === 'start'))
assert.ok(contexts[0].events.some(e => e[0] === 'ramp' && Math.abs(e[1] - 0.008) < 1e-9 && e[2] === 1))
await click('Mute Rain')
assert.ok(contexts[0].events.some(e => e[0] === 'ramp' && e[1] === 0 && e[2] === 0.25))
await click('Play Ocean')
assert.equal(contexts.length, 2)
assert.ok(contexts[0].events.some(e => e[0] === 'stop' && e[1] === 0.85))
assert.ok(contexts[1].events.some(e => e[0] === 'ramp' && Math.abs(e[1] - 0.008) < 1e-9 && e[2] === 1))
const ocean = document.querySelectorAll('input[type=range]')[2]
await act(async () => { Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, 'value').set.call(ocean, '5'); ocean.dispatchEvent(new w.Event('input', { bubbles: true })); ocean.dispatchEvent(new w.Event('change', { bubbles: true })) })
assert.ok(contexts[1].events.some(e=>e[0]==='ramp'&&Math.abs(e[1]-.0005)<1e-9&&e[2]===.25))
const saved = JSON.parse(w.localStorage.getItem('study-break-sounds-v1'))
assert.equal(saved.Rain.muted, true); assert.equal(saved.Ocean.volume, 5); assert.equal(saved.Rain.volume, 20)
await act(async () => root.unmount())
root = m.createRoot(document.getElementById('app')); await act(async () => root.render(h(m.Music)))
assert.equal(contexts.length, 2); assert.equal(document.querySelectorAll('input[type=range]')[2].value, '5'); assert.ok(button('Unmute Rain'))
const rain=document.querySelectorAll('input[type=range]')[1]
await click('Play Ocean')
const eventCount=contexts[2].events.length
await act(async()=>{
  Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype,'value').set.call(rain,'10')
  rain.dispatchEvent(new w.Event('input',{bubbles:true}))
})
assert.equal(contexts[2].events.length,eventCount)
await click('Unmute Rain')
assert.equal(contexts[2].events.length,eventCount)
await click('Play Rain')
assert.ok(contexts[3].events.some(e=>e[0]==='ramp'&&Math.abs(e[1]-.002)<1e-9))
const persisted=JSON.parse(w.localStorage.getItem('study-break-sounds-v1'))
assert.deepEqual(persisted.Rain,{volume:10,muted:false})
assert.deepEqual(persisted.Ocean,{volume:5,muted:false})
await act(async () => root.unmount())
root = m.createRoot(document.getElementById('app')); await act(async () => root.render(h(m.CalmEntry, { more: () => {} })))
assert.match(document.body.textContent, /Breathe in/)
await click('Stop'); assert.match(document.body.textContent, /You can pause here/)
await click('Breathe with me'); assert.match(document.body.textContent, /Breathe in/)
await click('Stop'); assert.match(document.body.textContent, /You can pause here/)
await click('Show someone'); assert.match(document.body.textContent, /Please stay with me/)
await click('Back'); await click('Guided videos'); assert.match(document.body.textContent, /Guided videos/)
for (const [title,id] of [['Progressive muscle relaxation','ClqPtWzozXs'],['Deep breathing','Wemm-i6XHr8'],['Guided imagery','TWI639oEzmE']]){
  await click(title)
  assert.equal(document.querySelector('iframe'),null)
  assert.equal(document.querySelector('.calm-videos a').href,'https://www.youtube.com/watch?v='+id)
  await click('Load YouTube player')
  assert.equal(document.querySelector('iframe').src,'https://www.youtube-nocookie.com/embed/'+id)
  await click('Close stream')
}
await act(async () => root.unmount()); dom.window.close(); for (const channel of channels) { channel.port1.close(); channel.port2.close() }; globalThis.MessageChannel = NativeMessageChannel; rmSync(dir, { recursive: true, force: true }); console.log('Calm entry and sound controls DOM checks passed')
