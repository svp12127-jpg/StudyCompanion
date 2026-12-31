import { TimerControls } from './Clock'
import {useEffect,useRef,useState} from 'react'

function noise(){return Math.random()*2-1}
export function StudyRoom(){
 const [sound,setSound]=useState('')
 const [scene,setScene]=useState(()=>{try{return localStorage.getItem('sc-scene')||'Twilight'}catch{return 'Twilight'}})
 const [notice,setNotice]=useState('')
 const audio=useRef<AudioContext|null>(null)
 useEffect(()=>()=>{void audio.current?.close()},[])
 function play(name:string){
  void audio.current?.close();audio.current=null;setSound('')
  if(name===sound)return
  try{
   const ctx=new AudioContext()
   audio.current=ctx
   const source=ctx.createBufferSource(), low=ctx.createBiquadFilter(),gain=ctx.createGain()
   const buffer=ctx.createBuffer(1,ctx.sampleRate*6,ctx.sampleRate)
   const samples=buffer.getChannelData(0)
   for(let i=0;i<samples.length;i++)samples[i]=noise()*(name==='Waves'?.55+.4*Math.sin(2*Math.PI*i/samples.length):1)
   source.buffer=buffer;source.loop=true;low.type='lowpass'
   low.frequency.value=name==='Rain'?3500:600
   gain.gain.value=.06
   source.connect(low).connect(gain).connect(ctx.destination);source.start()
   setSound(name)
  }catch{setNotice('Audio unavailable on this device.')}
 }
 return <section className="daily">
  <h2>Study room</h2>
  <div className="desk" data-scene={scene}>
   <svg viewBox="0 0 400 125" aria-hidden="true">
    <circle cx="296" cy="33" r="18" fill="#ffe3ae"/>
    <path fill="#46667a" d="M0 95L104 25 175 81 240 46 310 78 355 48 400 70V125H0Z"/>
    <path fill="#1b3545" d="M0 60L85 96 183 74 268 100 400 65V125H0Z"/>
    <path stroke="#142238" strokeWidth="6" d="M80 0V115M320 0V115M0 54H400"/>
    <path fill="#805444" d="M0 109H400V125H0Z"/>
    <path fill="#ebc98f" d="M45 80H72L69 109H48Z"/><path d="M71 84Q90 85 70 99" fill="none" stroke="#ebc98f" strokeWidth="4"/>
    <path fill="#fff0da" d="M130 102Q158 91 192 101Q218 90 252 101L260 113H121Z"/>
   </svg>
  </div>
  <div className="focus-actions">
   <label>View <select value={scene} onChange={e=>{setScene(e.target.value);try{localStorage.setItem('sc-scene',e.target.value)}catch{setNotice('Scene available for this visit only.')}}}><option>Twilight</option><option>Sunrise</option><option>Night</option></select></label>
   {['Rain','Waves'].map(n=><button className="button" key={n} aria-pressed={sound===n} onClick={()=>play(n)}>{sound===n?'Stop ':''}{n}</button>)}
  </div>
  <TimerControls/>
  {notice && <p>{notice}</p>}
  <details><summary>Two quick games</summary><Lights/><NumberGame/></details>
 </section>
}
function Lights(){
 const [board,setBoard]=useState(186)
 function flip(i:number){
  let next=board
  for(let j=0;j<9;j++)if(Math.abs(i%3-j%3)+Math.abs(Math.floor(i/3)-Math.floor(j/3))<=1)next^=1<<j
  setBoard(next)
 }
 return <div><h3>Lights out</h3><p>Turn all lights off. Each tap flips its neighbours too.</p>
 <div style={{display:'grid',gridTemplateColumns:'repeat(3,48px)'}}>{Array.from({length:9},(_,i)=><button className="button" key={i} aria-label={'Light '+(i+1)} aria-pressed={!!(board&(1<<i))} onClick={()=>flip(i)}>{board&(1<<i)?'☀':'·'}</button>)}</div>
 {!board&&<p>All clear!</p>}<button className="button" onClick={()=>setBoard(1+Math.floor(Math.random()*511))}>New board</button></div>
}
function NumberGame(){
 const [goal,setGoal]=useState(()=>1+Math.floor(Math.random()*100))
 const [hint,setHint]=useState('')
 return <form onSubmit={e=>{e.preventDefault();const v=Number(new FormData(e.currentTarget).get('guess'));setHint(v===goal?'You found it!':v<goal?'Higher than '+v:'Lower than '+v)}}>
 <h3>Hidden number</h3><input type="number" required name="guess" min={1} max={100} aria-label="Guess from 1 to 100" placeholder="1–100"/>
 <button className="button">Guess</button><button type="reset" className="button" onClick={()=>{setHint('');setGoal(1+Math.floor(Math.random()*100))}}>New number</button><p role="status">{hint}</p></form>
}
