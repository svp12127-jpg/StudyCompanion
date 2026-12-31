import './FocusSession.css'
import { createContext, useContext, useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react'
import { TIMER_KEY, emptyTimer, parseTimer, progress, minute, countdown, formatElapsed, transitionTimer, type TimerAction } from '../data/stopwatch'
function loadClock() {
  try { return { data: parseTimer(localStorage.getItem(TIMER_KEY)), error: '' } }
  catch { return { data: emptyTimer(), error: 'Timer data could not be read. It has not been changed.' } }
}
function useClock() {
  const [initial] = useState(loadClock)
  const [data, setData] = useState(initial.data)
  const current = useRef(initial.data)
  const dirty = useRef(false)
  const [error, setError] = useState(initial.error)
  const [blocked, setBlocked] = useState(Boolean(initial.error))
  const [now, setNow] = useState(Date.now)
  const audio=useRef<AudioContext|null>(null)
  const legacy=data.minutes===undefined && data.active.startedAt!==null
  const phase=progress(data,now)
  const tick=useEffectEvent(()=>{
    const at=Date.now()
    const next=progress(data,at)
    if(next.index!==phase.index && audio.current?.state==='running'){
      const ctx=audio.current
      const tone=ctx.createOscillator(), gain=ctx.createGain()
      tone.frequency.value=next.block.rest?523:659
      gain.gain.setValueAtTime(.055,ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+.85)
      tone.connect(gain).connect(ctx.destination)
      tone.start()
      tone.stop(ctx.currentTime+.9)
    }
    if(!next.totalRemaining)apply({type:'finish',now:at})
    else setNow(at)
  })
  const freezePrevious=useEffectEvent(()=>apply({type:'pause',now:Date.now()}))
  useEffect(()=>{
    if(data.active.runningSince===null||blocked)return
    if(legacy){
      const pauseId=window.setTimeout(freezePrevious,0)
      return ()=>window.clearTimeout(pauseId)
    }
    const id=window.setInterval(tick,500)
    document.addEventListener('visibilitychange',tick)
    return ()=>{window.clearInterval(id);document.removeEventListener('visibilitychange',tick)}
  },[data.active.runningSince,blocked,legacy])
  useEffect(()=>()=>{void audio.current?.close()},[])
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key !== TIMER_KEY || dirty.current) return
      try { const next = parseTimer(event.newValue); current.current = next; setData(next); setNow(Date.now()); setError(''); setBlocked(false) }
      catch { setError('Timer data could not be read. It has not been changed.'); setBlocked(true) }
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  function apply(action: TimerAction) {
    if (blocked) return
    if(action.type==='start' && typeof AudioContext!=='undefined'){
      try{
        audio.current??=new AudioContext()
        void audio.current.resume().catch(()=>{})
      }catch{/* The visual countdown also works without sound. */}
    }
    let base = current.current
    if (!dirty.current) {
      try { base = parseTimer(localStorage.getItem(TIMER_KEY)) }
      catch { setError('Timer data could not be read. It has not been changed.'); setBlocked(true); return }
    }
    const next = transitionTimer(base, action)
    if(action.type==='finish'&&next===base){
      current.current=base
      setData(base)
      setNow(Date.now())
      return
    }
    current.current = next
    setData(next)
    setNow(Date.now())
    try { localStorage.setItem(TIMER_KEY, JSON.stringify(next)); dirty.current = false; setError('') }
    catch { dirty.current = true; setError('Timer changes are not saved. Keep this page open and try again.') }
  }
  return { data, phase, legacy, now, error, blocked, apply }
}
const Clock = createContext<ReturnType<typeof useClock> | null>(null)
export function ClockProvider({ children }: { children: ReactNode }) {
  const value = useClock()
  return <Clock.Provider value={value}>{children}</Clock.Provider>
}
export function ClockLabel() {
  const clock = useContext(Clock)
  if (!clock) return <>Timer</>
  const {data,legacy,phase}=clock
  if(legacy)return <>Save previous session</>
  if(data.active.startedAt===null)return <>{data.completed?'Timer · Focus complete':'Timer'}</>
  return <>{data.active.runningSince===null?'Paused':phase.block.rest?'Break':'Focus'} {countdown(phase.remaining)}</>
}
export function TimerControls() {
  const clock = useContext(Clock)
  if (!clock) return <ClockProvider><TimerControls /></ClockProvider>
  const {data,phase,legacy,now,error,blocked,apply}=clock
  const {active,sessions}=data
  const minutes=data.minutes??25, breaks=data.breaks??true
  const running=active.runningSince!==null
  const idle=active.startedAt===null
  const rest=phase.block.rest
  const count=(phase.blocks.length-1)/2
  const today=sessions.filter(s=>new Date(s.endedAt).toDateString()===new Date(now).toDateString())
    .reduce((sum,s)=>sum+s.elapsedMs,0)+(!idle&&!legacy?phase.focused:0)
  const act=(type:'start'|'end'|'pause'|'skip'|'reset')=>apply({type,now:Date.now()})
  const plan=(length:number,include=breaks)=>apply({type:'plan',minutes:length,breaks:include})
  const finished=data.completed&&idle
  return <section className="focus-session" aria-label="Focus sessions" data-rest={rest}>
    <div className="fs-head"><h2>Focus sessions</h2><span>Today · {Math.floor(today/minute)} min</span></div>
    {legacy?<div><p>Keep your previous study time in your history before starting a countdown.</p>
      <button className="button" disabled={blocked} onClick={()=>act('end')}>Save previous session</button></div>:<>
    {finished&&<div className="fs-complete" role="status">Session complete · {Math.round((sessions.at(-1)?.elapsedMs??0)/minute)} min of focus {error?'in this tab':'saved'}</div>}
    {idle?<div className="fs-setup">
      <div className="fs-stepper">
        <button aria-label="Decrease by 5 minutes" disabled={blocked||minutes===1} onClick={()=>plan(Math.max(1,minutes-5))}>−</button>
        <label><input key={minutes} aria-label="Session minutes" type="number" min={1} max={480} disabled={blocked} defaultValue={minutes}
          onBlur={e=>{const n=e.target.valueAsNumber;if(Number.isInteger(n)&&n>=1&&n<=480)plan(n);else e.target.value=String(minutes)}}
          onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/>minutes</label>
        <button aria-label="Increase by 5 minutes" disabled={blocked||minutes===480} onClick={()=>plan(Math.min(480,minutes+5))}>+</button>
      </div>
      <div className="fs-presets">{[15,25,45,60,90].map(n=><button key={n} disabled={blocked} aria-pressed={minutes===n} onClick={()=>plan(n)}>{n}</button>)}</div>
      <label className="fs-check"><input type="checkbox" checked={!breaks} disabled={blocked} onChange={()=>plan(minutes,!breaks)}/> Skip breaks</label>
      <div className="fs-plan">{minutes-count*5} min focus{count?' + '+count+' × 5 min break'+(count>1?'s':''):' · No breaks'}</div>
      <input className="fs-label" aria-label="Course or label" placeholder="What are you working on? (optional)" maxLength={120} value={active.label} disabled={blocked} onChange={e=>apply({type:'label',label:e.target.value})}/>
    </div>:<>
      <div className="fs-ring">
        <svg viewBox="0 0 200 200" aria-hidden="true">
          <circle cx="100" cy="100" r="94" stroke="var(--border-strong)"/>
          <circle cx="100" cy="100" r="94" pathLength="100" stroke="currentColor" strokeDasharray="100" strokeDashoffset={100*(1-phase.remaining/(phase.block.end-phase.block.start))}/>
        </svg>
        <div aria-live="polite">{running?(rest?'Break':'Focus'):'Paused'}</div>
        <strong role="timer">{countdown(phase.remaining)}</strong>
        <small>{rest?'Next · Focus':('Block '+(Math.floor(phase.index/2)+1)+' of '+(count+1))}</small>
      </div>
      <div className="fs-plan">{active.label&&<strong>{active.label} · </strong>}{countdown(phase.totalRemaining)} left in session</div>
    </>}
    <div className="fs-actions">
      <button className="fs-primary" disabled={blocked} onClick={()=>act(running?'pause':'start')}>{running?'Pause':idle?'Start focus session':'Resume'}</button>
      {!idle&&<>
        {rest&&<button disabled={blocked} onClick={()=>act('skip')}>Skip break</button>}
        <button disabled={blocked} onClick={()=>act('end')}>End session</button>
        <button disabled={blocked} onClick={()=>{if(window.confirm('Discard this session without saving it?'))act('reset')}}>Reset</button>
      </>}
    </div>
    </>}
    {error&&<div role="alert">{error} {!blocked&&<button onClick={()=>apply({type:'label',label:active.label})}>Retry save</button>}</div>}
    {!!sessions.length&&<details><summary>Recent sessions ({sessions.length})</summary>
      {sessions.slice(-5).reverse().map(s=><div className="fs-record" key={s.id}><span>{s.label||'Study'} · {new Date(s.endedAt).toLocaleDateString()}</span><strong>{formatElapsed(s.elapsedMs)}</strong></div>)}
    </details>}
  </section>
}
export function WithSessions({children}:{children:(sessions:import('../data/stopwatch').StudySession[])=>ReactNode}){
 return children(useContext(Clock)?.data.sessions??[])
}
