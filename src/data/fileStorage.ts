
import type { CourseId } from '../types'

type StoredCourseFiles = {
  courseId: CourseId
  files: File[]
}

const DB_NAME = 'StudyCompanion'
const STORE_NAME = 'courseFiles'
const DB_VERSION = 1

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)

    request.onupgradeneeded = () => {
      const database = request.result

      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, {
          keyPath: 'courseId',
        })
      }
    }

    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function loadAllCourseFiles(): Promise<
  Partial<Record<CourseId, File[]>>
> {
  const database = await openDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readonly')
    const request = transaction.objectStore(STORE_NAME).getAll()

    request.onsuccess = () => {
      const result: Partial<Record<CourseId, File[]>> = {}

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
    const transaction = database.transaction(STORE_NAME, 'readwrite')
    const store = transaction.objectStore(STORE_NAME)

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
