import type { AttemptStep, PracticeQuestion, QuestionAttempt, WeakConcept } from '../types'
export function attemptOutcome(step: AttemptStep, previous?: QuestionAttempt['outcome']): QuestionAttempt['outcome'] {
  // An ungraded retry never erases an earlier evaluated outcome. The latest step still records its own verdict.
  if ((step.verdict==='unassessed'||step.verdict==='insufficient') && previous && ['correct','partial','incorrect','revealed'].includes(previous)) return previous
  return step.verdict ?? (step.isCorrect ? 'correct' : 'partial')
}
const normalize = (s:string) => s.trim().toLowerCase().replace(/\s+/g,' ')
export function updateWeakConcepts(current: WeakConcept[], attempt: QuestionAttempt, detected: string[], question?: PracticeQuestion): WeakConcept[] {
  const last=attempt.steps.at(-1)
  if(!last || last.verdict==='unassessed' || last.verdict==='insufficient') return current
  const next=current.map(w=>({...w}))
  const now=last.timestamp
  const same=(w:WeakConcept)=>w.courseId===attempt.courseId&&w.sectionId===attempt.sectionId
  if(!last.isCorrect) {
    for(const concept of new Map(detected.filter(s=>s.trim()).map(s=>[normalize(s),s.trim()])).values()) {
      const i=next.findIndex(w=>same(w)&&normalize(w.concept)===normalize(concept))
      const example=`${last.reasoning.slice(0,400)} — ${(last.breakPoint||last.feedback).slice(0,300)}`
      if(i>=0) next[i]={...next[i],mistakeCount:next[i].mistakeCount+1,lastSeenAt:now,resolved:false,successfulRetries:0,successfulQuestionIds:[],examples:[...new Set([...next[i].examples,example])].slice(-5)}
      else next.push({id:crypto.randomUUID(),courseId:attempt.courseId,sectionId:attempt.sectionId,concept,mistakeCount:1,lastSeenAt:now,resolved:false,examples:[example],successfulRetries:0,successfulQuestionIds:[]})
    }
  } else if(!attempt.revealedSolution) {
    const known=[...attempt.weakConceptsIdentified,...(question?.keyConcepts??[])].map(normalize)
    for(const w of next) if(same(w)&&known.includes(normalize(w.concept))) {
      const ids=[...new Set([...(w.successfulQuestionIds??[]),attempt.questionId])]
      w.successfulQuestionIds=ids;w.successfulRetries=ids.length;w.lastSeenAt=now
      if(ids.length>=2) w.resolved=true
    }
  }
  return next
}

export function prioritiseQuestions(pool: PracticeQuestion[], attempts: QuestionAttempt[], weak: WeakConcept[]) {
  const score=(q:PracticeQuestion)=>{
    const a=attempts.find(a=>a.questionId===q.id)
    const weakMatch=weak.filter(w=>!w.resolved&&w.courseId===q.courseId&&w.sectionId===q.sectionId&&q.keyConcepts.some(k=>normalize(k)===normalize(w.concept))).reduce((sum,w)=>sum+Math.min(w.mistakeCount,5),0)
    return weakMatch*10 + (!a?4:['incorrect','partial','revealed'].includes(a.outcome)?6: a.outcome==='correct'?-4:2)
  }
  return [...pool].sort((a,b)=>score(b)-score(a))
}
