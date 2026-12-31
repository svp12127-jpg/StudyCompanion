import {Answer} from './Answer'
import {NoteSearch} from './NoteSearch'
import {getSessionApiKey} from '../ai/aiClient'
import {useConnection} from '../ai/connection'
import {authorize, usePuterStatus} from '../ai/puter'
import {studySafety} from '../ai/studySafety'
import {cleanup,type Cleanup} from '../data/clearLecture'
import { Reader, type LibraryData } from './Reader'
import { sectionBlocks, withSourceBlocks } from '../data/sourceGrounding'
import { useEffect, useRef, useState, useMemo } from 'react'
import { generateSectionLearningContent } from '../ai/learningGenerator'
import { attemptOutcome } from '../data/learningProgress'
import { SourceEvidence } from './SourceEvidence'
import './StudyFocus.css'
import { askSectionTutor, evaluateReasoningAttempt } from '../ai/tutorEngine'
import type {
  Lecture,
  AIConfig,
  Course,
  PracticeQuestion,
  QuestionAttempt,
  Section,
  TutorMessage,
  WeakConcept,
} from '../types'
import './SectionWorkspace.css'

type SectionWorkspaceProps = {
  onDropPdf?:(file:File)=>Promise<void>
  onSettings?:()=>void
  onDeleteMessage?:(id:string)=>void
  onClear?:(mode:Cleanup)=>void
  library?:LibraryData
  renameLecture?:(id:string,name:string)=>void
  deleteLecture?:(id:string)=>void
  course: Course
  section: Section
  relatedSections: Section[]
  aiConfig: AIConfig
  attempts: QuestionAttempt[]
  weakConcepts: WeakConcept[]
  lectures?: Lecture[]
  threads?: Record<string,TutorMessage[]>
  onNavigateSection?: (id:string)=>void
  onDashboard?: ()=>void
  tutorThread: TutorMessage[]
  onBackToCourse: () => void
  onUpdateSection: (updated: Section) => void
  onRecordAttempt: (attempt: QuestionAttempt, newWeakConcepts: string[]) => void
  onUpdateTutorThread: (sectionId: string, messages: TutorMessage[]) => void
  onLogActivity: (text: string) => void
}

const modes={
 'Teach me':'Explain the immediate question in plain language. Add an example only if useful.',
 'Doubt solving':'Answer the precise question directly. Skip the lesson introduction.',
 'Socratic':'Ask one guiding question and wait. Do not disclose the solution.',
 'Exam prep':'Focus on likely assessment skills and common traps. Give a practice task.',
 'Revision':'Use active recall and short prompts. Revisit recent mistakes.',
 'Code review':'Trace my code on a counterexample, identify the first error, and discuss complexity.'
}
type TabId = 'learn' | 'practice' | 'revise'

function createUniqueId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
}

function currentTimestamp(): number {
  return Date.now()
}

