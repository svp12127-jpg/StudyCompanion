import { MockExam } from './MockExam'
import { useEffect, useState } from 'react'
import { attemptOutcome, prioritiseQuestions } from '../data/learningProgress'
import { SourceEvidence } from './SourceEvidence'
import { evaluateReasoningAttempt } from '../ai/tutorEngine'
import type {
  AIConfig,
  Course,
  Lecture,
  PracticeMode,
  PracticeQuestion,
  QuestionAttempt,
  Section,
  WeakConcept,
} from '../types'
import './PracticeAndRevision.css'

type PracticeViewProps = {
  courses: Course[]
  lectures: Lecture[]
  sections: Section[]
  attempts: QuestionAttempt[]
  weakConcepts: WeakConcept[]
  aiConfig: AIConfig
  onRecordAttempt: (attempt: QuestionAttempt, newWeakConcepts: string[]) => void
  onOpenSection: (courseId: string, sectionId: string) => void
  onLogActivity: (courseId: string, text: string) => void
}

const modeInfo: { id: PracticeMode; title: string; description: string }[] = [
  {
    id: 'quick-10',
    title: 'Quick 10-minute practice',
    description: 'Short focused set of up to 3 questions with a 10-minute timer.',
  },
  {
    id: 'full-lecture',
    title: 'Full lecture practice',
    description: 'All questions from every section in a chosen lecture.',
  },
  {
    id: 'weak-concepts',
    title: 'Weak-concept practice',
    description: 'Targets questions linked to concepts where your reasoning previously broke.',
  },
  {
    id: 'mixed-review',
    title: 'Mixed review (studied sections)',
    description: 'Interleaved questions from sections you have already studied or completed.',
  },
  {
    id: 'exam-style',
    title: 'Mock exam',
    description: '30 minutes, up to eight questions. Review solutions and score yourself at the end.',
  },
]

