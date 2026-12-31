import { StudyTools } from './components/StudyTools'
import { Planner } from './components/Planner'
import { createLectureChats } from './data/noteOrganizer'
import { useEffect, useMemo, useRef, useState } from 'react'
import { lazy, Suspense } from 'react'
import { clearLecture,removeLectures } from './data/clearLecture'
import './components/CourseWorkspace.css'
import { Dashboard } from './components/Dashboard'
import './components/PracticeAndRevision.css'
import './components/StudyFocus.css'
import './components/SectionWorkspace.css'
import { extractSingleFile } from './data/importFile'
import { getSessionApiKey,setSessionApiKey } from './ai/aiClient'
import { ViewBoundary } from './components/ViewBoundary'
import { Sidebar } from './components/Sidebar'
import {Today} from './components/Today'
import {SoundDock} from './components/SoundDock'
const SupportSpace=lazy(()=>import('./components/SupportSpace').then(m=>({default:m.SupportSpace})))
import './components/Views.css'
import {
  createInitialStudyState,
  listAutoBackups,
  loadAllCourseFiles,
  loadStudyState,
  saveAutoBackup,
  saveStudyState,
  type BackupSnapshot,
  type PersistedStudyState,
} from './data/storage'
import { refreshSectionSources, upgradeLegacySectionSources } from './data/sourceGrounding'
import { updateWeakConcepts } from './data/learningProgress'
import { pickGentleNextStep } from './data/gentleNextStep'
import {
  computeCourseMetrics,
  createCourseId,
  inferSubjectDomain,
  pickNextAccent,
} from './data/studyData'
import { initPuterSession, mayHavePuterSession, getPuterSnapshot } from './ai/puter'
import type {
  AppPreferences,
  AppView,
  Course,
  CourseAccent,
  CourseId,
  CourseMetrics,
  ExtractedDocument,
  Lecture,
  PrimaryView,
  QuestionAttempt,
  Section,
  SupportPreferences,
  TutorMessage,
  UploadedFileRecord,
} from './types'
import './App.css'

function viewTitle(view: AppView, courses: Course[]): string {
  if (view.name === 'course') {
    return courses.find((c) => c.id === view.courseId)?.name ?? 'Course'
  }
  if (view.name === 'practice') return 'Practice'
  if (view.name === 'revision') return 'Revision'
  if (view.name === 'progress') return 'Progress'
  if (view.name === 'settings') return 'Settings'
  if (view.name === 'support') return 'Support Space'
  if (view.name === 'breakroom') return 'Break Room'
  return 'Dashboard'
}

