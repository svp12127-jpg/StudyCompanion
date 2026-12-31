export const courseAccents = ['violet', 'teal', 'blue', 'orange', 'rose'] as const

export type CourseAccent = (typeof courseAccents)[number]

export type CourseId = string

export type SubjectDomain =
  | 'abstract-algebra'
  | 'dbms'
  | 'theory-of-computation'
  | 'algorithms'
  | 'mathematics-iv'
  | 'general'

export type Course = {
  id: CourseId
  name: string
  description: string
  accent: CourseAccent
  subjectDomain: SubjectDomain
  createdAt: number
  updatedAt: number
  currentSectionId?: string | null
}

export type CourseMetrics = {
  sectionCount: number
  sectionsCompleted: number
  lectureCount: number
  questionsAttempted: number
  currentSectionTitle: string
}

export type UploadedFileRecord = {
  id: string
  courseId: CourseId
  name: string
  size: number
  mimeType: string
  lastModified: number
  uploadedAt: number
  isZip: boolean
  status: 'pending' | 'processing' | 'ready' | 'partial' | 'error'
  error?: string
  warnings: string[]
  unsupportedEntries?: string[]
  extractedDocIds: string[]
}

export type ExtractedUnit = {
  index: number
  label: string
  text: string
  isEmptyOrScanned: boolean
  ocrApplied: boolean
  ocrConfidence?: number
  hasDiagrams?: boolean
  notes?: string
  extractionMethod?: 'text' | 'ocr' | 'manual'
}

export type DocumentFormat = 'pdf' | 'docx' | 'pptx' | 'txt' | 'md'

export type ExtractedDocument = {
  id: string
  courseId: CourseId
  fileId: string
  sourcePath: string
  title: string
  format: DocumentFormat
  units: ExtractedUnit[]
  warnings: string[]
  extractedAt: number
}

export type Lecture = {
  id: string
  courseId: CourseId
  title: string
  order: number
  sourceDocIds: string[]
  createdAt: number
}

/** Stable provenance: document ID + page/slide/unit index. */
export type SourceBlock = {
  id: string
  documentId: string
  unitIndex: number
  label: string
  text: string
  warning?: string
}

export type EvidenceCitation = {
  sourceId: string
  label: string
  excerpt: string
}

export type SectionSummary = {
  generatedAt: number
  sourceMode: 'ai' | 'local-fallback'
  providerLabel?: string
  definitions: string[]
  coreConcepts: string[]
  theoremsAndProperties: string[]
  equations: string[]
  examples: string[]
  observations: string[]
  connections: string[]
  supplementalNotes: string[]
  evidence?: EvidenceCitation[]
}

export type QuestionType =
  | 'conceptual'
  | 'application'
  | 'mathematical'
  | 'proof'
  | 'programming'
  | 'fill-in-the-blank'
  | 'explanation'

export type PracticeQuestion = {
  id: string
  sectionId: string
  courseId: CourseId
  prompt: string
  type: QuestionType
  marks: number
  hints: string[]
  solution: string
  keyConcepts: string[]
  starterCode?: string
  evidence?: EvidenceCitation[]
  sourceMode?: 'ai' | 'local-fallback'
  needsReview?: boolean
  createdAt: number
}

export type Flashcard = {
  id: string
  sectionId: string
  courseId: CourseId
  front: string
  back: string
  reason?: string
  createdAt: number
}

export type Section = {
  clearVersion?: number
  id: string
  lectureId: string
  courseId: CourseId
  title: string
  order: number
  content: string
  sourceReferences: string[]
  sourceBlocks?: SourceBlock[]
  savedForRevision?: boolean
  materialsStale?: boolean
  completed: boolean
  studiedAt?: number
  summary?: SectionSummary
  questions: PracticeQuestion[]
  flashcards: Flashcard[]
  flashcardsAppropriate: boolean
  flashcardsNote?: string
}

export type PracticeMode =
  | 'quick-10'
  | 'full-lecture'
  | 'weak-concepts'
  | 'mixed-review'
  | 'exam-style'

export type AttemptStep = {
  reasoning: string
  verdict?: 'correct' | 'partial' | 'incorrect' | 'insufficient' | 'unassessed'
  feedback: string
  whatWasRight: string
  breakPoint?: string
  hintGiven?: string
  isCorrect: boolean
  timestamp: number
}

export type QuestionAttempt = {
  id: string
  questionId: string
  sectionId: string
  courseId: CourseId
  mode: 'section' | PracticeMode
  steps: AttemptStep[]
  revealedSolution: boolean
  outcome: 'in-progress' | 'correct' | 'partial' | 'incorrect' | 'revealed' | 'insufficient' | 'unassessed'
  weakConceptsIdentified: string[]
  createdAt: number
  updatedAt: number
}

export type TutorMessage = {
  diagram?: string[]
  id: string
  role: 'user' | 'tutor'
  content: string
  timestamp: number
  sourceMode?: 'ai' | 'local-fallback' | 'unavailable'
  contextNote?: string
  evidence?: EvidenceCitation[]
}

export type WeakConcept = {
  id: string
  courseId: CourseId
  sectionId: string
  concept: string
  mistakeCount: number
  lastSeenAt: number
  examples: string[]
  successfulQuestionIds?: string[]
  successfulRetries?: number
  resolved: boolean
}

export type Activity = {
  id: string
  courseId: CourseId
  text: string
  timestamp: number
}

export type AIProviderType =
  | 'local-fallback'
  | 'proxy'
  | 'puter'
  | 'ollama'
  | 'openai-compatible'
  | 'gemini'

export type AIConfig = {
  provider: AIProviderType
  endpoint: string
  model: string
  sendOnlyCurrentSection: boolean
}

export type UserProfile = {
  name: string
  role: string
  institution: string
  semester: string
}

export type SupportStyle = 'conversation' | 'visual' | 'audio' | 'silence'

export type CustomCalmingLink = {
  id: string
  title: string
  url: string
}

export type SupportPreferences = {
  rememberPreferences: boolean
  preferredStyle: SupportStyle
  favoriteActivities: string[]
  /** Opt-in. When true, the companion may be told the current course name only. Default off. */
  shareStudyContext?: boolean
  /** Exact YouTube links the user added themselves to the calming library. */
  customCalmingLinks?: CustomCalmingLink[]
}

export type BreakTimerOption = 'none' | 5 | 10 | 15 | 20

export type CustomYouTubeVideo = {
  id: string
  title: string
  description: string
  category: string
  duration: string
  url: string
}

export type CustomSpotifyItem = {
  id: string
  title: string
  subtitle: string
  category: string
  kind: 'track' | 'album' | 'playlist'
  spotifyUri: string
  webUrl: string
}

export type SavedCreation = {
  id: string
  kind: 'drawing' | 'pixel-art' | 'colouring' | 'mood-board'
  title: string
  dataUrl?: string
  notes?: string
  createdAt: number
}

export type BreakRoomState = {
  timerPreference: BreakTimerOption
  favoriteYoutubeIds: string[]
  customYoutubeVideos: CustomYouTubeVideo[]
  favoriteSpotifyIds: string[]
  customSpotifyItems: CustomSpotifyItem[]
  savedCreations: SavedCreation[]
}

export type AppPreferences = {
  user: UserProfile
  ai: AIConfig
  lastBackupAt?: number
  support?: SupportPreferences
}

export type PrimaryView =
  | 'dashboard'
  | 'practice'
  | 'revision'
  | 'progress'
  | 'settings'
  | 'support'
  | 'breakroom'

export type AppView =
  | { name: PrimaryView }
  | { name: 'course'; courseId: CourseId; sectionId?: string }
