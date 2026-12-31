import {safeEndpoint} from './endpoint'
import type {
  Activity,
  AppPreferences,
  BreakRoomState,
  Course,
  CourseId,
  ExtractedDocument,
  Lecture,
  QuestionAttempt,
  Section,
  TutorMessage,
  UploadedFileRecord,
  WeakConcept,
} from '../types'
import { refreshSectionSources, upgradeLegacySectionSources } from './sourceGrounding'
import { defaultCourses, defaultPreferences } from './studyData'

type StoredCourseFiles = {
  courseId: CourseId
  files: File[]
}

export type PersistedStudyState = {
  plan?:{goal:number,exams:Record<string,string>}
  lastLecture?:string
  courses: Course[]
  fileRecords: UploadedFileRecord[]
  documents: ExtractedDocument[]
  lectures: Lecture[]
  sections: Section[]
  attempts: QuestionAttempt[]
  tutorThreads: Record<string, TutorMessage[]>
  weakConcepts: WeakConcept[]
  activities: Activity[]
  preferences: AppPreferences
  breakRoom: BreakRoomState
}

export type BackupSnapshot = {
  id: string
  createdAt: number
  label: string
  version: number
  state: PersistedStudyState
}

const DB_NAME = 'StudyCompanion'
const FILE_STORE = 'courseFiles'
const STATE_STORE = 'appState'
const BACKUP_STORE = 'autoBackups'
const DB_VERSION = 2

const STATE_KEY = 'studyStateV2'

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)

    request.onupgradeneeded = () => {
      const database = request.result

      if (!database.objectStoreNames.contains(FILE_STORE)) {
        database.createObjectStore(FILE_STORE, {
          keyPath: 'courseId',
        })
      }

      if (!database.objectStoreNames.contains(STATE_STORE)) {
        database.createObjectStore(STATE_STORE, {
          keyPath: 'key',
        })
      }

      if (!database.objectStoreNames.contains(BACKUP_STORE)) {
        database.createObjectStore(BACKUP_STORE, {
          keyPath: 'id',
        })
      }
    }

    let blocked=false
    request.onblocked=()=>{blocked=true; reject(new Error('Close other StudyCompanion tabs and reload.'))}
    request.onsuccess = () => {
      if(blocked){request.result.close();return}
      request.result.onversionchange=()=>request.result.close()
      resolve(request.result)
    }
    request.onerror = () => reject(request.error)
  })
}

export async function loadAllCourseFiles(): Promise<Record<CourseId, File[]>> {
  const database = await openDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(FILE_STORE, 'readonly')
    const request = transaction.objectStore(FILE_STORE).getAll()

    request.onsuccess = () => {
      const result: Record<CourseId, File[]> = {}

      for (const item of request.result as StoredCourseFiles[]) {
        result[item.courseId] = item.files
      }

      resolve(result)
      database.close()
    }

    request.onerror = () => {
      reject(request.error)
      database.close()
    }
  })
}

export async function saveCourseFiles(
  courseId: CourseId,
  files: File[],
): Promise<void> {
  const database = await openDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(FILE_STORE, 'readwrite')
    const store = transaction.objectStore(FILE_STORE)

    if (files.length === 0) {
      store.delete(courseId)
    } else {
      store.put({ courseId, files } satisfies StoredCourseFiles)
    }

    transaction.oncomplete = () => {
      database.close()
      resolve()
    }

    transaction.onerror = () => {
      database.close()
      reject(transaction.error)
    }

    transaction.onabort = () => {
      database.close()
      reject(transaction.error)
    }
  })
}

export function createInitialStudyState(): PersistedStudyState {
  return {
    courses: defaultCourses,
    fileRecords: [],
    documents: [],
    lectures: [],
    sections: [],
    attempts: [],
    tutorThreads: {},
    weakConcepts: [],
    activities: [],
    preferences: {
      ...defaultPreferences,
      support: {
        rememberPreferences: true,
        preferredStyle: 'conversation',
        favoriteActivities: [],
      },
    },
    breakRoom: {
      timerPreference: 'none',
      favoriteYoutubeIds: [],
      customYoutubeVideos: [],
      favoriteSpotifyIds: [],
      customSpotifyItems: [],
      savedCreations: [],
    },
  }
}

/**
 * Merges any saved or imported state with current defaults so older data
 * (missing support preferences, partial Break Room state, etc.) never loads
 * as undefined. Existing user data always wins over defaults.
 */
export function normalizePersistedState(
  value: Partial<PersistedStudyState> | null | undefined,
): PersistedStudyState {
  const fallback = createInitialStudyState()
  if (!value) return fallback
  const prefs: Partial<AppPreferences> = value.preferences ?? {}
  const documents=value.documents??fallback.documents
  const scanned=documents.filter(d=>d.units.some(u=>u.ocrApplied||u.extractionMethod==='ocr'))
  return {
    ...fallback,
    ...value,
    sections: (value.sections ?? fallback.sections).map(s=>scanned.reduce(refreshSectionSources,upgradeLegacySectionSources(s,documents))),
    preferences: {
      ...fallback.preferences,
      ...prefs,
      user: { ...fallback.preferences.user, ...(prefs.user ?? {}) },
      ai: {
        provider:prefs.ai?.provider??fallback.preferences.ai.provider,
        model:prefs.ai?.model??fallback.preferences.ai.model,
        endpoint:safeEndpoint(prefs.ai?.endpoint??'') ? prefs.ai?.endpoint??'' : '',
        sendOnlyCurrentSection:prefs.ai?.sendOnlyCurrentSection??true,
      },
      support: {
        rememberPreferences: true,
        preferredStyle: 'conversation',
        favoriteActivities: [],
        ...(prefs.support ?? {}),
      },
    },
    breakRoom: {
      ...fallback.breakRoom,
      ...(value.breakRoom ?? {}),
    },
  }
}

