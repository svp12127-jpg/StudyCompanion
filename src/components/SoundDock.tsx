import {useEffect,useRef,useState} from 'react'
import {makeLoop} from '../data/loops'
import {soundLevel,soundNames,useSoundPrefs,type SoundName} from '../data/soundPrefs'

export function SoundDock({quiet}:{quiet:boolean}){
 const {prefs,change,saveError}=useSoundPrefs()
 const engine=useRef<AudioContext|null>(null)
 const playing=useRef(new Map<SoundName,{source:AudioBufferSourceNode,gain:GainNode}>())
 const [tracks,list]=useState<SoundName[]>([])
 const [error,notify]=useState('')
 const [deadline,setDeadline]=useState(0)
 const [due,remind]=useState(false)
 useEffect(()=>{
  if(!deadline)return
  const timer=setTimeout(()=>{remind(true);setDeadline(0)},Math.max(0,deadline-Date.now()))
  return ()=>clearTimeout(timer)
 },[deadline])
 useEffect(()=>()=>{void engine.current?.close()},[])
 useEffect(()=>{
   for(const [name,{gain}] of playing.current)gain.gain.setTargetAtTime(soundLevel(prefs[name]),gain.context.currentTime,.08)
 },[prefs])
 function toggle(name:SoundName){
  const map=playing.current
  try{
   notify('')
   const old=map.get(name)
   if(old){
    old.gain.gain.setTargetAtTime(0,old.gain.context.currentTime,.04)
    old.source.stop(old.gain.context.currentTime+.25)
    map.delete(name)
   }else{
    const ctx=engine.current??=new AudioContext()
    void ctx.resume().catch(()=>notify('Audio blocked. Check browser sound permissions.'))
    const source=makeLoop(ctx,name),gain=ctx.createGain()
    gain.gain.value=0
    source.connect(gain).connect(ctx.destination)
    gain.gain.setTargetAtTime(soundLevel(prefs[name]),ctx.currentTime,.2)
    source.start()
    map.set(name,{source,gain})
   }
   list([...map.keys()])
  }catch{notify('Audio could not start on this device.')}
 }
 return <aside className="sound-dock">
  {due&&!quiet&&<button className="button" onClick={()=>remind(false)}>Time for a break? · Dismiss</button>}
  <details><summary>♫ {tracks.length?tracks.join(' + '):'Mix'}</summary>
   <strong>Background mix</strong><p>Layer sounds while you study. Audio stays on across views.</p>
   {soundNames.map(name=><div className="mix-line" key={name}>
    <button className="button" aria-pressed={tracks.includes(name)} onClick={()=>toggle(name)}>{tracks.includes(name)?'Stop ':'Play '}{name}</button>
    <input type="range" aria-label={'Mix '+name} value={prefs[name].volume} onChange={e=>change(name,{volume:+e.target.value,muted:false})}/>
    <button onClick={()=>change(name,{muted:!prefs[name].muted})}>{prefs[name].muted?'Unmute':prefs[name].volume+'%'}</button>
   </div>)}
   {!!tracks.length&&<button className="button" onClick={()=>tracks.forEach(toggle)}>Stop all</button>}
   {(saveError||error)&&<p role="alert">{error||saveError}</p>}
   {!quiet&&<div><p>Optional break reminder</p>{deadline?<button className="button" onClick={()=>setDeadline(0)}>Cancel · {new Date(deadline).toLocaleTimeString()}</button>:[15,25,50].map(n=><button className="button" key={n} onClick={()=>{setDeadline(Date.now()+60000*n);remind(false)}}>{n} min</button>)}</div>}
  </details>
 </aside>
}
