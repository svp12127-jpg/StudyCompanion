import type {
  AppPreferences,
  Course,
  CourseAccent,
  CourseMetrics,
  Lecture,
  QuestionAttempt,
  Section,
  SubjectDomain,
} from '../types'

const now = Date.now()

export const defaultPreferences: AppPreferences = {
  user: {
    name: 'Student',
    role: 'B.Tech CSAM · Semester 4',
    institution: 'IIIT Delhi',
    semester: 'Semester 4',
  },
  ai: {
    provider: 'puter',
    endpoint: '',
    model: 'openai/gpt-5-mini',
    sendOnlyCurrentSection: true,
  },
}

export const defaultCourses: Course[] = [
  {
    id: 'abstract-algebra',
    name: 'Abstract Algebra',
    description: 'Groups, rings, fields, and proof construction.',
    accent: 'violet',
    subjectDomain: 'abstract-algebra',
    createdAt: now,
    updatedAt: now,
    currentSectionId: null,
  },
  {
    id: 'dbms',
    name: 'DBMS',
    description: 'Relational schemas, SQL, normalisation, and transactions.',
    accent: 'teal',
    subjectDomain: 'dbms',
    createdAt: now,
    updatedAt: now,
    currentSectionId: null,
  },
  {
    id: 'theory-of-computation',
    name: 'Theory of Computation',
    description: 'Automata, formal grammars, decidability, and reducibility.',
    accent: 'blue',
    subjectDomain: 'theory-of-computation',
    createdAt: now,
    updatedAt: now,
    currentSectionId: null,
  },
  {
    id: 'algorithms',
    name: 'Algorithms Design and Analysis',
    description: 'Algorithmic strategies, correctness proofs, and complexity.',
    accent: 'orange',
    subjectDomain: 'algorithms',
    createdAt: now,
    updatedAt: now,
    currentSectionId: null,
  },
  {
    id: 'mathematics-iv',
    name: 'Mathematics IV (ODE/PDE)',
    description: 'Ordinary and partial differential equations and boundary value problems.',
    accent: 'rose',
    subjectDomain: 'mathematics-iv',
    createdAt: now,
    updatedAt: now,
    currentSectionId: null,
  },
]

export function inferSubjectDomain(name: string): SubjectDomain {
  const lower = name.toLowerCase()
  if (lower.includes('algebra') || lower.includes('group') || lower.includes('ring')) {
    return 'abstract-algebra'
  }
  if (lower.includes('dbms') || lower.includes('database') || lower.includes('sql')) {
    return 'dbms'
  }
  if (
    lower.includes('computation') ||
    lower.includes('toc') ||
    lower.includes('automata') ||
    lower.includes('turing')
  ) {
    return 'theory-of-computation'
  }
  if (
    lower.includes('algorithm') ||
    lower.includes('ada') ||
    lower.includes('data structure')
  ) {
    return 'algorithms'
  }
  if (
    lower.includes('math') ||
    lower.includes('ode') ||
    lower.includes('pde') ||
    lower.includes('differential')
  ) {
    return 'mathematics-iv'
  }
  return 'general'
}

export function createCourseId(name: string, existingIds: string[]): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'course'

  if (!existingIds.includes(base)) return base

  let suffix = 2
  while (existingIds.includes(`${base}-${suffix}`)) {
    suffix++
  }
  return `${base}-${suffix}`
}

export function pickNextAccent(existing: Course[]): CourseAccent {
  const accents: CourseAccent[] = ['violet', 'teal', 'blue', 'orange', 'rose']
  return accents[existing.length % accents.length]
}

export function questionCounts(attempts:QuestionAttempt[]){
  const attempted=new Set<string>()
  const solved=new Set<string>()
  for(const attempt of attempts){
    if(!attempt.steps.length)continue
    const id=JSON.stringify([attempt.courseId,attempt.sectionId,attempt.questionId])
    attempted.add(id)
    if(attempt.outcome==='correct'&&!attempt.revealedSolution)solved.add(id)
  }
  return {attempted:attempted.size,solved:solved.size}
}

export function computeCourseMetrics(
  course: Course,
  lectures: Lecture[],
  sections: Section[],
  attempts: QuestionAttempt[],
): CourseMetrics {
  const courseLectures = lectures.filter((l) => l.courseId === course.id)
  const courseSections = sections.filter((s) => s.courseId === course.id)
  const completedCount = courseSections.filter((s) => s.completed).length
  const courseAttempts = attempts.filter((a) => a.courseId === course.id && a.steps.length > 0)

  const currentSection = courseSections.find((s) => s.id === course.currentSectionId)
    ?? courseSections.find((s) => !s.completed) ?? courseSections[0]

  return {
    lectureCount: courseLectures.length,
    sectionCount: courseSections.length,
    sectionsCompleted: completedCount,
    questionsAttempted: questionCounts(courseAttempts).attempted,
    currentSectionTitle: courseLectures.find(l=>l.id===currentSection?.lectureId)?.title ?? currentSection?.title ?? '',
  }
}

export function sectionPercent(metrics: Pick<CourseMetrics, 'sectionCount' | 'sectionsCompleted'>): number {
  if (metrics.sectionCount === 0) return 0
  return Math.round((metrics.sectionsCompleted / metrics.sectionCount) * 100)
}

export function formatRelativeTime(timestamp: number): string {
  const diffMs = Date.now() - timestamp
  const mins = Math.floor(diffMs / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(timestamp).toLocaleDateString()
}
