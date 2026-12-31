import type { Course, QuestionAttempt, Section, WeakConcept } from '../types'

export type GentleNextStep = {
  courseId: string
  courseName: string
  sectionId: string
  sectionTitle: string
}

/**
 * Picks ONE low-friction place to resume studying. This only reads study data to
 * navigate; nothing here is sent anywhere or stored. It is shown only when the
 * user opens the optional "When I feel ready" card in Support Space.
 */
export function pickGentleNextStep(input: {
  courses: Course[]
  sections: Section[]
  attempts: QuestionAttempt[]
  weakConcepts: WeakConcept[]
}): GentleNextStep | null {
  const { courses, sections, attempts, weakConcepts } = input
  if (courses.length === 0 || sections.length === 0) return null

  const toStep = (section: Section | undefined): GentleNextStep | null => {
    if (!section) return null
    const course = courses.find((c) => c.id === section.courseId)
    if (!course) return null
    return {
      courseId: course.id,
      courseName: course.name,
      sectionId: section.id,
      sectionTitle: section.title,
    }
  }

  const unresolvedWeak = weakConcepts.find((w) => !w.resolved)
  if (unresolvedWeak) {
    const step = toStep(sections.find((s) => s.id === unresolvedWeak.sectionId))
    if (step) return step
  }

  const recentStruggle = [...attempts]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .find((a) => a.outcome === 'partial' || a.outcome === 'revealed')
  if (recentStruggle) {
    const step = toStep(sections.find((s) => s.id === recentStruggle.sectionId))
    if (step) return step
  }

  const recentStudied = [...sections]
    .filter((s) => !s.completed && s.studiedAt)
    .sort((a, b) => (b.studiedAt ?? 0) - (a.studiedAt ?? 0))[0]
  const studiedStep = toStep(recentStudied)
  if (studiedStep) return studiedStep

  return toStep(
    sections.find((s) => !s.completed && Boolean(s.summary)) ??
      sections.find((s) => !s.completed) ??
      sections[0],
  )
}