export function PracticeView({
  courses,
  lectures,
  sections,
  attempts,
  weakConcepts,
  aiConfig,
  onRecordAttempt,
  onOpenSection,
  onLogActivity,
}: PracticeViewProps) {
  const [selectedMode, setSelectedMode] = useState<PracticeMode>('quick-10')
  const [selectedCourseId, setSelectedCourseId] = useState<string>(courses[0]?.id ?? '')
  const [selectedLectureId, setSelectedLectureId] = useState<string>('')
  const [sessionQuestions, setSessionQuestions] = useState<PracticeQuestion[]>([])
  const [activeSessionMode, setActiveSessionMode] = useState<PracticeMode | null>(null)
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null)

  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [evaluatingId, setEvaluatingId] = useState<string | null>(null)
  const [hintLevel, setHintLevel] = useState<Record<string, number>>({})

  const courseLectures = lectures.filter((l) => l.courseId === selectedCourseId)

  useEffect(() => {
    if (secondsLeft === null || secondsLeft <= 0) return
    const timer = window.setInterval(() => {
      setSecondsLeft((s) => (s !== null && s > 0 ? s - 1 : 0))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [secondsLeft])

  const [session,setSession]=useState(0)
  function startSession() {
    setSession(n=>n+1)
    const allQuestions = prioritiseQuestions(sections.flatMap(s=>s.questions).filter(q=>!q.needsReview && (!selectedCourseId || q.courseId===selectedCourseId)), attempts, weakConcepts)
    let picked: PracticeQuestion[] = []

    if (selectedMode === 'quick-10') {
      const pool = selectedCourseId
        ? allQuestions.filter((q) => q.courseId === selectedCourseId)
        : allQuestions
      picked = pool.slice(0, 3)
      setSecondsLeft(600)
    } else if (selectedMode === 'full-lecture') {
      const lecId = selectedLectureId || courseLectures[0]?.id
      const lecSectionIds = new Set(
        sections.filter((s) => s.lectureId === lecId).map((s) => s.id),
      )
      picked = allQuestions.filter((q) => lecSectionIds.has(q.sectionId))
      setSecondsLeft(null)
    } else if (selectedMode === 'weak-concepts') {
      const unresolved = weakConcepts.filter(w=>!w.resolved)
      const failedIds = new Set(
        attempts
          .filter((a) => ['partial','incorrect','revealed'].includes(a.outcome))
          .map((a) => a.questionId),
      )
      picked = allQuestions.filter(
        (q) =>
          failedIds.has(q.id) ||
          q.keyConcepts.some((k) =>
            unresolved.some(w=> w.courseId===q.courseId && w.sectionId===q.sectionId && k.toLowerCase().trim()===w.concept.toLowerCase().trim()),
          ),
      )
      setSecondsLeft(null)
    } else if (selectedMode === 'mixed-review') {
      const studiedIds = new Set(
        sections.filter((s) => s.completed || s.studiedAt).map((s) => s.id),
      )
      picked = allQuestions.filter((q) => studiedIds.has(q.sectionId)).slice(0, 6)
      setSecondsLeft(null)
    } else if (selectedMode === 'exam-style') {
      const pool = selectedCourseId
        ? allQuestions.filter((q) => q.courseId === selectedCourseId)
        : allQuestions
      picked = pool.slice(0, 8)
      setSecondsLeft(null)
    }

    setSessionQuestions(picked)
    setActiveSessionMode(selectedMode)
  }

  async function submitReasoning(q: PracticeQuestion) {
    const text = (drafts[q.id] ?? '').trim()
    if (!text || evaluatingId || q.needsReview) return
    const course = courses.find((c) => c.id === q.courseId)
    const section = sections.find((s) => s.id === q.sectionId)
    if (!course || !section) return

    setEvaluatingId(q.id)
    try {
      const existing = attempts.find((a) => a.questionId === q.id)
      const prevSteps = existing?.steps ?? []

      const { step, weakConcepts: detected } = await evaluateReasoningAttempt({
        config: aiConfig,
        course,
        section,
        question: q,
        previousSteps: prevSteps,
        studentReasoning: text,
      })

      const now = Date.now()
      const nextAttempt: QuestionAttempt = existing
        ? {
            ...existing,
            mode: activeSessionMode ?? 'section',
            steps: [...prevSteps, step],
            outcome: attemptOutcome(step,existing?.outcome),
            weakConceptsIdentified: Array.from(
              new Set([...existing.weakConceptsIdentified, ...detected]),
            ),
            updatedAt: now,
          }
        : {
            id: `att-${now}-${Math.random().toString(36).slice(2, 6)}`,
            questionId: q.id,
            sectionId: q.sectionId,
            courseId: q.courseId,
            mode: activeSessionMode ?? 'section',
            steps: [step],
            revealedSolution: false,
            outcome: attemptOutcome(step),
            weakConceptsIdentified: detected,
            createdAt: now,
            updatedAt: now,
          }

      onRecordAttempt(nextAttempt, detected)
      setDrafts((prev) => ({ ...prev, [q.id]: '' }))
      onLogActivity(course.id, `Practised "${section.title}" (${activeSessionMode})`)
    } finally {
      setEvaluatingId(null)
    }
  }

  function revealSolution(q: PracticeQuestion) {
    const existing = attempts.find((a) => a.questionId === q.id)
    const now = Date.now()
    const nextAttempt: QuestionAttempt = existing
      ? {
          ...existing,
          revealedSolution: true,
          outcome: existing.outcome === 'correct' ? 'correct' : 'revealed',
          updatedAt: now,
        }
      : {
          id: `att-${now}-${Math.random().toString(36).slice(2, 6)}`,
          questionId: q.id,
          sectionId: q.sectionId,
          courseId: q.courseId,
          mode: activeSessionMode ?? 'section',
          steps: [],
          revealedSolution: true,
          outcome: 'revealed',
          weakConceptsIdentified: q.keyConcepts,
          createdAt: now,
          updatedAt: now,
        }
    onRecordAttempt(nextAttempt, [])
  }

  function formatTimer(secs: number): string {
    const m = Math.floor(secs / 60)
    const s = secs % 60
    return `${m}:${String(s).padStart(2, '0')}`
  }

  return (
    <section className="practice-view">
      <header className="page-header">
        <h1 className="page-title" tabIndex={-1}>
          Practice
        </h1>
        <p className="page-subtitle">
          Choose a practice mode. Question types and marks remain hidden until you
          submit an attempt.
        </p>
      </header>

      <div className="pv-mode-grid">
        {modeInfo.map((m) => (
          <button
            key={m.id}
            type="button"
            className={`pv-mode-card ${selectedMode === m.id ? 'is-selected' : ''}`}
            onClick={() => setSelectedMode(m.id)}
          >
            <strong>{m.title}</strong>
            <span>{m.description}</span>
          </button>
        ))}
      </div>

      <div className="pv-controls">
        {(selectedMode === 'quick-10' ||
          selectedMode === 'full-lecture' ||
          selectedMode === 'exam-style') && (
          <label>
            Course
            <select
              value={selectedCourseId}
              onChange={(e) => {
                setSelectedCourseId(e.target.value)
                setSelectedLectureId('')
              }}
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {selectedMode === 'full-lecture' && (
          <label>
            Lecture
            <select
              value={selectedLectureId || courseLectures[0]?.id || ''}
              onChange={(e) => setSelectedLectureId(e.target.value)}
            >
              {courseLectures.length === 0 ? (
                <option value="">No lectures organised yet</option>
              ) : (
                courseLectures.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.title}
                  </option>
                ))
              )}
            </select>
          </label>
        )}

        <button type="button" className="button button-primary" onClick={startSession}>
          Start practice session
        </button>
      </div>

      {activeSessionMode && (
        <div className="pv-session">
          <div className="pv-session-head">
            <h2>
              {modeInfo.find((m) => m.id === activeSessionMode)?.title} (
              {sessionQuestions.length} questions)
            </h2>
            {secondsLeft !== null && (
              <span className="pv-timer">
                {secondsLeft > 0 ? `Time left: ${formatTimer(secondsLeft)}` : '10:00 elapsed'}
              </span>
            )}
          </div>

          {sessionQuestions.length === 0 ? (
            <p className="cw-empty-hint">
              No matching questions found for this mode yet. Upload lecture notes,
              organise sections, and generate study materials inside a course first.
            </p>
          ) : (
            activeSessionMode==='exam-style'?<MockExam key={session} questions={sessionQuestions}/>:sessionQuestions.map((q, idx) => {
              const attempt = attempts.find((a) => a.questionId === q.id)
              const showMeta = Boolean(
                attempt && attempt.steps.length > 0,
              )
              const course = courses.find((c) => c.id === q.courseId)
              const section = sections.find((s) => s.id === q.sectionId)
              const curHint = hintLevel[q.id] ?? 0

              return (
                <div className="sw-question-card" key={q.id}>
                  <div className="sw-q-header">
                    <span className="sw-q-num">
                      Question {idx + 1} · {course?.name ?? ''}
                    </span>
                    {showMeta && (
                      <span className="sw-q-meta">
                        {q.type} · {q.marks} marks
                      </span>
                    )}
                  </div>

                  <p className="sw-q-prompt">{q.prompt}</p>
                  <SourceEvidence evidence={q.evidence} showExcerpts={showMeta} />

                  {attempt?.steps.map((s, sIdx) => (
                    <div
                      key={sIdx}
                      className={`sw-step ${s.isCorrect ? 'is-correct' : 'is-needs-work'}`}
                    >
                      <p>
                        <strong>Your reasoning:</strong> {s.reasoning}
                      </p>
                      <p>
                        <strong>Right:</strong> {s.whatWasRight}
                      </p>
                      {s.breakPoint && (
                        <p>
                          <strong>Break point:</strong> {s.breakPoint}
                        </p>
                      )}
                      <p>
                        <strong>Feedback ({s.verdict ?? (s.isCorrect ? 'correct' : 'needs review')}):</strong> {s.feedback}
                      </p>
                      {s.hintGiven && !s.isCorrect && (
                        <p className="sw-step-hint">
                          <strong>Hint:</strong> {s.hintGiven}
                        </p>
                      )}
                    </div>
                  ))}

                  <textarea
                    className="sw-textarea"
                    rows={3}
                    placeholder="Write your step-by-step reasoning..."
                    value={drafts[q.id] ?? ''}
                    onChange={(e) =>
                      setDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                    }
                  />

                  <div className="sw-q-actions">
                    <button
                      type="button"
                      className="button button-primary"
                      disabled={Boolean(evaluatingId) || !(drafts[q.id] ?? '').trim()}
                      onClick={() => submitReasoning(q)}
                    >
                      {evaluatingId === q.id ? 'Checking...' : 'Check reasoning'}
                    </button>

                    {q.hints.length > 0 && curHint < q.hints.length && (
                      <button
                        type="button"
                        className="button"
                        onClick={() =>
                          setHintLevel((prev) => ({ ...prev, [q.id]: curHint + 1 }))
                        }
                      >
                        Hint
                      </button>
                    )}

                    {!attempt?.revealedSolution && (
                      <button
                        type="button"
                        className="button"
                        onClick={() => revealSolution(q)}
                      >
                        Reveal solution
                      </button>
                    )}

                    {section && (
                      <button
                        type="button"
                        className="button"
                        onClick={() => onOpenSection(q.courseId, q.sectionId)}
                      >
                        Open section
                      </button>
                    )}
                  </div>

                  {curHint > 0 && (
                    <div className="sw-hints-box">
                      {q.hints.slice(0, curHint).map((h, i) => (
                        <p key={i}>
                          <strong>Hint {i + 1}:</strong> {h}
                        </p>
                      ))}
                    </div>
                  )}

                  {attempt?.revealedSolution && (
                    <div className="sw-solution-box">
                      <h4>Solution</h4>
                      <p>{q.solution}</p>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      )}
    </section>
  )
}

type RevisionViewProps = {
  courses: Course[]
  sections: Section[]
  attempts: QuestionAttempt[]
  weakConcepts: WeakConcept[]
  onOpenSection: (courseId: string, sectionId: string) => void
  onResolveWeakConcept: (conceptId: string) => void
}

export function RevisionView({
  courses,
  sections,
  attempts,
  weakConcepts,
  onOpenSection,
  onResolveWeakConcept,
}: RevisionViewProps) {
  const unresolvedWeak = weakConcepts
    .filter((w) => !w.resolved)
    .sort((a, b) => b.mistakeCount - a.mistakeCount)

  const struggledAttempts = attempts.filter(
    (a) => a.outcome === 'partial' || a.outcome === 'incorrect' || a.outcome === 'revealed',
  )

  const sectionsToRevisit = sections.filter((s) =>
    struggledAttempts.some((a) => a.sectionId === s.id),
  )

  return (
    <section className="revision-view">
      <header className="page-header">
        <h1 className="page-title" tabIndex={-1}>
          Revision
        </h1>
        <p className="page-subtitle">
          Concepts and sections flagged from your actual attempts. Nothing is
          auto-scheduled — you decide when and what to revise.
        </p>
      </header>
      <details className="daily"><summary>Mistake notebook</summary>
        {!attempts.some(a=>a.steps.some(s=>s.verdict==='incorrect'||s.verdict==='partial')) && <p>Checked mistakes will appear here.</p>}
        {attempts.flatMap(a=>a.steps.filter(s=>s.verdict==='incorrect'||s.verdict==='partial').map((s,i)=>{
          const section=sections.find(x=>x.id===a.sectionId)
          return <article key={a.id+i} className="sw-question-card">
            <strong>{section?.questions.find(q=>q.id===a.questionId)?.prompt??section?.title}</strong>
            <p>{s.reasoning}</p><p>{s.breakPoint}</p><p>{s.feedback}</p>
            <button className="button" onClick={()=>onOpenSection(a.courseId,a.sectionId)}>Return to lecture</button>
          </article>
        }))}
      </details>


      {sections.some(s=>s.savedForRevision) && <div className="rev-block"><h2>Saved for revision</h2>
        {sections.filter(s=>s.savedForRevision).map(s=><button className="button" key={s.id} onClick={()=>onOpenSection(s.courseId,s.id)}>{courses.find(c=>c.id===s.courseId)?.name} · {s.title}</button>)}
      </div>}
      <div className="rev-block">
        <h2>Recurring Weak Concepts ({unresolvedWeak.length})</h2>
        {unresolvedWeak.length === 0 ? (
          <p className="cw-muted">
            No unresolved weak concepts yet. As you practise and submit reasoning,
            any recurring gaps will appear here.
          </p>
        ) : (
          <ul className="rev-list">
            {unresolvedWeak.map((wc) => {
              const course = courses.find((c) => c.id === wc.courseId)
              const section = sections.find((s) => s.id === wc.sectionId)
              return (
                <li key={wc.id} className="rev-card">
                  <div>
                    <strong>{wc.concept}</strong>
                    <p className="cw-muted">
                      {course?.name} · {section?.title} · {wc.mistakeCount} mistake(s) · {wc.successfulRetries ?? 0}/2 distinct correct questions without solution reveal
                    </p>
                    {wc.examples.length>0 && <details><summary>Review previous reasoning</summary><ul>{wc.examples.map((example,i)=><li key={i}>{example}</li>)}</ul></details>}
                  </div>
                  <div className="rev-actions">
                    {section && (
                      <button
                        type="button"
                        className="button"
                        onClick={() => onOpenSection(wc.courseId, wc.sectionId)}
                      >
                        Revise section
                      </button>
                    )}
                    <button
                      type="button"
                      className="button"
                      onClick={() => onResolveWeakConcept(wc.id)}
                    >
                      Mark resolved
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div className="rev-block">
        <h2>Sections to Revisit ({sectionsToRevisit.length})</h2>
        {sectionsToRevisit.length === 0 ? (
          <p className="cw-muted">No sections currently flagged for revision.</p>
        ) : (
          <ul className="rev-list">
            {sectionsToRevisit.map((sec) => {
              const course = courses.find((c) => c.id === sec.courseId)
              const count = struggledAttempts.filter(
                (a) => a.sectionId === sec.id,
              ).length
              return (
                <li key={sec.id} className="rev-card">
                  <div>
                    <strong>{sec.title}</strong>
                    <p className="cw-muted">
                      {course?.name} · {count} question(s) needed hints or solution reveal
                    </p>
                  </div>
                  <button
                    type="button"
                    className="button"
                    onClick={() => onOpenSection(sec.courseId, sec.id)}
                  >
                    Open section
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