export function SectionWorkspace({
  course,
  section,
  relatedSections,
  aiConfig,
  attempts,
  weakConcepts,
  onDropPdf,onSettings,onDeleteMessage,onClear,library,renameLecture,deleteLecture,
  tutorThread: original, threads={}, lectures=[], onNavigateSection, onDashboard,
  onBackToCourse,
  onUpdateSection,
  onRecordAttempt,
  onUpdateTutorThread,
  onLogActivity,
}: SectionWorkspaceProps) {
  const [place]=useState<{tab?:TabId,index?:number,page?:number}>(()=>{
    try{return JSON.parse(sessionStorage.getItem('place-'+section.id)||'{}')??{}}catch{return {}}
  })
  const [pending,setPending]=useState<{id?:string}>()
  const [clearMode,setClearMode]=useState<Cleanup>('chat')
  const connection=useConnection(aiConfig,Boolean(getSessionApiKey()))
  const puter=usePuterStatus()
  const [showNotes,setShowNotes]=useState(false)
  const [query,setQuery]=useState('')
  const [difficulty,setDifficulty]=useState('Mixed')
  const [mode,chooseMode]=useState<keyof typeof modes>('Teach me')
  const pendingTutor=useRef<AbortController|null>(null)
  const [drop,setDrop]=useState(false)
  const [action,notice]=useState('')
  const [quote,setQuote]=useState('')
  const [source,setSource]=useState<{id:string,page:number}>()
  const pdf=library?.docs.find(d=>d.id===source?.id)
  const [manualDraft, setManualDraft] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<TabId>(place.tab??'learn')
  const [generating, setGenerating] = useState(false)
  const [genMessage, setGenMessage] = useState<string | null>(null)

  // Practice state per question
  const [draftReasoning, setDraftReasoning] = useState<Record<string, string>>({})
  const [evaluatingId, setEvaluatingId] = useState<string | null>(null)
  const [hintLevelByQ, setHintLevelByQ] = useState<Record<string, number>>({})

  // Tutor state
  const [tutorInput, setTutorInput] = useState('')
  const [help,setHelp]=useState('')
  const [pendingQuestion,setPendingQuestion]=useState('')
  const [partial,setPartial]=useState('')
  const [slow,setSlow]=useState(false)
  useEffect(()=>()=>pendingTutor.current?.abort(),[])
  const [tutorBusy, setTutorBusy] = useState(false)

  // Flashcards state
  const [flippedCardIds, setFlippedCardIds] = useState<Record<string, boolean>>({})

  const priorOutline=useRef(false)
  const [folded,setFolded]=useState(()=>typeof window!=='undefined' && window.innerWidth<900)
  const [questionIndex,setQuestionIndex]=useState(()=>place.index!==undefined && section.questions[place.index]?place.index:Math.max(0,section.questions.findIndex(q=>!q.needsReview)))
  const ordered = useMemo(()=>[...lectures].sort((a,b)=>a.order-b.order).flatMap(l => {
    const parts = relatedSections.filter(s=>s.lectureId===l.id).sort((a,b)=>a.order-b.order)
    return parts.length ? [{...l, parts, first:parts[0]}] : []
  }),[lectures,relatedSections])
  const position = ordered.findIndex(l=>l.id===section.lectureId)
  const next = ordered[position+1]
  const previous = ordered[position-1]
  const parts = useMemo(()=>ordered[position]?.parts ?? [section],[ordered,position,section])
  const lectureTitle = ordered[position]?.title ?? section.title
  const originalPdf=library?.docs.find(d=>d.format==='pdf' && ordered[position]?.sourceDocIds.includes(d.id))
  const showCitation=(id:string)=>{
    const block=relatedSections.flatMap(sectionBlocks).find(b=>b.id===id.split('#')[0])
    if(block && library?.docs.some(d=>d.id===block.documentId&&d.format==='pdf')){if(!source)priorOutline.current=folded;setFolded(true);setSource({id:block.documentId,page:block.unitIndex})}
    else setGenMessage(block?.text.slice(0,900)||'Open matching source excerpts to review this citation.')
  }
  const lectureView = useMemo(()=>parts.length === 1 ? {...section,title:lectureTitle} : {
    ...section, title:lectureTitle, summary:undefined,
    ...withSourceBlocks(parts.flatMap(sectionBlocks))
  },[section,lectureTitle,parts])
  // Read old section chats in place. Write only new messages to the first part.
  const chat = parts[0].id
  const partIds = useMemo(()=>new Set(parts.map(p=>p.id)),[parts])
  const tutorThread = useMemo(()=>Object.entries({[section.id]:original,...threads})
    .filter(([key])=>partIds.has(key.split('::')[0]))
    .flatMap(([,messages])=>messages)
    .sort((a,b)=>a.timestamp-b.timestamp),[section.id,original,threads,partIds])
  const [inlinePractice,setInlinePractice]=useState(false)
  const [practiceChat,setPracticeChat]=useState(false)
  const pane=useRef<HTMLDivElement>(null)
  const input=useRef<HTMLTextAreaElement>(null)
  const targets=weakConcepts.filter(w=>!w.resolved&&partIds.has(w.sectionId)).sort((a,b)=>b.mistakeCount-a.mistakeCount).slice(0,4)
  const [lastPage,setLastPage]=useState(place.page??1)
  useEffect(()=>{
    try{sessionStorage.setItem('place-'+section.id,JSON.stringify({tab:activeTab,index:questionIndex,page:source?.page??lastPage}))}catch{ /* optional */ }
  },[activeTab,questionIndex,source,lastPage,section.id])
  function hideReader(){if(source){setLastPage(source.page);setFolded(priorOutline.current)}setSource(undefined)}
  const currentQuestion=section.questions[questionIndex]
  const switchToQuiz=()=>{
    if(inlinePractice||activeTab==='practice'){
      setInlinePractice(false);setActiveTab('learn');setPracticeChat(false);return
    }
    setActiveTab('learn');setInlinePractice(true);setPracticeChat(false)
    const usable=section.questions.findIndex(q=>!q.needsReview)
    if(usable<0)void handleGenerateContent()
    else setQuestionIndex(usable)
  }
  useEffect(()=>{
    if(!pane.current)return
    pane.current.scrollTop=((activeTab==='learn' && !inlinePractice)||practiceChat) && (tutorThread.length||tutorBusy) ? pane.current.scrollHeight : 0
  },[chat,tutorBusy,tutorThread.length,activeTab,questionIndex,inlinePractice,practiceChat])
  useEffect(()=>{
    const el=pane.current
    if(partial&&el&&el.scrollHeight-el.clientHeight-el.scrollTop<180)el.scrollTop=el.scrollHeight
  },[partial])
  const summary=section.materialsStale?undefined:section.summary
  const preview=summary?.coreConcepts[0] || summary?.definitions[0] || section.sourceBlocks?.find(b=>b.text.trim())?.text || section.content
  const [step,setStep]=useState(0)
  const cards=[
    ['Main idea',preview],['Definition',summary?.definitions.join('\n')],['Properties',summary?.theoremsAndProperties.join('\n')],['Equations',summary?.equations.join('\n')],['Example',summary?.examples.join('\n')]
  ].filter((c,i)=>c[1] && (i===0 || c[1]!==preview))
  const card=Math.min(step,Math.max(0,cards.length-1))
  const sectionAttempts = attempts.filter((a) => a.sectionId === section.id)
  const sectionWeak = weakConcepts.filter((w) => w.sectionId === section.id)

  async function handleGenerateContent() {
    setQuestionIndex(0)
    setStep(0)
    setGenerating(true)
    setGenMessage(null)
    try {
      const result = await generateSectionLearningContent(aiConfig, course, section, difficulty)
      if ('errorNote' in result) {
        setGenMessage(result.errorNote)
        return
      }
      // Never orphan attempts on regeneration. Refresh the bank while retaining historical questions.
      const previous = section.questions.filter(q => sectionAttempts.some(a=>a.questionId===q.id))
      const merged = [...previous.filter(q=>!q.needsReview), ...result.questions.filter(q=>!previous.some(old=>!old.needsReview&&old.prompt===q.prompt)), ...previous.filter(q=>q.needsReview)]
      if(difficulty!=='Mixed')setQuestionIndex(Math.max(0,merged.findIndex(q=>result.questions.includes(q))))
      onUpdateSection({
        ...section,
        materialsStale: false,
        summary: result.summary,
        questions: merged,
        flashcards: result.flashcards,
        flashcardsAppropriate: result.flashcardsAppropriate,
        flashcardsNote: result.flashcardsNote,
      })
      onLogActivity(`Generated study materials for "${section.title}"`)
    } finally {
      setGenerating(false)
    }
  }

  const lectureComplete=parts.every(s=>s.completed)
  function toggleCompleted() {
    const next = !lectureComplete
    for(const part of parts)onUpdateSection({
      ...part,
      completed: next,
      studiedAt: Date.now(),
    })
    onLogActivity(
      next
        ? `Completed section "${section.title}"`
        : `Reopened section "${section.title}"`,
    )
  }

  async function handleSubmitReasoning(question: PracticeQuestion) {
    const text = (draftReasoning[question.id] ?? '').trim()
    if (!text || question.needsReview || evaluatingId) return

    setEvaluatingId(question.id)
    try {
      const existing = sectionAttempts.find((a) => a.questionId === question.id)
      const prevSteps = existing?.steps ?? []

      const { step, weakConcepts: detectedWeak } = await evaluateReasoningAttempt({
        config: aiConfig,
        course,
        section,
        question,
        previousSteps: prevSteps,
        studentReasoning: text,
      })

      const updatedSteps = [...prevSteps, step]
      const now = Date.now()
      const nextAttempt: QuestionAttempt = existing
        ? {
            ...existing,
            steps: updatedSteps,
            outcome: attemptOutcome(step,existing?.outcome),
            weakConceptsIdentified: Array.from(
              new Set([...existing.weakConceptsIdentified, ...detectedWeak]),
            ),
            updatedAt: now,
          }
        : {
            id: `att-${now}-${Math.random().toString(36).slice(2, 6)}`,
            questionId: question.id,
            sectionId: section.id,
            courseId: course.id,
            mode: 'section',
            steps: updatedSteps,
            revealedSolution: false,
            outcome: attemptOutcome(step),
            weakConceptsIdentified: detectedWeak,
            createdAt: now,
            updatedAt: now,
          }

      onRecordAttempt(nextAttempt, detectedWeak)
      setDraftReasoning((prev) => ({ ...prev, [question.id]: '' }))
      onLogActivity(`Submitted reasoning in "${section.title}"`)
    } finally {
      setEvaluatingId(null)
    }
  }

  function handleRevealSolution(question: PracticeQuestion) {
    const existing = sectionAttempts.find((a) => a.questionId === question.id)
    const now = currentTimestamp()
    const nextAttempt: QuestionAttempt = existing
      ? {
          ...existing,
          revealedSolution: true,
          outcome: existing.outcome === 'correct' ? 'correct' : 'revealed',
          updatedAt: now,
        }
      : {
          id: createUniqueId('att'),
          questionId: question.id,
          sectionId: section.id,
          courseId: course.id,
          mode: 'section',
          steps: [],
          revealedSolution: true,
          outcome: 'revealed',
          weakConceptsIdentified: question.keyConcepts,
          createdAt: now,
          updatedAt: now,
        }

    onRecordAttempt(nextAttempt, [])
  }

  async function handleAskTutor(promptOverride?: string) {
    const msgText = (promptOverride ?? tutorInput).trim()
    if (!msgText || tutorBusy) return
    const guidance=studySafety(msgText)
    setHelp(guidance??'')
    if(guidance){if(!promptOverride)setTutorInput('');return}
    if(aiConfig.provider==='puter'&&puter.status!=='signed-in'){
      if(promptOverride&&!tutorInput)setTutorInput(promptOverride)
      setHelp(puter.detail||'Sign in to AI first. Your question stays here.')
      return
    }
    if(connection.state==='Key missing'){setHelp(connection.detail+' Open Tutor to switch.');if(promptOverride&&!tutorInput)setTutorInput(promptOverride);return}
    if(aiConfig.provider==='local-fallback'){
      setHelp('Open Tutor above and choose Connect AI to enable online explanations. Your question will stay here.')
      return
    }

    if(activeTab==='practice'||inlinePractice)setPracticeChat(true)
    else setActiveTab('learn')
    const now = currentTimestamp()
    const userMsg: TutorMessage = {
      id: `${createUniqueId('tm')}-u`,
      role: 'user',
      content: msgText,
      timestamp: now,
    }

    const nextThread = [userMsg]

    if (!promptOverride) setTutorInput('')
    const request=new AbortController()
    pendingTutor.current=request
    setPendingQuestion(msgText)
    setPartial('')
    setSlow(false)
    const wait=window.setTimeout(()=>setSlow(true),8000)
    setTutorBusy(true)
    input.current?.focus()

    try {
      const res = await askSectionTutor({
        config: aiConfig,
        course,
        section: lectureView,mode:modes[mode],signal:request.signal,onDelta:setPartial,
        thread: tutorThread.filter(m=>m.sourceMode!=='unavailable'&&m.sourceMode!=='local-fallback'&&!m.content.startsWith('I can locate relevant passages offline,')),
        relatedSections: relatedSections.filter(s=>!partIds.has(s.id)),
        weakConcepts: weakConcepts.filter(w=>partIds.has(w.sectionId)||(!aiConfig.sendOnlyCurrentSection&&w.courseId===course.id&&w.mistakeCount>1)).map(w=>partIds.has(w.sectionId)?w:{...w,examples:[]}),
        recentAttempts: attempts.filter(a=>partIds.has(a.sectionId)),
        userQuestion: msgText,
        focus: (activeTab==='practice'||inlinePractice) && currentQuestion ? 'Current exercise: '+currentQuestion.prompt+'\nLatest reasoning: '+(sectionAttempts.find(a=>a.questionId===currentQuestion.id)?.steps.at(-1)?.reasoning||'') : !tutorThread.length && ['Explain simply','Another example','Show a flow chart','Why this step?'].includes(userMsg.content) ? cards[card]?.[1]?.slice(0,1200) : undefined,
      })

      if(request.signal.aborted){setTutorInput(old=>old||msgText);return}
      if(res.sourceMode==='unavailable'){
        setHelp(res.reply)
        setTutorInput(old=>old||msgText)
        return
      }
      const tutorMsg: TutorMessage = {
        id: `tm-${Date.now()}-t`,
        role: 'tutor',
        content: res.reply,
        diagram: res.diagram,
        timestamp: Date.now(),
        sourceMode: res.sourceMode,
        contextNote: res.note,
        evidence: res.evidence,
      }
      onUpdateTutorThread(chat, [...nextThread, tutorMsg])
    } catch {
      setTutorInput(old=>old||msgText)
      setHelp('Could not prepare or save this reply. Your question is still available.')
    } finally {
      window.clearTimeout(wait)
      setPartial('')
      setPendingQuestion('')
      pendingTutor.current=null
      setTutorBusy(false)
    }
  }

  const conversation=<div className="sw-thread" role="log" aria-label="Tutor conversation">
    {tutorThread.map(msg=><div key={msg.id} className={'sw-msg is-'+msg.role}>
      <div className="turn-tools">
        <button onClick={async()=>{try{await navigator.clipboard.writeText(msg.content);notice('Copied')}catch{notice('Select text to copy manually.')}}}>Copy</button>
        {msg.role==='user'?<button onClick={()=>prefill(msg.content)}>Edit draft</button>:<button disabled={tutorBusy} onClick={()=>{
          const prompt=tutorThread.slice(0,tutorThread.indexOf(msg)).reverse().find(m=>m.role==='user')
          if(prompt)void handleAskTutor(prompt.content)
        }}>{msg.sourceMode==='unavailable'?'Retry':'Regenerate'}</button>}
      </div>
      {msg.sourceMode==='unavailable' && onSettings&&<button className="button" onClick={onSettings}>AI settings</button>}
      {msg.sourceMode==='unavailable' && <button className="button" disabled={tutorBusy} onClick={()=>prefill(tutorThread.slice(0,tutorThread.indexOf(msg)).reverse().find(m=>m.role==='user')?.content??'')}>Restore question</button>}
      <div className="sw-msg-role">{msg.role==='user'?'You':'✦ Study tutor'}{msg.sourceMode==='local-fallback'?' · Offline':''}</div>
      {msg.content.startsWith('I can locate relevant passages offline,')?<details><summary>Earlier note search</summary>{msg.content}</details>:<Answer text={msg.content}/>}
      {onDeleteMessage && <details className="message-menu"><summary aria-label="Message options">•••</summary>
        <button onClick={()=>prefill(msg.content)}>Use in draft</button>
        <button className="msg-delete" disabled={tutorBusy} onClick={()=>setPending({id:msg.id})}>Delete message</button></details>}
      {msg.diagram && <ol className="flow">{msg.diagram.map((label,i)=><li key={i}><button onClick={()=>prefill('Explain this step in context: '+label)}>{label}</button></li>)}</ol>}{msg.evidence?.length?<details className="message-sources"><summary>Sources</summary><SourceEvidence open={library?showCitation:undefined} evidence={msg.evidence}/></details>:null}
      {msg.contextNote && <details><summary>Response details</summary>{msg.contextNote}</details>}
    </div>)}
    {tutorBusy && <>
      <div className="sw-msg is-user">{pendingQuestion}</div>
      <div className="sw-msg is-tutor">{partial?<><small>Draft · Sources pending</small><Answer text={partial}/></>:<p role="status">{slow?'Still waiting for a reply. Stop keeps your question.':'Reading your question…'}</p>}</div>
    </>}
  </div>
  function prefill(text:string){
    setTutorInput(text);setActiveTab('learn');setInlinePractice(false);setQuote('')
    if(window.innerWidth<900)setSource(undefined)
    input.current?.focus()
  }
  return <article onDragOver={e=>{if(onDropPdf&&e.dataTransfer.types.includes('Files'))e.preventDefault()}}
    onDrop={async e=>{
      if(!onDropPdf)return
      e.preventDefault()
      if(drop||tutorBusy)return
      const files=e.dataTransfer.files
      if(files.length!==1||!files[0].name.toLowerCase().endsWith('.pdf')){notice('Drop one PDF to open a separate lecture.');return}
      setDrop(true);notice('Reading PDF as a new lecture…')
      try{await onDropPdf(files[0]);notice('PDF opened')}catch(err){notice(err instanceof Error?err.message:'Upload failed')}finally{setDrop(false)}
    }} onPointerUp={e=>{
    if((e.target as HTMLElement).closest('button,textarea,input,select'))return
    const selection=window.getSelection()
    if(selection?.anchorNode&&e.currentTarget.contains(selection.anchorNode))setQuote(selection.toString().trim().slice(0,1800))
  }} className={'focus-grid '+(folded?'folded':'')} data-accent={course.accent}>
    {!folded && <><button className="focus-shade" aria-label="Dismiss outline" onClick={()=>setFolded(true)}/>
    <aside className="focus-rail" aria-label="Course conversations">
      <button className="button" onClick={()=>setFolded(true)}>Hide sidebar</button>
      <button className="button" onClick={onDashboard??onBackToCourse}>StudyCompanion</button>
      <h3>Lectures</h3>
      <input aria-label="Search lectures" placeholder="Search lectures" value={query} onChange={e=>setQuery(e.target.value)}/>
      {ordered.filter(l=>l.title.toLowerCase().includes(query.toLowerCase().trim())).map(l=><button key={l.id} aria-current={l.id===section.lectureId?'page':undefined}
        onClick={()=>{
          if(l.id!==section.lectureId) onNavigateSection?.(l.first.id)
          else {setActiveTab('learn');setInlinePractice(false);setPracticeChat(false)}
          if(window.innerWidth<900)setFolded(true)
        }}>{l.parts.every(s=>s.completed)?'✓ ':''}{l.title}</button>)}
    </aside></>}
    <div className="focus-page">
      <header className="focus-head">
        <button className="button" aria-expanded={!folded} aria-label="Lecture outline and chats" onClick={()=>setFolded(!folded)}>☰</button>
        <button className="course-link" onClick={onBackToCourse}>{course.name}</button>
        {originalPdf && <button className="button" onClick={()=>{if(source)hideReader();else{if(!source)priorOutline.current=folded;setFolded(true);setSource({id:originalPdf.id,page:Math.min(lastPage,originalPdf.units.length)})}}}>{source?'Hide PDF':'Open PDF'}</button>}
        {onClear&&tutorThread.length>0&&<button className="button" disabled={tutorBusy||generating||!!evaluatingId} onClick={()=>setPending({})}>Clear chat</button>}
        <nav className="sw-tabs"  aria-label="Section workspace">
        {(['learn','practice','revise'] as const).map(id=><button key={id} className={'sw-tab '+(activeTab===id?'is-active':'')} aria-pressed={activeTab===id} onClick={()=>{setActiveTab(id);setInlinePractice(false);setPracticeChat(false)}}>{id==='learn'?'Learn':id==='practice'?'Practice ('+section.questions.length+')':'Revise'}</button>)}
        </nav>
      </header>
      {pending && <div className="chat-confirm" role="alertdialog" aria-label="Confirm removal">
        <div className="focus-intro"><p>{pending.id?'Delete this message?':'Clear every message in “'+lectureTitle+'”, including older section chats?'}</p>
        <p>Your notes and practice will stay.</p>
        <button className="button" autoFocus onClick={()=>setPending(undefined)}>Cancel</button>
        <button className="button" onClick={()=>{if(pending.id)onDeleteMessage?.(pending.id);else onClear?.('chat');setPending(undefined)}}>Confirm deletion</button></div>
      </div>}
      <div className="focus-scroll" ref={pane}><div className="focus-body">
      <h1 className="page-title" tabIndex={-1}>{lectureTitle}</h1>
      {parts.length>1 && (activeTab!=='learn'||inlinePractice) && <label>Study materials
        <select value={section.id} onChange={e=>onNavigateSection?.(e.target.value)}>
          {parts.map((part,i)=><option key={part.id} value={part.id}>Part {i+1}</option>)}
        </select>
      </label>}
      <details className="lecture-tools"><summary>Lecture options</summary>
      <div className="focus-actions">
        {renameLecture && <button onClick={()=>{const name=window.prompt('Lecture name',lectureTitle)?.trim();if(name)renameLecture(section.lectureId,name)}}>Rename lecture</button>}
        {deleteLecture && <button disabled={tutorBusy||generating||!!evaluatingId} onClick={()=>{if(window.confirm('Delete this lecture, chat, practice and progress? The uploaded file stays in Manage.'))deleteLecture(section.lectureId)}}>Delete lecture</button>}
        <button onClick={handleGenerateContent} disabled={generating||!!evaluatingId}>{generating?'Generating…':section.summary?'Regenerate study materials':'Generate summary & practice'}</button>
        <button disabled={generating} aria-pressed={!!section.savedForRevision} onClick={()=>onUpdateSection({...section,savedForRevision:!section.savedForRevision})}>{section.savedForRevision?'★ Saved for revision':'☆ Save for revision'}</button>
        <button disabled={generating} onClick={toggleCompleted}>{lectureComplete?'✓ Completed':'Mark complete'}</button>
      </div>
      {onClear && <details className="clear-lecture"><summary>Clear notes or AI content</summary>
       <select aria-label="Content to clear" value={clearMode} onChange={e=>setClearMode(e.target.value as Cleanup)}>
        {Object.entries(cleanup).map(([key,[name]])=><option key={key} value={key}>{name}</option>)}
       </select>
       <p>{cleanup[clearMode][1]}</p>
       <p>The original upload, shared documents and previous backups stay available.</p>
       <button className="button" disabled={tutorBusy||generating||!!evaluatingId} onClick={()=>{
        if(window.confirm(cleanup[clearMode][0]+' in “'+lectureTitle+'”?\n'+cleanup[clearMode][1]+'\nThis cannot be undone here.'))onClear(clearMode)
       }}>{cleanup[clearMode][0]}</button>
      </details>}
      </details>
      {section.materialsStale && <p className="sw-notice">Source text changed. Regenerate materials to use the corrected notes. Previous attempts are preserved.</p>}
      {genMessage && <p className="sw-notice">{genMessage}</p>}

      {activeTab==='learn' && <>
        {!tutorThread.length && !tutorBusy && !inlinePractice && <div className="focus-intro">
          {!summary && <><h2>What would you like to understand?</h2>
            <p>Ask about the lecture, select a passage, or try a question.</p></>}
          {summary && <><p className="kicker">{summary?cards[card]?.[0]:'From your notes'} {cards.length>1 && (card+1)+' / '+cards.length}</p>
          <p className="focus-copy">{(cards[card]?.[1]||'Review the original notes to get started.').slice(0,800)}{(cards[card]?.[1]?.length??0)>800?'…':''}</p></>}
          <div className="focus-actions">
          {card>0 && <button onClick={()=>setStep(card-1)}>Previous idea</button>}
          {card<cards.length-1 && <button onClick={()=>setStep(card+1)}>Next idea</button>}
          {aiConfig.provider!=='local-fallback' && <button className="button button-primary" onClick={()=>handleAskTutor('Teach me this concept from scratch. Start with intuition, give one small example, then pause for my response.')}>Teach me</button>}
          </div>
        </div>}
        {!!targets.length&&<details><summary>Revisit mistakes in this lecture</summary>{targets.map(w=><button key={w.id} className="button" onClick={()=>{chooseMode('Revision');prefill('Test me on '+w.concept+' with one fresh example. Wait for my reasoning.')}}>{w.concept} · {w.mistakeCount}</button>)}</details>}
        {summary && <details><summary>Full summary</summary>
        <section className="sw-panel">
          {!section.summary ? (
            <div className="sw-empty">
              <p>
                No summary generated yet for this section. Click{' '}
                <strong>Generate summary &amp; practice</strong> above to build a
                structured university-level summary from your lecture notes.
              </p>
            </div>
          ) : (
            <div className="sw-summary">
              <div className="sw-mode-badge">
                {section.summary.sourceMode === 'ai'
                  ? `AI Generated · ${section.summary.providerLabel ?? 'Configured Provider'}`
                  : 'Offline Heuristic Extraction (No AI configured)'}
              </div>

              <SourceEvidence open={library?showCitation:undefined} evidence={section.summary.evidence} />
              {section.summary.definitions.length > 0 && (
                <div className="sw-block">
                  <h2>Definitions</h2>
                  <ul>
                    {section.summary.definitions.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </div>
              )}

              {section.summary.coreConcepts.length > 0 && (
                <div className="sw-block">
                  <h2>Core Concepts</h2>
                  <ul>
                    {section.summary.coreConcepts.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}

              {section.summary.theoremsAndProperties.length > 0 && (
                <div className="sw-block">
                  <h2>Properties &amp; Theorems</h2>
                  <ul>
                    {section.summary.theoremsAndProperties.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                </div>
              )}

              {section.summary.equations.length > 0 && (
                <div className="sw-block">
                  <h2>Relevant Equations</h2>
                  <ul className="sw-equations">
                    {section.summary.equations.map((eq, i) => (
                      <li key={i}>
                        <code>{eq}</code>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {section.summary.examples.length > 0 && (
                <div className="sw-block">
                  <h2>Examples</h2>
                  <ul>
                    {section.summary.examples.map((ex, i) => (
                      <li key={i}>{ex}</li>
                    ))}
                  </ul>
                </div>
              )}

              {section.summary.observations.length > 0 && (
                <div className="sw-block">
                  <h2>Important Observations</h2>
                  <ul>
                    {section.summary.observations.map((obs, i) => (
                      <li key={i}>{obs}</li>
                    ))}
                  </ul>
                </div>
              )}

              {section.summary.connections.length > 0 && (
                <div className="sw-block">
                  <h2>Connections Between Concepts</h2>
                  <ul>
                    {section.summary.connections.map((conn, i) => (
                      <li key={i}>{conn}</li>
                    ))}
                  </ul>
                </div>
              )}

              {section.summary.supplementalNotes.length > 0 && (
                <div className="sw-block sw-supplemental">
                  <h2>Supplemental Context (Beyond Lecture Notes)</h2>
                  <ul>
                    {section.summary.supplementalNotes.map((sup, i) => (
                      <li key={i}>{sup}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
        </details>}
        {!inlinePractice && conversation}
      </>}

      {(activeTab==='practice'||inlinePractice) && (
        <section className="sw-panel">
          <div className="focus-actions"><label>Difficulty <select value={difficulty} onChange={e=>setDifficulty(e.target.value)}>{['Mixed','Easy','Medium','Hard'].map(x=><option key={x}>{x}</option>)}</select></label>
            <button disabled={generating||!!evaluatingId} onClick={handleGenerateContent}>Generate questions</button></div>
          {section.questions.length === 0 ? (
            <div className="sw-empty">
              <p>
                No practice questions yet. Generate study materials to create
                questions tailored to this section.
              </p>
            </div>
          ) : (
            <div className="sw-questions">
              <p className="sw-privacy-note">
                Question types and marks are intentionally hidden until you submit
                an attempt.
              </p>

              <div className="focus-actions"><button disabled={!questionIndex} onClick={()=>{setQuestionIndex(questionIndex-1);setPracticeChat(false)}}>Previous question</button><span>{questionIndex+1} / {section.questions.length}</span><button disabled={questionIndex>=section.questions.length-1} onClick={()=>{setQuestionIndex(questionIndex+1);setPracticeChat(false)}}>Next question</button></div>
              {section.questions.map((q, idx) => {
                if(idx!==questionIndex)return null
                const attempt = sectionAttempts.find((a) => a.questionId === q.id)
                const hasAttempted = Boolean(attempt && attempt.steps.length > 0)
                const showMeta = hasAttempted
                const hintLevel = hintLevelByQ[q.id] ?? 0

                return (
                  <div className="sw-question-card" key={q.id}>
                    <div className="sw-q-header">
                      <span className="sw-q-num">Question {idx + 1}</span>
                      {showMeta && (
                        <span className="sw-q-meta">
                          {q.type} · {q.marks} marks
                        </span>
                      )}
                    </div>

                    <p className="sw-q-prompt">{q.prompt}</p>
                    <SourceEvidence open={library?showCitation:undefined} evidence={q.evidence} showExcerpts={showMeta} />
                    {q.needsReview && <p className="sw-notice">Historical question: the source has changed. Regenerate before practising this topic.</p>}

                    {attempt && attempt.steps.length > 0 && (
                      <div className="sw-attempt-history">
                        {attempt.steps.map((step, sIdx) => (
                          <div
                            key={sIdx}
                            className={`sw-step ${
                              step.isCorrect ? 'is-correct' : 'is-needs-work'
                            }`}
                          >
                            <p className="sw-step-yours">
                              <strong>Your reasoning (step {sIdx + 1}):</strong>{' '}
                              {step.reasoning}
                            </p>
                            <p>
                              <strong>What you got right:</strong>{' '}
                              {step.whatWasRight}
                            </p>
                            {step.breakPoint && (
                              <p>
                                <strong>Where reasoning breaks:</strong>{' '}
                                {step.breakPoint}
                              </p>
                            )}
                            <p>
                              <strong>Feedback ({step.verdict ?? (step.isCorrect ? 'correct' : 'needs review')}):</strong> {step.feedback}
                            </p>
                            {step.hintGiven && !step.isCorrect && (
                              <p className="sw-step-hint">
                                <strong>Hint:</strong> {step.hintGiven}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    <label className="sw-label" htmlFor={`reason-${q.id}`}>
                      Submit your step-by-step reasoning or answer
                    </label>
                    <textarea
                      id={`reason-${q.id}`}
                      className="sw-textarea"
                      rows={4}
                      placeholder="Write your approach, intermediate steps, or proof reasoning..."
                      value={draftReasoning[q.id] ?? ''}
                      onChange={(e) =>
                        setDraftReasoning((prev) => ({
                          ...prev,
                          [q.id]: e.target.value,
                        }))
                      }
                    />

                    <div className="sw-q-actions">
                      <button
                        type="button"
                        className="button button-primary"
                        disabled={
                          Boolean(evaluatingId) || q.needsReview ||
                          !(draftReasoning[q.id] ?? '').trim()
                        }
                        onClick={() => handleSubmitReasoning(q)}
                      >
                        {evaluatingId === q.id
                          ? 'Checking reasoning...'
                          : 'Check my reasoning'}
                      </button>

                      {q.hints.length > 0 && hintLevel < q.hints.length && (
                        <button
                          type="button"
                          className="button"
                          onClick={() =>
                            setHintLevelByQ((prev) => ({
                              ...prev,
                              [q.id]: hintLevel + 1,
                            }))
                          }
                        >
                          {hintLevel === 0 ? 'Need a hint' : 'Another hint'}
                        </button>
                      )}

                      {!attempt?.revealedSolution && (
                        <button
                          type="button"
                          className="button"
                          onClick={() => handleRevealSolution(q)}
                        >
                          Reveal full solution
                        </button>
                      )}
                    </div>

                    {hintLevel > 0 && (
                      <div className="sw-hints-box">
                        {q.hints.slice(0, hintLevel).map((h, hIdx) => (
                          <p key={hIdx}>
                            <strong>Hint {hIdx + 1}:</strong> {h}
                          </p>
                        ))}
                      </div>
                    )}

                    {attempt?.revealedSolution && (
                      <div className="sw-solution-box">
                        <h4>Full Solution</h4>
                        <p>{q.solution}</p>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </section>
      )}

      {(inlinePractice||activeTab==='practice') && practiceChat && conversation}
      {activeTab==='revise' && <>
        <h2>Review your reasoning</h2>
        {sectionWeak.filter(w=>!w.resolved).map(w=><p key={w.id}>{w.concept} · {w.mistakeCount} mistakes</p>)}
        {!sectionAttempts.length && <p>Try a practice question to start your review.</p>}
        {sectionAttempts.map(a=><details key={a.id}><summary>{section.questions.find(q=>q.id===a.questionId)?.prompt ?? 'Earlier question'} · {a.outcome}</summary>
          {a.steps.map((s,i)=><div className="focus-intro" key={i}><p>{s.reasoning}</p><p>{s.breakPoint}</p><p>{s.feedback}</p></div>)}
          <button className="button" onClick={()=>{setQuestionIndex(Math.max(0,section.questions.findIndex(q=>q.id===a.questionId)));setActiveTab('practice')}}>Try again</button>
        </details>)}
        <h2>Flashcards</h2>
        <section className="sw-panel">
          {section.materialsStale?<p>Regenerate study materials to update your cards.</p>:!section.flashcardsAppropriate ? (
            <div className="sw-empty">
              <p>
                <strong>Flashcards skipped for this section:</strong>{' '}
                {section.flashcardsNote ||
                  'This material is better learned through reasoning and practice problems than memorisation.'}
              </p>
            </div>
          ) : section.flashcards.length === 0 ? (
            <div className="sw-empty">
              <p>
                No flashcards generated yet. Flashcards are created only when
                definitions or terminology benefit from recall.
              </p>
            </div>
          ) : (
            <div className="sw-flashcards-grid">
              {section.flashcards.map((card) => {
                const flipped = Boolean(flippedCardIds[card.id])
                return (
                  <button
                    key={card.id}
                    type="button"
                    className={`sw-flashcard ${flipped ? 'is-flipped' : ''}`}
                    onClick={() =>
                      setFlippedCardIds((prev) => ({
                        ...prev,
                        [card.id]: !flipped,
                      }))
                    }
                  >
                    <span className="sw-fc-label">
                      {flipped ? 'Answer' : 'Prompt (click to flip)'}
                    </span>
                    <span className="sw-fc-text">
                      {flipped ? card.back : card.front}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </section>
      </>}
      <details onToggle={e=>setShowNotes(e.currentTarget.open)}><summary>Search lecture notes</summary>
        <section className="sw-panel">
          <div className="sw-notes-box">
            {showNotes&&<NoteSearch section={lectureView} open={library?showCitation:undefined} ask={prefill}/>}
            {!section.sourceBlocks?.length && <>
              <button type="button" className="button" onClick={()=>setManualDraft(section.content === 'Add or paste lecture notes here.' ? '' : section.content)}>Edit notes</button>
              {manualDraft!==null && <><textarea className="sw-textarea" rows={8} value={manualDraft} onChange={e=>setManualDraft(e.target.value)}/>
                <button type="button" className="button button-primary" disabled={!manualDraft.trim()} onClick={()=>{onUpdateSection({...section,content:manualDraft,materialsStale:Boolean(section.summary||section.questions.length),questions:section.questions.map(q=>({...q,needsReview:true}))});setManualDraft(null)}}>Save notes</button>
                <button type="button" className="button" onClick={()=>setManualDraft(null)}>Cancel</button></>}
            </>}
          </div>
        </section>
      </details>
      <div className="focus-actions">
        {previous && <button onClick={()=>onNavigateSection?.(previous.first.id)}>Previous lecture</button>}
        {next && <button onClick={()=>onNavigateSection?.(next.first.id)}>Next lecture</button>}
      </div>
      </div></div>
      <div className="focus-dock">
        {activeTab==='practice' && practiceChat && <button className="button" onClick={()=>setPracticeChat(false)}>Return to question</button>}
        <div className="focus-actions">
          <select aria-label="Learning mode" value={mode} onChange={e=>chooseMode(e.target.value as keyof typeof modes)}>{Object.keys(modes).map(m=><option key={m}>{m}</option>)}</select>
          {targets.length>0&&<button disabled={tutorBusy} onClick={()=>{chooseMode('Revision');prefill('Ask one new question on '+targets[0].concept+' based on my last mistake. Wait for my reasoning before offering a hint.')}}>Practise my mistakes</button>}
          {['Explain simply','Another example','Show a flow chart','Why this step?'].map(p=><button key={p} disabled={tutorBusy} onClick={()=>handleAskTutor(p)}>{p}</button>)}
          <button disabled={generating} onClick={switchToQuiz}>{inlinePractice||activeTab==='practice'?'Back to lesson':'Quiz me'}</button>
        </div>
        {help && <div className="urgent-guide" role="alert">{help} {aiConfig.provider==='puter'&&puter.status!=='signed-in'&&puter.status!=='rate-limited'&&<button className="button button-primary" disabled={puter.status==='loading'} onClick={()=>{void authorize().then(()=>setHelp('')).catch(e=>setHelp(e instanceof Error?e.message:'Sign-in incomplete.'))}}>{puter.status==='loading'?'Connecting…':'Sign in to AI'}</button>} {aiConfig.provider==='proxy'&&<button className="button" onClick={()=>window.dispatchEvent(new Event('study-open-tutor'))}>Connect online</button>} {onSettings&&(connection.state==='Key missing'||aiConfig.provider==='local-fallback')&&<button className="button" onClick={onSettings}>AI settings</button>} <button className="button" onClick={()=>setHelp('')}>Dismiss</button></div>}
        {action&&<button role="status" onClick={()=>notice('')}>{action} ×</button>}
        {quote && <button className="button" onClick={()=>prefill('Explain this passage in context: “'+quote+'”')}>Ask about selection</button>}
        <form onSubmit={e=>{e.preventDefault();void handleAskTutor()}}>
          <textarea ref={input} aria-label="Ask tutor" rows={2} value={tutorInput} onChange={e=>setTutorInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void handleAskTutor()}}} placeholder="Ask a question or drop a PDF for a new lecture…"/>
          {tutorBusy&&<button type="button" onClick={()=>pendingTutor.current?.abort()}>Stop</button>}
          <button className="button button-primary" disabled={tutorBusy||!tutorInput.trim()}>{tutorBusy?'Thinking…':'Send'}</button>
        </form>
        <small>{aiConfig.provider==='local-fallback'?<>Connect AI in Tutor above · {onSettings&&<button onClick={onSettings}>Set up AI explanations</button>}</>:aiConfig.sendOnlyCurrentSection?'Tutor sources · Current lecture':'Tutor sources · This course'}</small>
      </div>
    </div>
    {library && source && pdf && <Reader key={pdf.id+':'+source.page} library={library} doc={pdf} page={source.page} config={aiConfig} close={hideReader} go={page=>setSource({...source,page})} ask={prefill}/>}
  </article>
}
