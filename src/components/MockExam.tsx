import {useEffect,useState} from 'react'
import type {PracticeQuestion} from '../types'
export function MockExam({questions}:{questions:PracticeQuestion[]}){
 const [end]=useState(()=>Date.now()+1800000)
 const [left,setLeft]=useState(1800)
 const [answers,setAnswers]=useState<Record<string,string>>({})
 const [marks,setMarks]=useState<Record<string,number>>({})
 const done=left===0
 useEffect(()=>{
  if(done)return
  const id=setInterval(()=>setLeft(Math.max(0,Math.ceil((end-Date.now())/1000))),500)
  return ()=>clearInterval(id)
 },[end,done])
 const total=questions.reduce((n,q)=>n+q.marks,0)
 return <section>
 <h3>{done?'Self-review · '+Object.values(marks).reduce((a,b)=>a+b,0)+' / '+total+' marks':Math.floor(left/60)+':'+String(left%60).padStart(2,'0')+' remaining'}</h3>
 <p>{done?'Compare your answers with the reference solutions and enter your marks.':'Answers stay in this session. Leaving or starting over clears them.'}</p>
 {questions.map((q,i)=><div className="sw-question-card" key={q.id}>
  <p>{i+1}. {q.prompt} ({q.marks} marks)</p>
  <textarea className="sw-textarea" aria-label={'Answer '+(i+1)} readOnly={done} value={answers[q.id]??''} onChange={e=>setAnswers({...answers,[q.id]:e.target.value})}/>
  {done&&<><p>{q.solution}</p><label>Marks <input type="number" min={0} max={q.marks} value={marks[q.id]??0} onChange={e=>setMarks({...marks,[q.id]:Math.min(q.marks,Math.max(0,Number(e.target.value)))})}/></label></>}
 </div>)}
 {!done&&<button className="button button-primary" onClick={()=>setLeft(0)}>Finish and review</button>}
 </section>
}