export async function loadStudyState(): Promise<PersistedStudyState> {
  const database = await openDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STATE_STORE, 'readonly')
    const request = transaction.objectStore(STATE_STORE).get(STATE_KEY)

    request.onsuccess = () => {
      const record = request.result as
        | { key: string; value: Partial<PersistedStudyState> }
        | undefined
      try { resolve(normalizePersistedState(record?.value)) }
      catch(error){reject(error)}
      finally{database.close()}
    }

    request.onerror = () => {
      reject(request.error)
      database.close()
    }
  })
}

export async function saveStudyState(state: PersistedStudyState, changes: Record<string,File[]> = {}): Promise<void> {
  const database = await openDatabase()

  return new Promise((resolve, reject) => {
    // A failed file write must roll back the corresponding record changes too.
    const transaction = database.transaction([STATE_STORE,FILE_STORE], 'readwrite')
    try {
      transaction.objectStore(STATE_STORE).put({key:STATE_KEY,value:state})
      const originals=transaction.objectStore(FILE_STORE)
      for(const [courseId,files] of Object.entries(changes)){
        if(files.length)originals.put({courseId,files})
        else originals.delete(courseId)
      }
    }catch(error){
      transaction.abort()
      database.close()
      reject(error)
      return
    }
    transaction.oncomplete = () => {
      database.close()
      resolve()
    }

    transaction.onerror = () => {
      database.close()
      reject(transaction.error)
    }

    transaction.onabort = () => {
      database.close()
      reject(transaction.error)
    }
  })
}

export async function saveAutoBackup(
  state: PersistedStudyState,
  label = 'Automatic snapshot',
): Promise<BackupSnapshot> {
  const database = await openDatabase()
  const snapshot: BackupSnapshot = {
    id: `backup-${Date.now()}`,
    createdAt: Date.now(),
    label,
    version: 2,
    state,
  }

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(BACKUP_STORE, 'readwrite')
    const store = transaction.objectStore(BACKUP_STORE)
    const getAllReq = store.getAll()

    getAllReq.onsuccess = () => {
      const existing = (getAllReq.result as BackupSnapshot[]).sort(
        (a, b) => b.createdAt - a.createdAt,
      )
      // Keep the 4 most recent automatic snapshots plus this new one
      for (const old of existing.filter(item=>item.label===label).slice(4)) {
        store.delete(old.id)
      }
      store.put(snapshot)
    }

    transaction.oncomplete = () => {
      database.close()
      resolve(snapshot)
    }

    transaction.onerror = () => {
      database.close()
      reject(transaction.error)
    }
  })
}

export async function listAutoBackups(): Promise<BackupSnapshot[]> {
  const database = await openDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(BACKUP_STORE, 'readonly')
    const request = transaction.objectStore(BACKUP_STORE).getAll()

    request.onsuccess = () => {
      const list = (request.result as BackupSnapshot[]).sort(
        (a, b) => b.createdAt - a.createdAt,
      )
      resolve(list)
      database.close()
    }

    request.onerror = () => {
      reject(request.error)
      database.close()
    }
  })
}

export function validateBackupPayload(raw: unknown): PersistedStudyState | null {
  if (!raw || typeof raw !== 'object') return null
  const candidate = raw as Record<string, unknown>
  const stateObj =
    'state' in candidate && candidate.state && typeof candidate.state === 'object'
      ? (candidate.state as Partial<PersistedStudyState>)
      : (candidate as Partial<PersistedStudyState>)

  if (!Array.isArray(stateObj.courses)) return null

  const record=(item:unknown):item is Record<string,unknown> =>
    !!item && typeof item==='object' && !Array.isArray(item)
  const records=(items:unknown)=>Array.isArray(items)&&items.every(record)
  for(const key of ['courses','fileRecords','documents','lectures','sections','attempts','weakConcepts','activities'] as const){
    if(key in stateObj && !records(stateObj[key]))return null
  }
  const prefs=stateObj.preferences
  if(prefs && (!record(prefs) || (prefs.user && (!record(prefs.user) ||
    Object.values(prefs.user).some(v=>typeof v!=='string')))))return null
  if(stateObj.plan && (!record(stateObj.plan.exams) ||
    Object.values(stateObj.plan.exams).some(v=>typeof v!=='string') ||
    !Number.isFinite(stateObj.plan.goal)))return null
  if(new Set(stateObj.courses.map(c=>c.id)).size!==stateObj.courses.length)return null
  if(stateObj.courses.some(c=>typeof c.id!=='string'||typeof c.name!=='string') ||
    stateObj.documents?.some(d=>!records(d.units)) ||
    stateObj.attempts?.some(a=>!records(a.steps)) ||
    stateObj.sections?.some(s=>typeof s.id!=='string'||typeof s.content!=='string'||!records(s.questions)) ||
    ('tutorThreads' in stateObj && (!record(stateObj.tutorThreads) ||
      !Object.values(stateObj.tutorThreads).every(messages=>records(messages) && messages.every(m=>typeof m.content==='string')))))return null
  try{
    const restored=normalizePersistedState(stateObj)
    // Only transfer recognized study data. Never re-export unknown credential fields.
    const allowed=new Set([...Object.keys(createInitialStudyState()),'lastLecture','plan'])
    return Object.fromEntries(Object.entries(restored).filter(([key])=>allowed.has(key))) as PersistedStudyState
  }catch{return null}
}
