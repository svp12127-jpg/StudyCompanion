import {safeEndpoint} from '../data/endpoint'
import {puterConfig} from '../ai/puter'
import { useEffect,useRef,useState } from 'react'
import { proxyConfig } from '../ai/connection'
import { getSessionApiKey, setSessionApiKey } from '../ai/aiClient'
import type { BackupSnapshot, PersistedStudyState } from '../data/storage'
import { validateBackupPayload } from '../data/storage'
import { sectionPercent,questionCounts } from '../data/studyData'
import type {
  AIProviderType,
  AppPreferences,
  Course,
  CourseMetrics,
  QuestionAttempt,
  WeakConcept,
} from '../types'
import { ProgressMeter } from './ProgressMeter'
import './Views.css'

type ProgressViewProps = {
  courses: Course[]
  metricsByCourse: Record<string, CourseMetrics>
  attempts: QuestionAttempt[]
  weakConcepts: WeakConcept[]
  onOpenCourse: (courseId: Course['id']) => void
}

export function ProgressView({
  courses,
  metricsByCourse,
  attempts,
  weakConcepts,
  onOpenCourse,
}: ProgressViewProps) {
  const totalReasoningSteps = attempts.reduce((sum, a) => sum + a.steps.length, 0)
  const {attempted,solved:solvedCount}=questionCounts(attempts)
  const unresolvedWeak = weakConcepts.filter((w) => !w.resolved).length

  return (
    <section className="simple-view">
      <header className="page-header">
        <h1 className="page-title" tabIndex={-1}>
          Progress
        </h1>
        <p className="page-subtitle">
          Tracked directly from your actual sections, reasoning attempts, and weak
          concepts. No simulated metrics.
        </p>
      </header>

      <dl className="stats" style={{ marginBottom: '28px' }}>
        <div className="stat">
          <dt>Questions attempted</dt>
          <dd>{attempted}</dd>
        </div>
        <div className="stat">
          <dt>Reasoning steps submitted</dt>
          <dd>{totalReasoningSteps}</dd>
        </div>
        <div className="stat">
          <dt>Solved independently</dt>
          <dd>{solvedCount}</dd>
        </div>
        <div className="stat">
          <dt>Active weak concepts</dt>
          <dd>{unresolvedWeak}</dd>
        </div>
      </dl>

      <ul className="progress-list">
        {courses.map((course) => {
          const metrics = metricsByCourse[course.id] ?? {
            sectionCount: 0,
            sectionsCompleted: 0,
            lectureCount: 0,
            questionsAttempted: 0,
            currentSectionTitle: '',
          }
          const percent = sectionPercent(metrics)

          return (
            <li key={course.id}>
              <button
                type="button"
                className="progress-row"
                data-accent={course.accent}
                onClick={() => onOpenCourse(course.id)}
              >
                <span className="progress-name">
                  <span className="progress-dot" aria-hidden="true" />
                  {course.name}
                </span>

                <span className="progress-meter" aria-hidden="true">
                  <ProgressMeter value={percent} />
                </span>

                <span className="progress-meta">
                  {metrics.sectionsCompleted} of {metrics.sectionCount}
                  <span aria-hidden="true"> · </span>
                  {percent}% · {metrics.questionsAttempted} Qs
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

type SettingsViewProps = {
  preferences: AppPreferences
  fullState: PersistedStudyState
  autoBackups: BackupSnapshot[]
  onUpdatePreferences: (prefs: AppPreferences) => void
  onCreateSnapshot: () => Promise<void>
  onRestoreState: (state: PersistedStudyState) => void
  onResetAll: () => void
}

export function SettingsView({
  preferences,
  fullState,
  autoBackups,
  onUpdatePreferences,
  onCreateSnapshot,
  onRestoreState,
  onResetAll,
}: SettingsViewProps) {
  const [name, setName] = useState(preferences.user.name)
  const [role, setRole] = useState(preferences.user.role)
  const [institution, setInstitution] = useState(preferences.user.institution)
  const [semester, setSemester] = useState(preferences.user.semester)

  const initialAI=preferences.ai.provider==='local-fallback'?puterConfig:preferences.ai
  const [provider, setProvider] = useState<AIProviderType>(initialAI.provider)
  const [endpoint, setEndpoint] = useState(initialAI.endpoint)
  const [model, setModel] = useState(initialAI.model)
  const [sendOnlySection, setSendOnlySection] = useState(
    preferences.ai.sendOnlyCurrentSection,
  )
  const [apiKey, setApiKey] = useState('')
  const reuseKey=provider===initialAI.provider && endpoint===initialAI.endpoint && !!getSessionApiKey()
  const [statusMsg, setStatusMsg] = useState<string | null>(null)

  function saveSettings(e: React.FormEvent) {
    e.preventDefault()
    const directMode=provider==='gemini'||provider==='openai-compatible'
    if(!safeEndpoint(endpoint.trim())){
      setStatusMsg('Use an HTTPS or loopback endpoint without embedded credentials, query parameters or fragments.')
      return
    }
    if(directMode&&!apiKey.trim()&&!reuseKey)return
    setSessionApiKey(directMode?(apiKey.trim()||getSessionApiKey()):'')
    setApiKey('')
    onUpdatePreferences({
      ...preferences,
      user: {
        name: name.trim() || 'Student',
        role: role.trim() || 'Student',
        institution: institution.trim() || 'IIIT Delhi',
        semester: semester.trim() || 'Semester 4',
      },
      ai: {
        provider,
        endpoint: endpoint.trim(),
        model: model.trim(),
        sendOnlyCurrentSection: sendOnlySection,
      },
    })
    setStatusMsg('Settings applied. Direct API keys stay in memory for this tab.')
  }

  function handleExportJson() {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'StudyCompanion',
      version: 2,
      state: fullState,
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `studycompanion-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    setStatusMsg('Exported JSON backup.')
  }

  const [busy,setBusy]=useState(false)
  const mounted=useRef(false)
  useEffect(()=>{
    mounted.current=true
    return ()=>{mounted.current=false}
  },[])
  async function snapshot(restore?:PersistedStudyState){
    if(busy||!mounted.current)return
    if(restore&&!window.confirm('Replace study data? A snapshot will be saved first. Original files and AI settings will stay on this device.'))return
    setBusy(true)
    setStatusMsg('Saving snapshot…')
    try{
      await onCreateSnapshot()
      if(!mounted.current)return
      if(restore)onRestoreState(restore)
      else setStatusMsg('Local snapshot saved.')
    }catch{setStatusMsg('Could not save a snapshot. No data was replaced.')}
    finally{setBusy(false)}
  }

  async function handleImportJson(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    try {
      setBusy(true)
      setStatusMsg('Reading backup…')
      const text = await file.text()
      if(!mounted.current)return
      const parsed = JSON.parse(text)
      const validated = validateBackupPayload(parsed)
      if (!validated) {
        setStatusMsg('Invalid backup file format.')
        return
      }
      setStatusMsg('')
      await snapshot(validated)
    } catch {
      setStatusMsg('Could not read this JSON backup. Your current data was kept.')
    }finally{setBusy(false)}
  }

  return (
    <section className="simple-view">
      <header className="page-header">
        <h1 className="page-title" tabIndex={-1}>
          Settings &amp; Backups
        </h1>
        <p className="page-subtitle">
          Study data stays in this browser. Courses use IndexedDB; Companion chats, timer sessions and sound preferences use local storage. Configure
          your AI provider, privacy scope, and backups below.
        </p>
      </header>

      {statusMsg && <p role="status" className="sw-notice">{statusMsg}</p>}

      <form className="cw-edit-form" onSubmit={saveSettings}>
        <h2>Profile</h2>
        <div className="cw-edit-row">
          <label>
            Name
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            Role / Program
            <input value={role} onChange={(e) => setRole(e.target.value)} />
          </label>
        </div>
        <div className="cw-edit-row">
          <label>
            Institution
            <input
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
            />
          </label>
          <label>
            Semester
            <input
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
            />
          </label>
        </div>

        <h2 style={{ marginTop: '12px' }}>AI Provider &amp; Privacy</h2>
        <button className="button" type="button" onClick={()=>{setProvider('proxy');setEndpoint(proxyConfig.endpoint);setModel('auto');setApiKey('')}}>Use my server/.env key</button>
        {provider==='proxy'&&<small>Save settings, then choose Tutor → Test connection. No session key is needed.</small>}
        <label>
          Provider Mode
          <select
            value={provider}
            onChange={(e) => {
              const next = e.target.value as AIProviderType
              setApiKey('')
              setProvider(next)
              if(next==='puter'){setEndpoint('');setModel(puterConfig.model)}else if (next === 'proxy') {
                setEndpoint('http://127.0.0.1:8787/api/ai')
                setModel('auto')
              } else if (next === 'ollama') {
                setEndpoint('http://localhost:11434')
                setModel('llama3.1')
              } else if (next === 'openai-compatible') {
                setEndpoint('https://api.openai.com/v1')
                setModel('gpt-4o-mini')
              } else if (next === 'gemini') {
                setEndpoint('')
                setModel('gemini-2.5-flash')
              }
            }}
          >
            <option value="puter">Puter · GPT-5 mini (sign in from Tutor)</option>
            <option value="proxy">
              Online AI via local proxy (server/.env)
            </option>
            <option value="ollama">Ollama (100% local LLM on your laptop)</option>
            <option value="gemini">Gemini Direct (in-memory session key)</option>
            <option value="openai-compatible">
              OpenAI-compatible Direct (in-memory session key)
            </option>
          </select>
        </label>

        {provider !== 'local-fallback' && provider !== 'puter' && (
          <div className="cw-edit-row">
            {provider !== 'gemini' && (
              <label>
                Endpoint URL
                <input
                  value={endpoint}
                  onChange={(e) => {setEndpoint(e.target.value);setApiKey('')}}
                />
              </label>
            )}
            <label>
              Model Name
              <input value={model} onChange={(e) => setModel(e.target.value)} />
            </label>
          </div>
        )}

        {(provider === 'gemini' || provider === 'openai-compatible') && (
          <label>
            Session API Key · required for direct mode
            {!reuseKey&&!apiKey.trim()&&<small role="alert">Missing key. If you already edited server/.env, use the button above instead.</small>}
            <input
              required={!reuseKey} autoComplete="off" type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={reuseKey?'Session key active · type to replace':'Required again after a refresh'}
            />
          </label>
        )}

        <label style={{ flexDirection: 'row', alignItems: 'center', gap: '8px' }}>
          <input
            type="checkbox"
            checked={sendOnlySection}
            onChange={(e) => setSendOnlySection(e.target.checked)}
          />
          <span>
            Privacy guard: send ONLY the active lecture&apos;s notes (never full ZIPs
            or unrelated courses). Turn off to include relevant course notes and recurring mistake topics from other lectures in this course.
          </span>
        </label>

        <button type="submit" className="button button-primary">
          Save settings
        </button>
      </form>

      <div className="cw-edit-form">
        <h2>Backups &amp; Data Restoration</h2>
        <p className="cw-muted">
          Automatic snapshots are saved locally in IndexedDB. You can also export
          a portable JSON backup of your courses, extracted text, organisation,
          summaries, questions, and progress. These backups currently exclude original files, Companion chats, timer sessions, and sound preferences.
        </p>

        <div className="sw-q-actions">
          <button type="button" className="button" onClick={handleExportJson}>
            Export JSON backup
          </button>
          <button type="button" className="button" disabled={busy} onClick={()=>snapshot()}>
            Save local snapshot now
          </button>
          <label className="button" style={{ cursor: 'pointer' }}>
            Import JSON backup
            <input
              type="file"
              accept=".json"
              onChange={handleImportJson}
              className="import-control" disabled={busy}
            />
          </label>
          <button
            type="button"
            className="button button-danger" disabled={busy}
            onClick={() => {
              if (
                window.confirm(
                  'Delete study data and original uploads and reset settings? Snapshots, Companion chats, timers and sound preferences are separate. Export a backup first.',
                )
              ) {
                onResetAll()
              }
            }}
          >
            Reset study data
          </button>
        </div>

        {autoBackups.length > 0 && (
          <div style={{ marginTop: '12px' }}>
            <h3>Recent Local Snapshots</h3>
            <ul className="rev-list" style={{ marginTop: '8px' }}>
              {autoBackups.map((snap) => (
                <li key={snap.id} className="rev-card">
                  <span>
                    {snap.label} · {new Date(snap.createdAt).toLocaleString()} (
                    {snap.state.courses.length} courses, {snap.state.sections.length}{' '}
                    sections)
                  </span>
                  <button
                    type="button"
                    className="button"
                    disabled={busy} onClick={() => {
                      const validated=validateBackupPayload(snap.state)
                      if(validated)void snapshot(validated)
                      else setStatusMsg('This snapshot is invalid.')
                    }}
                  >
                    Restore
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}