const BreakRoom=lazy(()=>import('./components/BreakRoom').then(m=>({default:m.BreakRoom})))
const CourseWorkspace=lazy(()=>import('./components/CourseWorkspace').then(m=>({default:m.CourseWorkspace})))
const PracticeView=lazy(()=>import('./components/PracticeAndRevision').then(m=>({default:m.PracticeView})))
const RevisionView=lazy(()=>import('./components/PracticeAndRevision').then(m=>({default:m.RevisionView})))
const SectionWorkspace=lazy(()=>import('./components/SectionWorkspace').then(m=>({default:m.SectionWorkspace})))
const ProgressView=lazy(()=>import('./components/Views').then(m=>({default:m.ProgressView})))
const SettingsView=lazy(()=>import('./components/Views').then(m=>({default:m.SettingsView})))
function App() {
  const persistedFiles=useRef<Record<CourseId,File[]>>({})
  const lastSaved=useRef<PersistedStudyState|null>(null)
  const pendingSave=useRef(Promise.resolve())
  const [compact,collapse]=useState(false)
  const [saveError,warn]=useState('')
  const [resetVersion,setResetVersion]=useState(0)
  const [view, setView] = useState<AppView>({ name: 'dashboard' })
  const [state, setState] = useState<PersistedStudyState>(createInitialStudyState)
  const [stateLoaded, setStateLoaded] = useState(false)
  const [courseFiles, setCourseFiles] = useState<Record<CourseId, File[]>>({})
  const [backupError,backupWarn]=useState('')
  const [autoBackups, setAutoBackups] = useState<BackupSnapshot[]>([])

  const mainRef = useRef<HTMLElement>(null)
  const previousView = useRef<string | null>(null)

  const viewKey =
    view.name === 'course'
      ? `course:${view.courseId}:${view.sectionId ?? ''}`
      : view.name

  const selectedCourse =
    view.name === 'course'
      ? state.courses.find((c) => c.id === view.courseId) ?? null
      : null

  const selectedSection =
    view.name === 'course' && view.sectionId
      ? state.sections.find((s) => s.id === view.sectionId && s.courseId===view.courseId) ?? null
      : null

  useEffect(() => {
    if (!stateLoaded) return
    if (state.preferences.ai.provider === 'puter' && mayHavePuterSession()) {
      void initPuterSession()
    }
  }, [stateLoaded, state.preferences.ai.provider])

  // Warm the sign-in client before the first lecture's sign-in button is used.
  useEffect(()=>{
    if(stateLoaded && selectedSection && state.preferences.ai.provider==='puter' &&
      getPuterSnapshot().status==='idle')void initPuterSession()
  },[stateLoaded,selectedSection,state.preferences.ai.provider])

  useEffect(() => {
    let disposed=false
    async function hydrate() {
      try {
        const [loadedState, savedFiles] = await Promise.all([
          loadStudyState(),
          loadAllCourseFiles(),
        ])
        if(disposed)return
        lastSaved.current=loadedState
        persistedFiles.current=savedFiles
        warn('')
        setState(loadedState)
        try {
          const saved=sessionStorage.getItem('open-lecture')
          const section=loadedState.sections.find(s=>s.id===saved)
          if(section)setView({name:'course',courseId:section.courseId,sectionId:section.id})
        } catch { /* Resume is optional if browser storage is disabled. */ }
        setCourseFiles(savedFiles)
        listAutoBackups().then(items=>{if(!disposed)setAutoBackups(items)})
          .catch(()=>{if(!disposed)backupWarn('Unable to read snapshots. Export a backup in Settings.')})
      } catch (error) {
        if(disposed)return
        console.error('Could not restore persisted study state:', error)
        warn('Storage could not be read. Close other StudyCompanion tabs, allow site storage, then reload. Editing is paused to protect your notes.')
        return
      }
      setStateLoaded(true)
    }
    hydrate()
    return ()=>{disposed=true}
  }, [])

  useEffect(() => {
    if (!stateLoaded || (lastSaved.current===state && persistedFiles.current===courseFiles)) return
    pendingSave.current=pendingSave.current.then(async()=>{
      const changes:Record<string,File[]>={}
      for(const id of new Set([...Object.keys(persistedFiles.current),...Object.keys(courseFiles)])){
        if(persistedFiles.current[id]!==courseFiles[id])changes[id]=courseFiles[id]??[]
      }
      await saveStudyState(state,changes)
      persistedFiles.current=courseFiles
      lastSaved.current=state
      warn('')
    }).catch(()=>warn('Changes could not be saved. Export a backup in Settings before leaving.'))
    function protect(event:BeforeUnloadEvent){
      if(lastSaved.current!==state || persistedFiles.current!==courseFiles){
        event.preventDefault()
        event.returnValue=true
      }
    }
    window.addEventListener('beforeunload',protect)
    return ()=>window.removeEventListener('beforeunload',protect)
  }, [state, stateLoaded, courseFiles])

  useEffect(()=>{
    if(!stateLoaded)return
    try {
      if(selectedSection)sessionStorage.setItem('open-lecture',selectedSection.id)
      else sessionStorage.removeItem('open-lecture')
    }catch{ /* The dashboard also has a Resume button. */ }
  },[selectedSection,stateLoaded])

  useEffect(() => {
    document.title = `${viewTitle(view, state.courses)} · Study Companion`
  }, [view, state.courses])

  useEffect(() => {
    if (previousView.current === null) {
      previousView.current = viewKey
      return
    }
    if (previousView.current === viewKey) return
    previousView.current = viewKey

    const heading = mainRef.current?.querySelector('h1')
    if (heading instanceof HTMLElement) heading.focus()
    else mainRef.current?.focus()
  }, [viewKey])

  useEffect(()=>{
    if(!stateLoaded||!state.sections.length||backupError||autoBackups.some(x=>Date.now()-x.createdAt<86400000))return
    const timer=setTimeout(()=>{
      saveAutoBackup(state).then(()=>listAutoBackups()).then(setAutoBackups).catch(()=>backupWarn('Daily snapshot unavailable. Export a backup in Settings.'))
    },5000)
    return ()=>clearTimeout(timer)
  },[state,stateLoaded,autoBackups,backupError])

  const metricsByCourse = useMemo(() => {
    const map: Record<string, CourseMetrics> = {}
    for (const c of state.courses) {
      map[c.id] = computeCourseMetrics(
        c,
        state.lectures,
        state.sections,
        state.attempts,
      )
    }
    return map
  }, [state.courses, state.lectures, state.sections, state.attempts])

  const supportPreferences: SupportPreferences = state.preferences.support ?? {
    rememberPreferences: true,
    preferredStyle: 'conversation',
    favoriteActivities: [],
  }

  // Only computed to offer one optional place to resume. Never sent anywhere.
  const gentleStep = useMemo(
    () =>
      pickGentleNextStep({
        courses: state.courses,
        sections: state.sections,
        attempts: state.attempts,
        weakConcepts: state.weakConcepts,
      }),
    [state.courses, state.sections, state.attempts, state.weakConcepts],
  )

  function handleUpdateSupportPreferences(next: SupportPreferences) {
    setState((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, support: next },
    }))
  }

  function openView(name: PrimaryView) {
    setView({ name })
  }

  function openCourse(courseId: CourseId, sectionId?: string) {
    if (sectionId) setState(prev=>({...prev,lastLecture:sectionId,courses:prev.courses.map(c=>c.id===courseId?{...c,currentSectionId:sectionId}:c)}))
    setView({ name: 'course', courseId, sectionId })
  }

  function logActivity(courseId: CourseId, text: string) {
    setState((prev) => ({
      ...prev,
      activities: [
        {
          id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          courseId,
          text,
          timestamp: Date.now(),
        },
        ...prev.activities.slice(0, 49),
      ],
    }))
  }

  function handleAddCourse(
    name: string,
    description: string,
    accent: CourseAccent,
  ) {
    const id = createCourseId(
      name,
      state.courses.map((c) => c.id),
    )
    const now = Date.now()
    const newCourse: Course = {
      id,
      name,
      description: description || 'Custom course workspace.',
      accent,
      subjectDomain: inferSubjectDomain(name),
      createdAt: now,
      updatedAt: now,
      currentSectionId: null,
    }
    setState((prev) => ({
      ...prev,
      courses: [...prev.courses, newCourse],
    }))
    logActivity(id, `Created course "${name}"`)
  }

  function handleUpdateCourse(updated: Course) {
    setState((prev) => ({
      ...prev,
      courses: prev.courses.map((c) => (c.id === updated.id ? updated : c)),
    }))
  }

  async function handleDeleteCourse(courseId: CourseId) {
    setState((prev) => ({
      ...prev,
      lastLecture: prev.sections.some(s=>s.id===prev.lastLecture && s.courseId===courseId)?undefined:prev.lastLecture,
      courses: prev.courses.filter((c) => c.id !== courseId),
      fileRecords: prev.fileRecords.filter((r) => r.courseId !== courseId),
      documents: prev.documents.filter((d) => d.courseId !== courseId),
      lectures: prev.lectures.filter((l) => l.courseId !== courseId),
      sections: prev.sections.filter((s) => s.courseId !== courseId),
      attempts: prev.attempts.filter((a) => a.courseId !== courseId),
      weakConcepts: prev.weakConcepts.filter((w) => w.courseId !== courseId),
      activities: prev.activities.filter((a) => a.courseId !== courseId),
      tutorThreads: Object.fromEntries(Object.entries(prev.tutorThreads).filter(([id])=>
        !prev.sections.some(s=>s.courseId===courseId && (id===s.id||id.startsWith(s.id+'::'))))),
    }))
    setCourseFiles((prev) => {
      const copy = { ...prev }
      delete copy[courseId]
      return copy
    })
    openView('dashboard')
  }

  async function handleProcessUploadedFiles(
    courseId: CourseId,
    newFiles: File[],
    newRecords: UploadedFileRecord[],
    newDocs: ExtractedDocument[],
  ) {
    setCourseFiles((prev) => ({ ...prev, [courseId]: [...(prev[courseId]??[]),...newFiles] }))

    const imported = createLectureChats(courseId, newDocs, state.lectures.filter(l => l.courseId === courseId))
    setState((prev) => ({
      ...prev,
      fileRecords: [...prev.fileRecords, ...newRecords],
      lectures: [...prev.lectures, ...imported.lectures],
      sections: [...prev.sections, ...imported.sections],
      documents: [...prev.documents, ...newDocs],
    }))
    logActivity(
      courseId,
      `Uploaded ${newFiles.length} file(s) (${newDocs.length} document(s) extracted)`,
    )
    return imported.sections[0]?.id
  }

  async function handleCreateCourseFromZip(
    courseName: string,
    file: File,
    record: UploadedFileRecord,
    docs: ExtractedDocument[],
  ) {
    const newId = createCourseId(
      courseName,
      state.courses.map((c) => c.id),
    ) + `-${crypto.randomUUID().slice(0, 8)}`
    const now = Date.now()
    const newCourse: Course = {
      id: newId,
      name: courseName,
      description: `Created from ${file.name}`,
      accent: pickNextAccent(state.courses),
      subjectDomain: inferSubjectDomain(courseName),
      createdAt: now,
      updatedAt: now,
      currentSectionId: null,
    }

    const fixedRecord: UploadedFileRecord = { ...record, courseId: newId }
    const fixedDocs: ExtractedDocument[] = docs.map((d) => ({
      ...d,
      courseId: newId,
    }))

    setCourseFiles((prev) => ({ ...prev, [newId]: [file] }))

    const imported = createLectureChats(newId, fixedDocs, state.lectures.filter(l => l.courseId === newId))
    setState((prev) => ({
      ...prev,
      courses: [...prev.courses, newCourse],
      fileRecords: [...prev.fileRecords, fixedRecord],
      lectures: [...prev.lectures, ...imported.lectures],
      sections: [...prev.sections, ...imported.sections],
      documents: [...prev.documents, ...fixedDocs],
    }))
    openCourse(newId)
  }

  async function handleRemoveFile(courseId:CourseId,fileId:string,linked:string[]){
    const record=state.fileRecords.find(r=>r.courseId===courseId&&r.id===fileId)
    if(!record)return
    const files=courseFiles[courseId]??[]
    const index=files.findIndex(f=>f.name===record.name&&f.lastModified===record.lastModified&&f.size===record.size)
    const shared=state.fileRecords.some(r=>r.courseId===courseId&&r.id!==fileId&&r.name===record.name&&r.lastModified===record.lastModified&&r.size===record.size)
    const remaining=files.filter((f,i)=>shared?i!==index:!(f.name===record.name&&f.lastModified===record.lastModified&&f.size===record.size))
    setCourseFiles(prev=>({...prev,[courseId]:remaining}))

    setState(prev=>({...removeLectures(prev,linked),
      fileRecords:prev.fileRecords.filter(r=>r.id!==fileId),
      documents:prev.documents.filter(d=>d.fileId!==fileId)}))
  }

  function handleUpdateDocument(updatedDoc: ExtractedDocument) {
    const previousDoc=state.documents.find(d=>d.id===updatedDoc.id)
    setState((prev) => !previousDoc||!prev.documents.includes(previousDoc)?prev:({
      ...prev,
      documents: prev.documents.map((d) =>
        d.id === updatedDoc.id ? updatedDoc : d,
      ),
      sections: prev.sections.map(s => refreshSectionSources(upgradeLegacySectionSources(s,prev.documents),updatedDoc)),
    }))
  }

  function handleSaveOrganisation(
    courseId: CourseId,
    courseLectures: Lecture[],
    courseSections: Section[],
  ) {
    setState((prev) => ({
      ...prev,
      lectures: [
        ...prev.lectures.filter((l) => l.courseId !== courseId),
        ...courseLectures,
      ],
      sections: [
        ...prev.sections.filter((s) => s.courseId !== courseId),
        ...courseSections,
      ],
    }))
  }

  // An old request can finish after a user leaves a lecture and clears it.
  function stillCurrent(prev:PersistedStudyState,id:string){
    const live=prev.sections.find(s=>s.id===id)
    return live && live.clearVersion===state.sections.find(s=>s.id===id)?.clearVersion
  }

  function handleUpdateSection(updatedSection: Section) {
    setState((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === updatedSection.id && s.clearVersion===updatedSection.clearVersion ? updatedSection : s,
      ),
      courses: prev.courses.map((c) =>
        c.id === updatedSection.courseId
          ? { ...c, updatedAt: Date.now() }
          : c,
      ),
    }))
  }

  function handleRecordAttempt(
    attempt: QuestionAttempt,
    newWeakConcepts: string[],
  ) {
    setState((prev) => {
      if(!stillCurrent(prev,attempt.sectionId))return prev
      const exists = prev.attempts.some((a) => a.id === attempt.id)
      const nextAttempts = exists
        ? prev.attempts.map((a) => (a.id === attempt.id ? attempt : a))
        : [...prev.attempts, attempt]

      const question = prev.sections.find(s=>s.id===attempt.sectionId)?.questions.find(q=>q.id===attempt.questionId)
      const prior = prev.attempts.find(a=>a.id===attempt.id)
      const nextWeak = attempt.steps.length > (prior?.steps.length ?? 0)
        ? updateWeakConcepts(prev.weakConcepts,attempt,newWeakConcepts,question) : prev.weakConcepts

      return {
        ...prev,
        attempts: nextAttempts,
        sections: attempt.steps.length > (prior?.steps.length ?? 0) ? prev.sections.map(s=>s.id===attempt.sectionId?{...s,studiedAt:Date.now()}:s) : prev.sections,
        weakConcepts: nextWeak,
      }
    })
  }

  function handleUpdateTutorThread(sectionId: string, messages: TutorMessage[]) {
    setState((prev) => !stillCurrent(prev,sectionId.split("::")[0]) ? prev : ({
      ...prev,
      tutorThreads: {
        ...prev.tutorThreads,
        [sectionId]: [...(prev.tutorThreads[sectionId] ?? []), ...messages.filter(m=>!(prev.tutorThreads[sectionId] ?? []).some(old=>old.id===m.id))],
      },
    }))
  }

  function handleResolveWeakConcept(conceptId: string) {
    setState((prev) => ({
      ...prev,
      weakConcepts: prev.weakConcepts.map((w) =>
        w.id === conceptId ? { ...w, resolved: true } : w,
      ),
    }))
  }

  function handleUpdatePreferences(prefs: AppPreferences) {
    setState((prev) => ({ ...prev, preferences: prefs }))
  }

  async function handleCreateSnapshot() {
    const snap = await saveAutoBackup(state, 'Manual snapshot')
    setAutoBackups((prev) => [snap, ...prev.filter(x=>x.label!==snap.label),...prev.filter(x=>x.label===snap.label).slice(0,4)])
  }

  function handleRestoreState(restored: PersistedStudyState) {
    setSessionApiKey('')
    setState(prev=>({...restored,preferences:{...restored.preferences,ai:prev.preferences.ai}}))
    openView('dashboard')
  }

  function handleResetAll() {
    const fresh = createInitialStudyState()
    setSessionApiKey('')
    setState(fresh)
    setCourseFiles({})
    openView('dashboard')
  }

  if(!stateLoaded)return <main>{saveError
    ? <p role="alert">{saveError} <button onClick={()=>location.reload()}>Reload</button></p>
    : <p role="status">Opening your study library…</p>}</main>

  return (
    <div className={'app'+(selectedSection?' study-focus':'')+(compact?' compact':'')+(view.name==='support'?' quiet-space':'')}>
      <a className="skip-study" href="#main">Skip to content</a>
      <Sidebar
        courses={state.courses}
        metricsByCourse={metricsByCourse}
        activeView={view.name}
        selectedCourseId={selectedCourse?.id ?? null}
        user={state.preferences.user}
        onNavigate={openView}
        onOpenCourse={(id) => openCourse(id)}
      />

      <main className="main" id="main" tabIndex={-1} ref={mainRef}>
        <div className="main-inner">
          <SoundDock quiet={view.name==='support'}/>
          {(saveError||backupError)&&<p role="alert">{saveError||backupError} {saveError&&<button onClick={()=>setState(prev=>({...prev}))}>Retry saving</button>}</p>}
          <StudyTools expanded={!compact} quiet={view.name==='support'} toggleNav={selectedSection?undefined:()=>collapse(!compact)} config={state.preferences.ai} inRoom={view.name==='breakroom'}
            settings={()=>openView('settings')}
            connect={ai=>{if(getSessionApiKey())setSessionApiKey('');setState(prev=>({...prev,preferences:{...prev.preferences,ai}}))}}/>
          <ViewBoundary key={viewKey} home={()=>openView('dashboard')}>
          <Suspense fallback={<p role="status">Opening {viewTitle(view,state.courses)}…</p>}>
          {view.name === 'dashboard'  && (
            <Dashboard
              name={state.preferences.user.name} planner={<><Today data={state} open={openCourse}/><Planner data={state} save={plan=>setState(prev=>({...prev,plan}))} open={openCourse}/></>}
              recentCourse={state.sections.find(s=>s.id===state.lastLecture)?.courseId}
              courses={state.courses}
              metricsByCourse={metricsByCourse}
              activity={state.activities}
              onOpenCourse={(id,section) => openCourse(id,section)}
              onAddCourse={handleAddCourse}
            />
          )}

          {view.name === 'practice' && (
            <PracticeView
              courses={state.courses}
              lectures={state.lectures}
              sections={state.sections}
              attempts={state.attempts}
              weakConcepts={state.weakConcepts}
              aiConfig={state.preferences.ai}
              onRecordAttempt={handleRecordAttempt}
              onOpenSection={(cId, sId) => openCourse(cId, sId)}
              onLogActivity={logActivity}
            />
          )}

          {view.name === 'revision' && (
            <RevisionView
              courses={state.courses}
              sections={state.sections}
              attempts={state.attempts}
              weakConcepts={state.weakConcepts}
              onOpenSection={(cId, sId) => openCourse(cId, sId)}
              onResolveWeakConcept={handleResolveWeakConcept}
            />
          )}

          {view.name === 'progress' && (
            <ProgressView
              courses={state.courses}
              metricsByCourse={metricsByCourse}
              attempts={state.attempts}
              weakConcepts={state.weakConcepts}
              onOpenCourse={id => openCourse(id)}
            />
          )}

          {view.name === 'support' && (
            <Suspense fallback={<p role="status">Opening support…</p>}><SupportSpace onSettings={()=>openView('settings')}
              aiConfig={state.preferences.ai}
              preferences={supportPreferences}
              onUpdatePreferences={handleUpdateSupportPreferences}
              studyContextLabel={state.courses.map((c) => c.name).join(', ')}
              gentleStep={gentleStep}
              onOpenStudyStep={(courseId, sectionId) =>
                openCourse(courseId, sectionId)
              }
              onOpenBreakRoom={() => openView('breakroom')}
            /></Suspense>
          )}

          {view.name === 'breakroom' && (
            <Suspense fallback={<p role="status">Opening Break Room…</p>}><BreakRoom
              timerPreference={state.breakRoom.timerPreference}
              onBackToDashboard={() => openView('dashboard')}
            /></Suspense>
          )}

          {view.name === 'settings' && (
            <SettingsView
              preferences={state.preferences}
              fullState={state}
              autoBackups={autoBackups}
              onUpdatePreferences={handleUpdatePreferences}
              onCreateSnapshot={handleCreateSnapshot}
              onRestoreState={handleRestoreState}
              onResetAll={handleResetAll}
            />
          )}

          {view.name === 'course' && selectedCourse && selectedSection && (
            <SectionWorkspace onDropPdf={async file=>{
                const id=selectedCourse.id
                const old=state.fileRecords.find(r=>r.courseId===id&&r.name===file.name&&r.size===file.size&&r.lastModified===file.lastModified)
                const lecture=old&&state.lectures.find(l=>l.sourceDocIds.some(docId=>old.extractedDocIds.includes(docId)))
                const prior=lecture&&state.sections.find(part=>part.lectureId===lecture.id)
                if(prior){openCourse(id,prior.id);return}
                const {record,docs}=await extractSingleFile(file,id)
                if(!docs.length)throw Error(record.error||'Could not read this PDF.')
                const first=await handleProcessUploadedFiles(id,[file],[record],docs)
                if(first)openCourse(id,first)
              }}
              key={selectedSection.id+':'+resetVersion}
              onClear={mode=>{

                for(const s of state.sections.filter(s=>s.lectureId===selectedSection.lectureId)){
                  try{sessionStorage.removeItem('place-'+s.id)}catch{ /* optional */ }
                }
                setState(prev=>clearLecture(prev,selectedSection.lectureId,mode))
                setResetVersion(v=>v+1)
              }}
              library={{docs:state.documents.filter(d=>d.courseId===selectedCourse.id),files:courseFiles[selectedCourse.id]??[],records:state.fileRecords,save:handleUpdateDocument}}
              renameLecture={(id,title)=>setState(prev=>({...prev,lectures:prev.lectures.map(l=>l.id===id?{...l,title}:l)}))}
              onSettings={()=>openView('settings')}
              onDeleteMessage={messageId=>{setState(prev=>{
                const ids=new Set(prev.sections.filter(s=>s.lectureId===selectedSection.lectureId).map(s=>s.id))
                return {...prev,tutorThreads:Object.fromEntries(Object.entries(prev.tutorThreads).map(([key,list])=>
                  [key,ids.has(key.split('::')[0])?list.filter(m=>m.id!==messageId):list]))}
              })}}
              deleteLecture={id=>{

                setState(prev=>removeLectures(prev,[id]))
                openCourse(selectedCourse.id)
              }}
              lectures={state.lectures.filter(l=>l.courseId===selectedCourse.id)}
              threads={state.tutorThreads}
              onNavigateSection={id=>openCourse(selectedCourse.id,id)}
              onDashboard={()=>openView('dashboard')}
              course={selectedCourse}
              section={selectedSection}
              relatedSections={state.sections.filter(s=>s.courseId===selectedCourse.id)}
              aiConfig={state.preferences.ai}
              attempts={state.attempts}
              weakConcepts={state.weakConcepts}
              tutorThread={state.tutorThreads[selectedSection.id] ?? []}
              onBackToCourse={() => openCourse(selectedCourse.id)}
              onUpdateSection={handleUpdateSection}
              onRecordAttempt={handleRecordAttempt}
              onUpdateTutorThread={handleUpdateTutorThread}
              onLogActivity={(text) => logActivity(selectedCourse.id, text)}
            />
          )}

          {view.name === 'course' && selectedCourse && !selectedSection && (
            <CourseWorkspace key={selectedCourse.id}
              course={selectedCourse}
              aiConfig={state.preferences.ai}
              files={courseFiles[selectedCourse.id] ?? []}
              fileRecords={state.fileRecords}
              documents={state.documents}
              lectures={state.lectures}
              sections={state.sections}
              chatKeys={Object.keys(state.tutorThreads)}
              attempts={state.attempts}
              onBack={() => openView('dashboard')}
              onUpdateCourse={handleUpdateCourse}
              onDeleteCourse={handleDeleteCourse}
              onProcessUploadedFiles={handleProcessUploadedFiles}
              onCreateCourseFromZip={handleCreateCourseFromZip}
              onReplaceFile={() => {}}
              onDeleteLecture={id=>{setState(prev=>removeLectures(prev,[id]))}}
              onRemoveFile={(fileId,linked) =>
                handleRemoveFile(selectedCourse.id, fileId,linked)
              }
              onUpdateDocument={handleUpdateDocument}
              onSaveOrganisation={(lecs, secs) =>
                handleSaveOrganisation(selectedCourse.id, lecs, secs)
              }
              onOpenSection={(secId) => openCourse(selectedCourse.id, secId)}
            />
          )}

          {view.name === 'course' && !selectedCourse && (
            <section>
              <h1 className="page-title" tabIndex={-1}>
                Course unavailable
              </h1>
              <p className="page-subtitle">
                That course is not in the course list.
              </p>
              <button
                type="button"
                className="button button-spaced"
                onClick={() => openView('dashboard')}
              >
                Back to dashboard
              </button>
            </section>
          )}
          </Suspense>
          </ViewBoundary>
        </div>
      </main>
    </div>
  )
}

export default App
