import { sectionPercent } from '../data/studyData'
import type {
  Course,
  CourseMetrics,
  PrimaryView,
  UserProfile,
} from '../types'
import './Sidebar.css'

type SidebarProps = {
  courses: Course[]
  metricsByCourse: Record<string, CourseMetrics>
  activeView: PrimaryView | 'course'
  selectedCourseId: Course['id'] | null
  user: UserProfile
  onNavigate: (view: PrimaryView) => void
  onOpenCourse: (courseId: Course['id']) => void
}

const primaryItems: { id: PrimaryView; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'practice', label: 'Practice' },
  { id: 'revision', label: 'Revision' },
]

const secondaryItems: { id: PrimaryView; label: string }[] = [
  { id: 'progress', label: 'Progress' },
  { id: 'settings', label: 'Settings' },
]

function initials(name: string): string {
  return (
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'SC'
  )
}

export function Sidebar({
  courses,
  metricsByCourse,
  activeView,
  selectedCourseId,
  user,
  onNavigate,
  onOpenCourse,
}: SidebarProps) {
  return (
    <aside id="study-navigation" className="sidebar" aria-label="Application">
      <div className="brand">
        <svg
          className="logo-mark"
          viewBox="0 0 24 24"
          width="22"
          height="22"
          aria-hidden="true"
        >
          <rect
            x="3"
            y="3.5"
            width="18"
            height="17"
            rx="2"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <path
            d="M7.5 8.5h9M7.5 12h9M7.5 15.5h5.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
        <p className="brand-name">Study Companion</p>
      </div>

      <button
        type="button"
        className="anxious-trigger"
        aria-current={activeView === 'support' ? 'page' : undefined}
        onClick={() => onNavigate('support')}
      >
        Support Space · I need a moment
      </button>

      <button
        type="button"
        className="breakroom-trigger"
        aria-current={activeView === 'breakroom' ? 'page' : undefined}
        onClick={() => onNavigate('breakroom')}
      >
        Break Room
      </button>

      <nav className="sidebar-nav" aria-label="Primary">
        <ul className="nav-list">
          {primaryItems.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className="nav-button"
                aria-current={activeView === item.id ? 'page' : undefined}
                onClick={() => onNavigate(item.id)}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>

        <h2 className="nav-label" id="my-courses-heading">
          My Courses
        </h2>
        <ul className="course-list" aria-labelledby="my-courses-heading">
          {courses.map((course) => {
            const metrics = metricsByCourse[course.id] ?? {
              sectionCount: 0,
              sectionsCompleted: 0,
              lectureCount: 0,
              questionsAttempted: 0,
              currentSectionTitle: '',
            }
            return (
              <li key={course.id}>
                <button
                  type="button"
                  className="course-button"
                  data-accent={course.accent}
                  aria-current={
                    selectedCourseId === course.id ? 'page' : undefined
                  }
                  onClick={() => onOpenCourse(course.id)}
                >
                  <span className="course-dot" aria-hidden="true" />
                  <span className="course-label">{course.name}</span>
                  <span className="course-percent">
                    {sectionPercent(metrics)}%
                  </span>
                </button>
              </li>
            )
          })}
        </ul>

        <ul className="nav-list nav-list-secondary">
          {secondaryItems.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className="nav-button"
                aria-current={activeView === item.id ? 'page' : undefined}
                onClick={() => onNavigate(item.id)}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <footer className="profile">
        <span className="avatar" aria-hidden="true">
          {initials(user.name)}
        </span>
        <span className="profile-text">
          <span className="profile-name">{user.name}</span>
          <span className="profile-role">{user.role}</span>
        </span>
      </footer>
    </aside>
  )
}
