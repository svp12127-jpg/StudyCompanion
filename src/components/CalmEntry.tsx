import {CalmPlan} from './CalmPlan'
import { useEffect, useState } from 'react'
import { CalmVideos } from './CalmVideos'
import './calm-entry.css'
type Screen = 'home' | 'breathing' | 'person' | 'videos'
export function CalmEntry({ more }: { more: () => void }) {
  const [screen, setScreen] = useState<Screen>('breathing')
  const [phase, setPhase] = useState<'in' | 'out'>('in')
  const [pace,setPace]=useState(10)
  const [audio, setAudio] = useState(false)
  useEffect(() => {
    if (screen !== 'breathing') return
    const timer = window.setTimeout(() => setPhase(phase === 'in' ? 'out' : 'in'), pace*(phase==='in'?400:600))
    return () => window.clearTimeout(timer)
  }, [screen,phase,pace])
  useEffect(() => {
    if (screen !== 'breathing' || !audio || !('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const cue = new SpeechSynthesisUtterance(phase === 'in' ? 'Breathe in' : 'Breathe out')
    cue.volume = 0.2; cue.rate = 0.8; window.speechSynthesis.speak(cue)
    return () => window.speechSynthesis.cancel()
  }, [screen, phase, audio])
  function stop() { setScreen('home'); setAudio(false); setPhase('in') }
  return <section className="calm-entry">

    {screen === 'breathing' && <>
      <div key={pace} style={{animationDuration:pace+'s'}} className={'calm-orb breathing ' + phase} aria-hidden="true" />
      <h2 aria-live="polite">{phase === 'in' ? 'Breathe in' : 'Breathe out'}</h2>
      <label>Pace <select value={pace} onChange={e=>{setPhase('in');setPace(+e.target.value)}}><option value={8}>8 seconds</option><option value={10}>10 seconds</option><option value={12}>12 seconds</option></select></label>
      <p>Only if comfortable. Stop if this feels worse.</p>
      <div className="calm-actions"><button className="calm-primary" onClick={stop}>Stop</button><button onClick={() => setAudio(!audio)}>{audio ? 'Audio off' : 'Audio on'}</button></div>
    </>}
    {(screen==='breathing'||screen==='home')&&<>
      {screen==='home'&&<><div className="calm-orb" aria-hidden="true"/><h2>You can pause here</h2><p>There is nothing you need to do right now.</p></>}
      <div className="calm-actions">
        {screen==='home'&&<button className="calm-primary" onClick={() => { setPhase('in'); setScreen('breathing') }}>Breathe with me</button>}
        <button onClick={() => {stop();setScreen('person')}}>Show someone</button>
        <button onClick={() => {stop();setScreen('videos')}}>Guided videos</button>
        <button onClick={more}>More support</button>
      </div>
      <CalmPlan/>
      <details><summary>Emergency help</summary><p>For immediate danger, severe trouble breathing, chest pressure or fainting, seek emergency help now. This app cannot call for you.</p></details>
    </>}
    {screen === 'person'  && <><h2>Please stay with me</h2><p className="calm-message">I feel overwhelmed. Could you sit with me and help me find support?</p><button onClick={stop}>Back</button></>}
    {screen === 'videos' && <><button onClick={stop}>Back</button><h2>Guided videos</h2><CalmVideos /></>}
  </section>
}