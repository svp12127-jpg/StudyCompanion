import { useState } from 'react'
import { formatRelativeTime } from '../data/studyData'
import {
  courseAccents,
  type Activity,
  type Course,
  type CourseAccent,
  type CourseMetrics,
} from '../types'
import { CourseCard } from './CourseCard'
import './Dashboard.css'

type DashboardProps = {
  name?:string
  planner?:React.ReactNode
  recentCourse?:string
  courses: Course[]
  metricsByCourse: Record<string, CourseMetrics>
  activity: Activity[]
  onOpenCourse: (courseId: Course['id'],section?:string) => void
  onAddCourse: (name: string, description: string, accent: CourseAccent) => void
}

export function Dashboard({
  courses,planner,recentCourse,name,
  metricsByCourse,
  activity,
  onOpenCourse,
  onAddCourse,
}: DashboardProps) {
  const [adding, setAdding] = useState(false)
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [newAccent, setNewAccent] = useState<CourseAccent>('violet')

  const totalSectionsCompleted = courses.reduce(
    (sum, c) => sum + (metricsByCourse[c.id]?.sectionsCompleted ?? 0),
    0,
  )
  const totalQuestionsAttempted = courses.reduce(
    (sum, c) => sum + (metricsByCourse[c.id]?.questionsAttempted ?? 0),
    0,
  )

  const activeCourse = courses.find(c=>c.id===recentCourse)??courses.find(
    (c) => (metricsByCourse[c.id]?.currentSectionTitle ?? '') !== '',
  )
  const activeMetrics = activeCourse ? metricsByCourse[activeCourse.id] : null

  function handleCreateCourse(e: React.FormEvent) {
    e.preventDefault()
    if (!newName.trim()) return
    onAddCourse(newName.trim(), newDesc.trim(), newAccent)
    setNewName('')
    setNewDesc('')
    setAdding(false)
  }

  return (
    <div className="dashboard">
      <header className="page-header">
        <h1 className="page-title" tabIndex={-1}>
          {new Date().getHours()<12?'Good morning':new Date().getHours()<18?'Good afternoon':'Good evening'}{name&&name!=='Student'?', '+name.split(' ')[0]:''}
        </h1>
        <p className="page-subtitle">
          {activeCourse && activeMetrics
            ? `${courses.length} courses. Next up in ${activeCourse.name}: ${activeMetrics.currentSectionTitle}.`
            : 'Upload your lecture notes into a course to organise sections, practise reasoning, and study with your tutor.'}
        </p>
      </header>
      {planner}

      <section aria-labelledby="overview-heading">
        <h2 id="overview-heading" className="section-label">
          Study overview
        </h2>
        <dl className="stats">
          <div className="stat">
            <dt>Courses</dt>
            <dd>{courses.length}</dd>
          </div>
          <div className="stat">
            <dt>Sections completed</dt>
            <dd>{totalSectionsCompleted}</dd>
          </div>
          <div className="stat">
            <dt>Questions attempted</dt>
            <dd>{totalQuestionsAttempted}</dd>
          </div>
        </dl>
      </section>

      {activeCourse && activeMetrics && (
        <section aria-labelledby="continue-heading">
          <h2 id="continue-heading" className="section-label">
            Continue learning
          </h2>
          <div className="continue" data-accent={activeCourse.accent}>
            <div className="continue-copy">
              <p className="continue-course">{activeCourse.name}</p>
              <p className="continue-section">{activeMetrics.currentSectionTitle}</p>
              <p className="continue-time">
                {activeMetrics.sectionsCompleted} of {activeMetrics.sectionCount}{' '}
                sections completed
              </p>
            </div>
            <button
              type="button"
              className="button"
              onClick={() => onOpenCourse(activeCourse.id,activeCourse.currentSectionId??undefined)}
            >
              Resume
            </button>
          </div>
        </section>
      )}

      <section aria-labelledby="courses-heading">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '12px',
          }}
        >
          <h2 id="courses-heading" className="section-label">
            Courses
          </h2>
          <button
            type="button"
            className="button"
            onClick={() => setAdding((v) => !v)}
          >
            {adding ? 'Cancel' : '+ Add course'}
          </button>
        </div>

        {adding && (
          <form
            onSubmit={handleCreateCourse}
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              padding: '16px',
              marginBottom: '16px',
              background: 'var(--bg-raised)',
              border: '1px solid var(--border-strong)',
              borderRadius: 'var(--radius)',
            }}
          >
            <input
              type="text"
              placeholder="Course name (e.g. Operating Systems)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              required
              style={{
                padding: '8px 10px',
                borderRadius: '6px',
                border: '1px solid var(--border-strong)',
                background: 'var(--bg)',
                color: 'var(--text)',
                font: 'inherit',
              }}
            />
            <input
              type="text"
              placeholder="Short description (optional)"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              style={{
                padding: '8px 10px',
                borderRadius: '6px',
                border: '1px solid var(--border-strong)',
                background: 'var(--bg)',
                color: 'var(--text)',
                font: 'inherit',
              }}
            />
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              <label style={{ fontSize: '13px', color: 'var(--text-soft)' }}>
                Accent:{' '}
                <select
                  value={newAccent}
                  onChange={(e) => setNewAccent(e.target.value as CourseAccent)}
                  style={{
                    padding: '6px 8px',
                    borderRadius: '6px',
                    border: '1px solid var(--border-strong)',
                    background: 'var(--bg)',
                    color: 'var(--text)',
                  }}
                >
                  {courseAccents.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" className="button button-primary">
                Create course
              </button>
            </div>
          </form>
        )}

        <ul className="course-grid">
          {courses.map((course) => (
            <li key={course.id}>
              <CourseCard
                course={course}
                metrics={
                  metricsByCourse[course.id] ?? {
                    sectionCount: 0,
                    sectionsCompleted: 0,
                    lectureCount: 0,
                    questionsAttempted: 0,
                    currentSectionTitle: '',
                  }
                }
                onOpen={onOpenCourse}
              />
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="activity-heading">
        <h2 id="activity-heading" className="section-label">
          Recent activity
        </h2>

        {activity.length === 0 ? (
          <p>No activity yet. Your real study progress will appear here.</p>
        ) : (
          <ul className="activity-list">
            {activity.slice(0, 10).map((item) => {
              const course = courses.find((entry) => entry.id === item.courseId)
              if (!course) return null

              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className="activity-button"
                    data-accent={course.accent}
                    onClick={() => onOpenCourse(course.id)}
                  >
                    <span className="activity-dot" aria-hidden="true" />
                    <span className="activity-copy">
                      <span className="activity-text">{item.text}</span>
                      <span className="activity-course">{course.name}</span>
                    </span>
                    <span className="activity-time">
                      {formatRelativeTime(item.timestamp)}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
