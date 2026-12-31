import {makeLoop} from '../data/loops'
import {soundLevel,soundNames,useSoundPrefs,type SoundName} from '../data/soundPrefs'
import { CalmVideos } from './CalmVideos'
import {useEffect,useRef,useState,type PointerEvent} from 'react'

function LocalPlayer({video=false}:{video?:boolean}){
 const [tracks,setTracks]=useState<File[]>([])
 const [index,setIndex]=useState(0)
 const player=useRef<HTMLMediaElement|null>(null)
 const file=tracks[index]
 useEffect(()=>{
  const media=player.current
  if(!file||!media)return
  const url=URL.createObjectURL(file)
  media.src=url
  return ()=>{media.pause();media.removeAttribute('src');URL.revokeObjectURL(url)}
 },[file])
 return <div className="br-local">
 <label className="button">{video?'Choose videos':'Choose music'}
 <input type="file" multiple accept={video?'video/*':'audio/*'} onChange={e=>{
   if(e.target.files?.length){setTracks(Array.from(e.target.files));setIndex(0)}
   e.target.value=''
 }}/></label>
 <small>Plays from your device. Files stay local.</small>
 {tracks.length>0&&<>
 <select aria-label="Playlist" value={index} onChange={e=>setIndex(Number(e.target.value))}>
  {tracks.map((f,i)=><option key={i} value={i}>{f.name}</option>)}
 </select>
 {video?<video controls playsInline ref={el=>{player.current=el}}/>:<audio controls ref={el=>{player.current=el}}/>}
 </>}
 </div>
}

