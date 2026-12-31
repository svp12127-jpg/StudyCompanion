import {ExamPlan} from './ExamPlan'
import {useEffect,useState} from 'react'
import type {PersistedStudyState} from '../data/storage'
import type {WeakConcept} from '../types'

export type Plan={goal:number,exams:Record<string,string>}
function day(t:number){
 const d=new Date(t)
 return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000
}
function due(w:WeakConcept){
 return day(w.lastSeenAt)+(w.mistakeCount>=3?0:w.mistakeCount===2?1:3)+(w.successfulRetries??0)*2
}
export function Planner({data,save,open}:{data:PersistedStudyState,save:(p:Plan)=>void,open:(course:string,section:string)=>void}){
 const [today,setToday]=useState(()=>day(Date.now()))
 useEffect(()=>{const id=setInterval(()=>setToday(day(Date.now())),60000);return ()=>clearInterval(id)},[])
 const plan=data.plan??{exams:{},goal:3}
 const days=new Map<number,number>()
 const count=(t:number)=>days.set(day(t),(days.get(day(t))??0)+1)
 for(const a of data.attempts)for(const s of a.steps)count(s.timestamp)
 for(const thread of Object.values(data.tutorThreads))for(const m of thread)if(m.role==='user')count(m.timestamp)
 let streak=0
 for(let d=days.has(today)?today:today-1;days.has(d);d--)streak++
 const remaining=(id:string)=>Date.parse(plan.exams[id])/86400000-today
 const soon=data.courses.filter(c=>remaining(c.id)>=0).sort((a,b)=>remaining(a.id)-remaining(b.id))
 const weak=data.weakConcepts.filter(w=>!w.resolved).sort((a,b)=>due(a)-due(b))
 const urgent=weak.find(w=>due(w)<=today)
 const next=data.sections.find(s=>s.id===urgent?.sectionId)??data.sections.find(s=>s.courseId===soon[0]?.id&&!s.completed)??data.sections.find(s=>!s.completed)
 const title=data.lectures.find(l=>l.id===next?.lectureId)?.title??next?.title
 if(!data.courses.length)return null
 return <section className="daily">
  <div className="focus-actions"><strong>Today · {days.get(today)??0}/{plan.goal} study actions</strong>
   <span>{streak} day streak</span>
   {soon[0] && <span>{soon[0].name} · {remaining(soon[0].id)||'Today'}{remaining(soon[0].id)===1?' day until exam':remaining(soon[0].id)?' days until exam':''}</span>}
  </div>
  {next && <button className="button" onClick={()=>open(next.courseId,next.id)}>{urgent?'Review '+urgent.concept:'Study '+title} →</button>}
  <ExamPlan data={data} today={today} open={open}/>
  <details><summary>Daily goal, exams & revision</summary>
   <label>Questions asked or answers submitted per day <input type="number" min="1" max="100" value={plan.goal} onChange={e=>save({...plan,goal:Math.min(100,Math.max(1,Number(e.target.value)))})}/></label>
   {data.courses.map(c=><label key={c.id}>{c.name} exam <input type="date" value={plan.exams[c.id]??''} onChange={e=>save({...plan,exams:{...plan.exams,[c.id]:e.target.value}})}/> {remaining(c.id)>=0 && remaining(c.id)+' days left'}</label>)}
   {weak.map(w=><button className="button" key={w.id} onClick={()=>open(w.courseId,w.sectionId)}>{w.concept} · {due(w)<=today?'Due now':'Review in '+(due(w)-today)+' days'}</button>)}
   {!weak.length && <p>No weak concepts awaiting review.</p>}
  </details>
 </section>
}
