import type {PersistedStudyState} from '../data/storage'

export function ExamPlan({data,today,open}:{data:PersistedStudyState,today:number,open:(course:string,section:string)=>void}){
 const exams=data.courses.map(course=>({course,date:Date.parse(data.plan?.exams[course.id]??'')/86400000}))
 .filter(x=>x.date>=today).sort((a,b)=>a.date-b.date)
 if(!exams.length)return null
 return <details className="exam-plan"><summary>Your next seven days · {exams[0].course.name} first</summary>
 {exams.map(({course,date})=>{
   const parts=data.sections.filter(s=>s.courseId===course.id)
   const weak=data.weakConcepts.filter(w=>w.courseId===course.id&&!w.resolved).sort((a,b)=>b.mistakeCount-a.mistakeCount)
   const queue=data.lectures.filter(l=>l.courseId===course.id).flatMap(l=>{
    const sections=parts.filter(s=>s.lectureId===l.id)
    const issue=weak.find(w=>sections.some(s=>s.id===w.sectionId))
    const part=sections.find(s=>s.id===issue?.sectionId)??sections.find(s=>!s.completed)??sections[0]
    return part?[{id:part.id,topic:issue?.concept??l.title,weight:issue?10+issue.mistakeCount:part.completed?0:1}]:[]
   }).sort((a,b)=>b.weight-a.weight)
   return <section key={course.id}><h3>{course.name}</h3>
    {!queue.length?<p>Add lectures to create a plan for this course.</p>:
     Array.from({length:Math.min(7,date-today+1)},(_,i)=>{
       const task=queue[i%queue.length]
       const left=date-today-i
       const label=left===0?'Quick recall':left===1?'Review mistakes':i>=queue.length?'Try a practice question':task.weight>1?'Retry a weak topic':task.weight?'Study':'Recall without notes'
       const when=i===0?'Today':new Date((today+i)*86400000).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'})
       return <button key={i} onClick={()=>open(course.id,task.id)}><span>{when}</span>{label} · {task.topic}</button>
     })}
   </section>
 })}
 </details>
}
