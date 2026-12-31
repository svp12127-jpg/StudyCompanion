import {useState} from 'react'
export function CalmPlan(){
 const [note,write]=useState('')
 const [who,choose]=useState('')
 const [step,pick]=useState('Feel my feet against the floor')
 const [feedback,rate]=useState('')
 return <details className="calm-plan">
  <summary>My exam plan & private notes</summary>
  <p>Only here until you leave this screen. Nothing is sent to chat.</p>
  <label>What helps me start?
   <select value={step} onChange={e=>pick(e.target.value)}>{['Feel my feet against the floor','Look for a familiar question','Raise my hand for help','Pause and listen to one sound'].map(item=><option key={item}>{item}</option>)}</select>
  </label>
  <label>Who can I ask for help?<input value={who} autoComplete="off" onChange={e=>choose(e.target.value)} placeholder="A trusted adult or invigilator"/></label>
  <p>{step}. If I feel overwhelmed, I can tell {who.trim()||'the invigilator'}, “I’m feeling unwell. Can you help me?”</p>
  <label>What’s on my mind?<textarea autoComplete="off" rows={3} value={note} onChange={e=>write(e.target.value)}/></label>
  <button onClick={()=>write('')}>Clear note</button>
  <p>Did the exercise help?</p>
  {['A little','Still intense'].map(x=><button key={x} aria-pressed={feedback===x} onClick={()=>rate(x)}>{x}</button>)}
  <p role="status">{feedback==='Still intense'?'Stop the exercise. Ask someone nearby to stay with you. If you need urgent medical help, call local emergency services.':feedback?'Take your time. You can stay here without doing another exercise.':''}</p>
 </details>
}
