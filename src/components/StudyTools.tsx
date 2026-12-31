import {puterConfig,initPuterSession,authorize,disconnect,usePuterStatus} from '../ai/puter'
import {report} from '../ai/connection'
import {Answer} from './Answer'
import {proxyConfig as proxy,useConnection,direct} from '../ai/connection'
import {getSessionApiKey} from '../ai/aiClient'
import {useEffect,useRef,useState,lazy,Suspense} from 'react'
import {ClockLabel,TimerControls} from './Clock'
import {ExamSupport} from './ExamSupport'
import {callAIProvider,type AIRequestMessage} from '../ai/aiClient'
import {studySafety} from '../ai/studySafety'
import type {AIConfig} from '../types'
import './StudyTools.css'

const Entertainment=lazy(()=>import('./BreakRoom').then(m=>({default:m.BreakRoom})))
type Panel='Tutor'|'Timer'|'Exam support'|'Break Room'
export function StudyTools({expanded,quiet,toggleNav,config,connect,settings,inRoom}:{expanded?:boolean,quiet?:boolean,toggleNav?:()=>void,config:AIConfig,connect:(next:AIConfig)=>void,settings:()=>void,inRoom:boolean}){
 const [full,expand]=useState(false)
 const [panel,setPanel]=useState<Panel>()
 const [history,setHistory]=useState<AIRequestMessage[]>([])
 const [draft,setDraft]=useState('')
 const [status,setStatus]=useState('')
 const [help,setHelp]=useState('')
 const [partial,preview]=useState('')
 const [health,diagnose]=useState('')
 const [running,setRunning]=useState<AbortController|null>(null)
 const [busy,setBusy]=useState(false)
 const box=useRef<HTMLDialogElement>(null)
 const log=useRef<HTMLDivElement>(null)
 const connection=useConnection(config,Boolean(getSessionApiKey()))
 const puter=usePuterStatus()
 const [models,setModels]=useState<string[]>([])
 const usingPuter=config.provider==='puter'
 const ready=usingPuter&&puter.status==='signed-in'
 const needsSetup=usingPuter?!ready:(config.provider==='local-fallback')||connection.state==='Key missing'||health.startsWith('Sign in')

 useEffect(()=>{
  if(panel==='Tutor'&&puter.status==='idle')void initPuterSession()
 },[panel,usingPuter,puter.status])
 useEffect(()=>{
  const open=()=>setPanel('Tutor')
  window.addEventListener('study-open-tutor',open)
  return ()=>window.removeEventListener('study-open-tutor',open)
 },[])
 async function link(){
  if(!usingPuter&&history.length&&!window.confirm('Switch to Puter and clear the temporary Tutor conversation?'))return
  setBusy(true)
  try{
   setStatus('Signing in to AI…')
   await authorize()
   if(!usingPuter){setHistory([]);connect({...puterConfig})}
   report(puterConfig,'Signed in')
   setStatus('Signed in. You can ask a question now.')
  }catch(err){
   setStatus(err instanceof Error?err.message:'Sign-in incomplete. Allow pop-ups for this page and try again.')
  }finally{setBusy(false)}
 }
 async function detectLocal(){
  setStatus('Checking this computer for Ollama…')
  try{
   const res=await fetch('http://localhost:11434/api/tags',{signal:AbortSignal.timeout(4000)})
   if(!res.ok)throw Error()
   const data=await res.json()
   const names=(data.models??[]).map((m:{name:string})=>m.name).filter((name:unknown)=>typeof name==='string')
   setModels(names)
   setStatus(names.length?'Choose an installed model to test it.':'Ollama is running but no models are installed.')
  }catch{setModels([]);setStatus('No local Ollama service detected. You can still use the online proxy.')}
 }
 const offline=config.provider==='local-fallback'
 useEffect(()=>{
  if(panel)box.current?.showModal()
  else box.current?.close()
 },[panel])
 useEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight},[history,panel,partial])
 useEffect(()=>{
   if(config.provider!=='proxy'||!/^http:\/\/(localhost|127\.0\.0\.1):[0-9]+\/api\/ai$/.test(config.endpoint))return
   const stop=new AbortController()
   fetch(config.endpoint.replace(/api\/ai$/,'health'),{signal:AbortSignal.any([stop.signal,AbortSignal.timeout(3500)])})
     .then(r=>r.json()).then(x=>{if(stop.signal.aborted)return
       if(x.configured===false)report(config,'Key missing','Choose Sign in to AI to use Puter.')
       diagnose(x.configured?'Proxy running · key detected. Use Test connection to verify the model.':'Sign in to AI above to use AI without a key.')})
     .catch(()=>{if(!stop.signal.aborted)diagnose('Sign in to AI above or restart your server.')})
   return ()=>{stop.abort();diagnose('')}
 },[config])
 async function test(candidate:AIConfig=offline?proxy:config){
  if(candidate!==config && history.length && !window.confirm('Switching models clears this temporary conversation after a successful test. Continue?'))return
  setBusy(true);setStatus('Checking with a short test message…')
  try{
   await callAIProvider(candidate,[{role:'user',content:'Reply with OK.'}])
   if(candidate!==config){setHistory([]);connect({...candidate,sendOnlyCurrentSection:config.sendOnlyCurrentSection})}
   setStatus('Test passed. You can ask a question now.')
  }catch(error){setStatus(error instanceof Error?error.message:'Connection failed.')}
  finally{setBusy(false)}
 }
 async function send(){
  const text=draft.trim()
  if(!text||busy)return
  const guidance=studySafety(text)
  setHelp(guidance??'')
  if(guidance){setDraft('');return}
  if(needsSetup){setStatus('Choose "Sign in to AI" above first.');return}
  if(offline){setStatus('Choose Connect AI first.');return}
  const turn:AIRequestMessage={role:'user',content:text}
  const controller=new AbortController();setRunning(controller)
  setBusy(true);setStatus('Thinking…')
  try{
   const result=await callAIProvider(config,[{role:'system',content:'You are a university study tutor. Teach any academic subject. Match the student’s level, start with an intuitive example, explain steps accurately and use follow-ups. Give hints before full solutions unless requested. Be concise. Admit uncertainty. No files are attached. Do not invent sources. Do not diagnose conditions or recommend medication. For exam anxiety point to Exam support. For immediate danger encourage emergency services and a trusted adult.'},...history.slice(-12),turn],{signal:controller.signal,onDelta:preview})
   setHistory(prev=>[...prev,turn,{role:'assistant',content:result.text}])
   setDraft('');setStatus('')
  }catch(error){setStatus(controller.signal.aborted?'Response stopped. Your question is still here.':error instanceof Error?error.message:'No response. Your question is still here.')}
  finally{setRunning(null);preview('');setBusy(false)}
 }
 return <div className="study-tools">
  <nav aria-label="Study tools">
   {toggleNav&&<button className="collapse-menu" aria-label="Toggle navigation" aria-expanded={expanded} aria-controls="study-navigation" onClick={toggleNav}>☰</button>}
   {(['Tutor','Timer','Break Room'] as const).map(name=>quiet&&name==='Timer'?null:name==='Break Room'&&inRoom?null:<button key={name} onClick={()=>setPanel(name)}>{name==='Timer'?<ClockLabel/>:name}</button>)}
   <button aria-label="I’m overwhelmed" onClick={()=>setPanel('Exam support')}>I’m overwhelmed</button>
   <button className="connection-pill" data-state={connection.state} onClick={()=>setPanel('Tutor')}>{puter.status==='rate-limited'&&usingPuter?'Usage limit':needsSetup?'Sign in to AI':connection.state}</button>
  </nav>
  <dialog aria-label={panel} ref={box} onCancel={()=>{setHelp('');setPanel(undefined)}} className={'tools-window'+(panel==='Exam support'?' quiet-mode'+(full?' immersive':''):'')}>
   <div className="tool-top"><strong>{panel}</strong>{panel==='Exam support'&&<button className="button" onClick={()=>expand(!full)}>{full?'Exit focus':'Focus mode'}</button>}<button className="button" onClick={()=>{setPanel(undefined);setHelp('')}}>Close</button></div>
   {panel==='Timer'&&<TimerControls/>}
   {panel==='Exam support'&&<ExamSupport/>}
   {panel==='Break Room'&&<Suspense fallback={<p>Opening…</p>}><Entertainment timerPreference="none" onBackToDashboard={()=>setPanel(undefined)} embedded/></Suspense>}
   {panel==='Tutor'&&<>
    <h2>What are you studying?</h2>
    {!ready&&puter.status!=='rate-limited'&&<section className="online-setup">
     <strong>Online tutor · GPT-5 mini</strong>
     <p>Use Puter with a free account and no paid billing. Its allowance is limited. StudyCompanion cannot cap charges on a paid account.</p>
     <p> When you ask, Puter and its model provider receive recent messages and relevant study material. This includes support chat if you use it.</p>
     <button className="button button-primary" disabled={busy||puter.status==='loading'} onClick={link}>{puter.status==='loading'?'Connecting…':!usingPuter&&puter.status==='signed-in'?'Use Puter':'Sign in to AI'}</button>
     <small> Free Puter account · No API key needed</small>
    </section>}
    {!ready&&puter.detail&&<p role="status">{puter.detail}</p>}
    {ready&&<div className="focus-actions"><strong>GPT-5 mini · Puter{puter.username?` (${puter.username})`:''}</strong><button disabled={busy} onClick={()=>{disconnect();setStatus('Signed out.')}}>Sign out</button></div>}
    {!needsSetup&&<p className="connection-state" data-state={connection.state}>{connection.state} · {config.provider==='proxy'?'Server key':config.provider} {connection.detail}</p>}
    {direct(config)&&<button className="button" disabled={busy} onClick={()=>test(proxy)}>Test and use server/.env instead</button>}
    <p>Ask about any subject. This chat stays in this tab until you refresh. Your provider receives the question and recent turns. Use lecture chat for your PDF.</p>
    <div className="focus-actions">
     {(!needsSetup||offline)&&<button disabled={busy} onClick={()=>test()}>{offline?'Connect AI':'Test connection'}</button>}
     <button disabled={busy} onClick={()=>{setPanel(undefined);settings()}}>AI settings</button>
     {history.length>0&&<button disabled={busy} onClick={()=>{setHistory([]);setHelp('');setStatus('')}}>Clear conversation</button>}
    </div>
    {!usingPuter&&<details><summary>Advanced connection settings</summary>
     <p>{health} For your own proxy, configure server/.env and restart. Never share a key.</p>
    <details><summary>Optional local model · no cloud API key</summary>
     <p>Check for an existing Ollama installation on this computer. Selecting a model sends a test message and switches providers only if it replies.</p>
     <button className="button" disabled={busy} onClick={detectLocal}>Find installed models</button>
     {models.map(name=><button key={name} className="button" disabled={busy} onClick={()=>test({...proxy,provider:'ollama',endpoint:'http://localhost:11434',model:name})}>Use {name}</button>)}
    </details>
    </details>}
    <div className="general-log"  ref={log} role="log">{history.map((m,i)=><div key={i} className={m.role}><strong>{m.role==='user'?'You':'Tutor'}</strong><Answer text={m.content}/><button disabled={busy} onClick={()=>setDraft(m.content)}>Use in draft</button></div>)}{partial&&<Answer text={partial}/>}</div>
    {help&&<div role="alert">{help}<button className="button" onClick={()=>{setHelp('');setPanel('Exam support')}}>Exam support</button></div>}
    {(connection.state==='Disconnected'||puter.status==='error'||puter.status==='rate-limited'||(!ready&&status.includes('Sign-in')))&&<p>Having trouble? <a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">Open ChatGPT separately</a>. Nothing is sent automatically.</p>}
    <p role="status">{partial?'':status}</p>{busy&&running&&<button className="button" onClick={()=>running?.abort()}>Stop</button>}
    <form onSubmit={e=>{e.preventDefault();void send()}}>
     <textarea rows={3} aria-label="General tutor question" placeholder="Ask about any topic…" readOnly={busy} value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send()}}}/>
     <button className="button button-primary" disabled={busy||!draft.trim()}>Send</button>
    </form>
   </>}
  </dialog>
 </div>
}