function Landscape({night}:{night:boolean}){
 return <svg className="br-scene" viewBox="0 0 640 310" role="img" aria-label={night?'Moon over the mountains':'Sunset over a lake'}>
 <defs>
 <linearGradient id="br-sky" x2="0" y2="1"><stop stopColor={night?'#101c38':'#6b609e'}/><stop offset="1" stopColor={night?'#5ab7af':'#ffb389'}/></linearGradient>
 <linearGradient id="br-water" x2="0" y2="1"><stop stopColor={night?'#336077':'#cc827c'}/><stop offset="1" stopColor="#162d48"/></linearGradient>
 </defs>
 <rect width="640" height="210" fill="url(#br-sky)"/>
 {night&&Array.from({length:72},(_,i)=><circle key={i} cx={i*73%640} cy={i*i*37%135} r={i%3===0?1.3:.65} fill="#eef7fe"/>)}
 <circle cx="410" cy={night?86:134} r="42" fill={night?'#ddf5ff':'#ffe3a7'}/>
 <g className="br-cloud" fill="#fff" opacity=".21">
 <path d="M18 93Q40 74 70 79Q98 48 126 79Q167 72 194 93Z"/>
 <path d="M443 57Q488 17 530 50Q562 43 590 57Z"/>
 </g>
 <path fill="#505475" d="M0 164L120 99 157 135 188 113 308 180 352 154 400 171 530 100 640 164V214H0Z"/>
 <path fill="#223956" d="M0 128L69 151 172 154 290 192 379 196 490 159 542 172 640 125V213H0Z"/>
 <rect y="206" width="640" height="104" fill="url(#br-water)"/>
 <g stroke={night?'#ade6dd':'#ffdcac'} strokeWidth="2" strokeLinecap="round">
 {Array.from({length:22},(_,i)=><path key={i} className="br-glint" style={{animationDelay:-i*.29+'s'}} d={'M'+(399+Math.sin(i*11)*i*2)+' '+(209+i*4)+'h'+(12+i*1.6)}/>)}
 </g>
 <path fill="#11253a" d="M0 260Q138 264 233 310H0ZM640 275L470 310H640Z"/>
 </svg>
}
export function Watch(){
 const [night,setNight]=useState(false)
 const [playing,setPlaying]=useState(false)
 return <section className="br-panel">
 <div className="br-buttons">
  <a className="button br-launch br-watch" href="https://www.youtube.com/" target="_blank" rel="noopener noreferrer">Open YouTube ↗</a>
 </div>
 <CalmVideos/>
 <div className={playing?'br-playing':''}><Landscape night={night}/></div>
 <div className="br-buttons"><button className="button" onClick={()=>setPlaying(!playing)}>{playing?'Pause scene':'Play scene'}</button>
 <button className="button" onClick={()=>setNight(!night)}>{night?'Sunset lake':'Moonlit peaks'}</button></div>
 <LocalPlayer video/>
 </section>
}
export function Rest(){
 const [night,setNight]=useState(true)
 const dialog=useRef<HTMLDialogElement>(null)
 return <section className="br-panel">
 <Landscape night={night}/>
 <div className="br-buttons"><button className="button" onClick={()=>setNight(!night)}>Change light</button>
 <button className="button" onClick={()=>dialog.current?.showModal()}>Hide distractions</button></div>
 <dialog className="br-rest" ref={dialog}><Landscape night={night}/><button className="button" onClick={()=>dialog.current?.close()}>Return</button></dialog>
 </section>
}
type SoundAudio = {ctx: AudioContext, gain: GainNode, source: AudioBufferSourceNode}
function fadeGain(audio: SoundAudio, target: number, duration: number) {
  const now = audio.ctx.currentTime; const param = audio.gain.gain
  param.cancelScheduledValues(now); param.setValueAtTime(param.value, now); param.linearRampToValueAtTime(target, now + duration)
}
function fadeStop(audio: SoundAudio) {
  try { fadeGain(audio, 0, 0.8); audio.source.stop(audio.ctx.currentTime + 0.85) } catch { /* Already stopped. */ }
  window.setTimeout(() => { void audio.ctx.close().catch(() => {}) }, 1000)
}
export function Music(){
  const [track, setTrack] = useState<SoundName | ''>('')
  const {prefs,change:update,saveError}=useSoundPrefs()
  const [error, setError] = useState('')
  const audio = useRef<SoundAudio | null>(null)
  useEffect(() => () => { if (audio.current) { fadeStop(audio.current); audio.current = null } }, [])
  function stop() { const current = audio.current; audio.current = null; if (current) fadeStop(current) }
  const level=track?soundLevel(prefs[track]):0
  const lastTrack=useRef<SoundName|''>('')
  useEffect(()=>{
    if(track===lastTrack.current && audio.current)fadeGain(audio.current,level,0.25)
    lastTrack.current=track
  },[track,level])
  function play(name: SoundName) {
    stop(); setError('')
    if (track === name) { setTrack(''); return }
    let ctx: AudioContext | null = null
    try {
      ctx = new AudioContext()
      const gain = ctx.createGain(); gain.gain.value = 0
      const source = makeLoop(ctx, name); source.connect(gain).connect(ctx.destination)
      const current = {ctx, gain, source}; audio.current = current
      source.start(); fadeGain(current, soundLevel(prefs[name]), 1)
      setTrack(name)
      void ctx.resume().catch(() => { if (audio.current === current) { stop(); setTrack(''); setError('Sound unavailable. Try a local audio file.') } })
    } catch { if (ctx) void ctx.close().catch(() => {}); audio.current = null; setTrack(''); setError('Sound unavailable. Try a local audio file.') }
  }
  return <section className="br-panel">
    <div className="br-buttons"><a className="button br-launch br-music" href="spotify:home">Open Spotify app</a> <a className="br-web" href="https://open.spotify.com/" target="_blank" rel="noopener noreferrer">Web player ↗</a></div>
    <p>Choose a sound. Nothing plays automatically.</p>
    {soundNames.map(name => <div className="br-buttons" key={name}>
      <button className="button" type="button" aria-pressed={track === name} onClick={() => play(name)}>{track === name ? 'Stop ' : 'Play '}{name}</button>
      <label>{name} volume <input type="range" min="0" max="100" step="1" value={prefs[name].volume} onChange={e => update(name, {volume: Number(e.target.value)})} /> {prefs[name].volume}%</label>
      <button type="button" aria-pressed={prefs[name].muted} onClick={() => update(name, {muted: !prefs[name].muted})}>{prefs[name].muted ? 'Unmute' : 'Mute'} {name}</button>
    </div>)}
    {(error||saveError) && <p role="alert">{error||saveError}</p>}
    <LocalPlayer />
  </section>
}

