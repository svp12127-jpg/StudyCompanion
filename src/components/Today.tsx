import {useState} from 'react'
import {WithSessions} from './Clock'
import type {PersistedStudyState} from '../data/storage'

type Props={data:PersistedStudyState,open:(id:string,section:string)=>void}
export function Today(props:Props){
 return <WithSessions>{sessions=><Overview {...props} sessions={sessions}/>}</WithSessions>
}
function Overview({data,open,sessions}:Props&{sessions:import('../data/stopwatch').StudySession[]}){
 const [search,find]=useState('')
 const [show,setShow]=useState(false)
 const days=Array.from({length:7},(_,i)=>{
  const date=new Date();date.setDate(date.getDate()-6+i)
  const minutes=Math.round(sessions.reduce((sum,s)=>sum+(new Date(s.endedAt).toDateString()===date.toDateString()?s.elapsedMs:0),0)/60000)
  return {label:date.toLocaleDateString('en',{weekday:'short'}),minutes}
 })
 const max=Math.max(1,...days.map(d=>d.minutes))
 const byId=new Map(data.sections.map(s=>[s.id,s]))
 const mistakes=data.weakConcepts.filter(w=>byId.has(w.sectionId)&&(!w.resolved||show)).sort((a,b)=>b.mistakeCount-a.mistakeCount)
 const hits=search.trim()?Object.entries(data.tutorThreads).flatMap(([key,messages])=>{
   const s=byId.get(key.split('::')[0])
   return !s?[]:messages.filter(m=>m.content.toLowerCase().includes(search.toLowerCase().trim())).map(m=>({s,m}))
 }).sort((a,b)=>b.m.timestamp-a.m.timestamp).slice(0,12):[]
 const last=byId.get(data.lastLecture??'')
 const name=(id:string)=>data.courses.find(c=>c.id===id)?.name
 return <section className="today">
  <div className="week">
   <div><small>LAST 7 DAYS</small><h2>{days.reduce((n,d)=>n+d.minutes,0)} min</h2><p>Completed timer sessions</p>
    {last&&<button className="button" onClick={()=>open(last.courseId,last.id)}>Resume {name(last.courseId)} →</button>}
   </div>
   <div className="bars">{days.map(d=><div key={d.label}><small>{d.minutes}</small><i style={{height:Math.max(3,56*d.minutes/max)}}/><small>{d.label}</small></div>)}</div>
  </div>
  <input type="search" aria-label="Search all study chats" placeholder="Search all study chats…" value={search} onChange={e=>find(e.target.value)}/>
  {search.trim()&&!hits.length&&<p>No matching messages.</p>}
  {hits.map(({s,m})=><button className="hit" key={s.id+m.id} onClick={()=>open(s.courseId,s.id)}><strong>{name(s.courseId)} · {s.title}</strong><br/>{m.content.slice(0,150)}</button>)}
  <details><summary>Mistake notebook · {data.weakConcepts.filter(w=>!w.resolved).length} to revisit</summary>
   <label><input type="checkbox" checked={show} onChange={e=>setShow(e.target.checked)}/> Include resolved topics</label>
   {!mistakes.length&&<p>Concepts from checked practice attempts will appear here.</p>}
   {mistakes.map(w=><article key={w.id}><small>{name(w.courseId)} · {w.resolved?'Resolved':w.mistakeCount+' mistakes'}</small><h3>{w.concept}</h3>
   {w.examples?.slice(-3).map((x,i)=><p key={i}>{x}</p>)}
   <button className="button" onClick={()=>open(w.courseId,w.sectionId)}>Review lecture →</button></article>)}
  </details>
 </section>
}
