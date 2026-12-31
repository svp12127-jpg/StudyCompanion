import {CalmEntry} from './CalmEntry'
import {useState} from 'react'
import {CalmVideos} from './CalmVideos'

const routes=[
 {name:'I feel panicky',steps:[
  ['Find one steady thing','Let your eyes rest on something nearby. A desk, a door, the edge of this screen. What colour is it?'],
  ['Feel the support beneath you','Notice where the chair meets your back, or where your feet meet the floor. Stay there as long as you like.'],
  ['Listen for one sound','Maybe a fan, a voice or the rustle of paper. Let it come and go. There’s nothing you have to get right.']]},
 {name:'I keep expecting to fail',steps:[
  ['What’s the scary prediction?','Try putting “I’m having the thought that…” before it. You can keep this in your head.'],
  ['What do you actually know?','Maybe you got stuck on one question. What does that tell you about that question? What’s still unknown about the rest of the paper?'],
  ['What would you say to a friend?','Try a sentence you believe. “I’m scared I’ll blank. If I do, I can pause and look for one familiar word.”']]},
 {name:'I’m blanking in the exam',steps:[
  ['Let the whole paper wait','If you feel unwell, raise your hand now. Otherwise, look at just one question. Find the word that tells you what to do, like “define” or “compare”.'],
  ['Start with a fragment','On permitted paper, jot down one related word, formula or example. It can be incomplete.'],
  ['Choose where to go next','If the rules allow, mark this question to revisit and move to a familiar one. If you’re still struggling, tell the invigilator.']]},
 {name:'I’m preparing for an exam',steps:[
  ['Pick a person before exam day','Who could you tell today? Try “My exam fear gets intense. Can you help me talk to a counsellor before the next paper?”'],
  ['Make a plan for the room','Ask your exam office in advance what support is available if you feel unwell. Practise saying “I need help” or raising your hand.'],
  ['Rehearse a small start','When ready, try one familiar question without a timer. On another day, try a short timed section if manageable. Plan a break afterwards.']]},
 {name:'Try gentle breathing',steps:[
  ['Let your breath stay easy','Only if comfortable, breathe in gently through your nose, then out through your mouth. No holding or forcing. Stop if dizzy, breathless or more anxious.']]}
]
export function ExamSupport() {
  const [more, setMore] = useState(false)
  return more ? <><button type="button" onClick={() => setMore(false)}>Back to calm space</button><DetailedExamSupport /></> : <CalmEntry more={() => setMore(true)} />
}
function DetailedExamSupport(){
 const [route,choose]=useState(0)
 const [step,move]=useState(0)
 const [mode,show]=useState<'guide'|'help'|'check'|'rest'>('guide')
 const [videos,watch]=useState(false)
 const current=routes[route]
 const [title,body]=current.steps[step]
 function start(i:number){choose(i);move(0);show('guide');watch(false)}
 return <section className="exam-help">
  <div className="pause-actions"><button type="button" className="get-help" onClick={()=>{show('help');watch(false)}}>I need someone now</button>
  {mode!=='guide'&&<button type="button" onClick={()=>start(0)}>Back to grounding</button>}</div>
  <article className="pause-card" aria-live="polite" aria-atomic="true">
   {mode==='help'?<>
    <small>SHOW THIS TO SOMEONE NEARBY</small>
    <h2>“I feel really unwell. Please stay with me and help me get medical support.”</h2>
    <p>In an exam, raise your hand for the invigilator. If you’re alone, call a trusted adult or campus support now.</p>
    <p>For severe trouble breathing, chest pressure, fainting or immediate danger, call local emergency services now. This app can’t call for you.</p>
   </>:mode==='check'?<>
    <h2>How does it feel now?</h2>
    <div className="pause-actions"><button onClick={()=>show('rest')}>A little easier</button><button onClick={()=>start(0)}>Try grounding again</button><button onClick={()=>show('help')}>Still intense or worse</button></div>
   </>:mode==='rest'?<>
    <h2>You can stay here a while.</h2><p>There’s no timer. When you’re ready, you could take a sip of water or ask someone to sit with you.</p>
   </>:<>
    <small>{current.name} · {step+1} / {current.steps.length}</small>
    <h2>{title}</h2><p>{body}</p>
    {route===1&&<label>Private note · clears when you leave this step<textarea key={step} autoComplete="off" rows={2}/></label>}
    <div className="pause-actions">
     <button className="pause-next" onClick={()=>step+1===current.steps.length?show('check'):move(step+1)}>Next</button>
     {step>0&&<button onClick={()=>move(step-1)}>Back</button>}
     <button onClick={()=>{show('help');watch(false)}}>This feels worse</button>
    </div>
   </>}
  </article>
  {mode!=='help'&&<>
   <div className="pause-actions">{routes.map(({name},i)=><button type="button" key={name} aria-pressed={route===i&&mode==='guide'} onClick={()=>start(i)}>{name}</button>)}
   <button aria-expanded={videos} onClick={()=>watch(!videos)}>{videos?'Close videos':'Guided videos'}</button></div>
   {videos&&<CalmVideos/>}
   <p>Severe trouble breathing, chest pressure, fainting or immediate danger? Seek emergency help now. Don’t assume it’s anxiety.</p>
  </>}
  <p>If exam fear gets intense, tell a trusted adult and ask a campus counsellor or doctor for help before your next exam. Follow any care plan you already have.</p>
  <small>Exercises stay on this device. Videos connect to YouTube only when you choose to load them.</small>
  <details><summary>About this guide and its sources</summary>
   <p>These are coping exercises. The app cannot diagnose symptoms or provide medical treatment. Different people find different exercises helpful.</p>
   <a target="_blank" rel="noreferrer" href="https://www.cochrane.org/evidence/CD013162_cognitive-behavioural-therapy-anxiety-children-and-young-people">Cochrane review of CBT for young people</a>
   <a target="_blank" rel="noreferrer" href="https://www.nhs.uk/mental-health/self-help/guides-tools-and-activities/breathing-exercises-for-stress/">Breathing for stress</a>
   <a target="_blank" rel="noreferrer" href="https://www.nhs.uk/every-mind-matters/mental-wellbeing-tips/self-help-cbt-techniques/reframing-unhelpful-thoughts/">Reframing thoughts</a>
   <a target="_blank" rel="noreferrer" href="https://www.nhs.uk/mental-health/children-and-young-adults/advice-for-parents/help-your-child-beat-exam-stress/">Exam stress</a>
   <a target="_blank" rel="noreferrer" href="https://www.nhs.uk/symptoms/shortness-of-breath/">Urgent breathing symptoms</a>
  </details>
 </section>
}