type Stroke={ink:string,size:number,points:string}
export function Creative(){
 const [ink,setInk]=useState('#23585d')
 const [size,setSize]=useState(6)
 const svg=useRef<SVGSVGElement>(null)
 const [lines,setLines]=useState<Stroke[]>([])
 const [redo,setRedo]=useState<Stroke[]>([])
 const [paper,setPaper]=useState('#fff5dc')
 const drawing=useRef<number|null>(null)
 function point(e:PointerEvent<SVGSVGElement>){
  const box=e.currentTarget.getBoundingClientRect()
  return Math.round((e.clientX-box.left)*720/box.width)+','+Math.round((e.clientY-box.top)*400/box.height)
 }
 function save(){
  if(!svg.current)return
  const link=document.createElement('a')
  const image=svg.current.cloneNode(true) as SVGSVGElement
  image.setAttribute('xmlns','http://www.w3.org/2000/svg')
  const url=URL.createObjectURL(new Blob([image.outerHTML],{type:'image/svg+xml'}))
  link.href=url;link.download='sketch.svg';link.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
 }
 return <section className="br-panel">
 <div className="br-buttons">
  <a className="button br-launch br-creative" href="https://www.pinterest.com/" target="_blank" rel="noopener noreferrer">Open Pinterest ↗</a>
 </div>
 <div className="br-buttons">
 <label>Ink <input type="color" value={ink} onChange={e=>setInk(e.target.value)}/></label>
 <label>Paper <input type="color" value={paper} onChange={e=>setPaper(e.target.value)}/></label>
 <label>Brush <input type="range" min="1" max="38" value={size} onChange={e=>setSize(+e.target.value)}/></label>
 </div>
 <svg ref={svg} className="br-sketch" aria-label="Drawing pad" viewBox="0 0 720 400"
 onPointerDown={e=>{
  if(!e.isPrimary||e.button!==0)return
  drawing.current=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId)
  const xy=point(e)
  setLines(prev=>[...prev,{ink,size,points:xy+' '+xy}]);setRedo([])
 }}
 onPointerMove={e=>{
  if(drawing.current!==e.pointerId)return
  const xy=point(e)
  setLines(prev=>{const line=prev.at(-1);return line?[...prev.slice(0,-1),{...line,points:line.points+' '+xy}]:prev})
 }}
 onLostPointerCapture={()=>{drawing.current=null}}>
 <rect width="720" height="400" fill={paper}/>
 {lines.map((line,i)=><polyline key={i} stroke={line.ink} strokeWidth={line.size} points={line.points} fill="none" strokeLinejoin="round" strokeLinecap="round"/>)}
 </svg>
 <div className="br-buttons">
 <button className="button" disabled={!lines.length} onClick={()=>{setRedo([...redo,lines.at(-1)!]);setLines(lines.slice(0,-1))}}>Undo</button>
 <button className="button" disabled={!redo.length} onClick={()=>{setLines([...lines,redo.at(-1)!]);setRedo(redo.slice(0,-1))}}>Redo</button>
 <button className="button" disabled={!lines.length} onClick={()=>{setRedo([...lines].reverse());setLines([])}}>Clear canvas</button>
 <button className="button" onClick={save}>Save drawing</button></div>
 <small>Download your drawing before leaving the Break Room.</small>
 </section>
}
const cards=[
 ['Which animal has three hearts?','Octopus','Dolphin',0,'Two hearts pump blood through the gills.'],
 ['Would you rather…','Explore the deep sea','Walk on the Moon',-1,'What would you bring back?'],
 ['Which is a botanical berry?','Strawberry','Banana',1,'A banana develops from a single ovary.'],
 ['Would you rather…','Speak to birds','Understand whales',-1,'What would you ask them first?'],
 ['Which has a longer rotation period?','Earth','Venus',1,'Venus takes about 243 Earth days to turn once.'],
 ['Would you rather…','Always find a quiet seat','Always catch the bus',-1,'Which one would change your day more?'],
 ['How many edges does a cube have?','12','8',0,'It has 4 around each end and 4 joining them.'],
 ['Would you rather…','Have a library in a tree','Have a cinema on a boat',-1,'Who gets the first invitation?']
] as const
export function RandomFun(){
 const [index,setIndex]=useState(0)
 const [pick,setPick]=useState<number>()
 const [question,a,b,answer,detail]=cards[index]
 return <section className="br-panel" aria-live="polite">
 <h2>{question}</h2>
 <div className="br-buttons">{[a,b].map((v,i)=><button className="button" key={v} aria-pressed={pick===i} onClick={()=>setPick(i)}>{v}</button>)}</div>
 {pick!==undefined && <p>{answer===-1?'':pick===answer?'Correct! ':'Answer — '+[a,b][answer]+'. '}{detail}</p>}
 <button className="button" onClick={()=>{setPick(undefined);setIndex((index+1+Math.floor(Math.random()*(cards.length-1)))%cards.length)}}>Shuffle question</button>
 </section>
}
