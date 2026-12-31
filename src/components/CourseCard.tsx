import { sectionPercent } from '../data/studyData'
import type { Course, CourseMetrics } from '../types'
import { ProgressMeter } from './ProgressMeter'
import './CourseCard.css'

type CourseCardProps = {
  course: Course
  metrics: CourseMetrics
  onOpen: (courseId: Course['id']) => void
}

export function CourseCard({ course, metrics, onOpen }: CourseCardProps) {
  const hasSections = metrics.sectionCount > 0
  const percent = sectionPercent(metrics)

  const descriptionId = `${course.id}-description`
  const progressId = `${course.id}-progress`

  return (
    <article className="course-card" data-accent={course.accent}>
      <h3>
        <button
          type="button"
          className="course-title-button"
          aria-describedby={`${descriptionId} ${progressId}`}
          onClick={() => onOpen(course.id)}
        >
          {course.name}
        </button>
      </h3>

      <p className="course-description" id={descriptionId}>
        {course.description}
      </p>

      <div className="course-footer">
        {hasSections ? (
          <>
            <p className="course-progress-text" id={progressId}>
              <span>{percent}%</span>
              <span>
                {metrics.sectionsCompleted} of {metrics.sectionCount} sections
              </span>
            </p>

            <ProgressMeter
              value={percent}
              label={`${course.name} sections completed`}
            />
          </>
        ) : (
          <p className="course-progress-text" id={progressId}>
            <span>Not started</span>
          </p>
        )}
      </div>
    </article>
  )
}
