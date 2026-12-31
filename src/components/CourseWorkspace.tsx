import {makeId,extractSingleFile} from '../data/importFile'
import { cleanText } from '../data/reading'
import { useEffect, useRef, useState } from 'react'
import { createLectureChats } from '../data/noteOrganizer'
import { computeCourseMetrics, sectionPercent } from '../data/studyData'
import { sectionBlocks, withSourceBlocks } from '../data/sourceGrounding'
import {
  courseAccents,
  type AIConfig,
  type Course,
  type CourseAccent,
  type ExtractedDocument,
  type Lecture,
  type QuestionAttempt,
  type Section,
  type SubjectDomain,
  type UploadedFileRecord,
} from '../types'
import { ProgressMeter } from './ProgressMeter'
import './CourseWorkspace.css'

type CourseWorkspaceProps = {
  course: Course
  aiConfig: AIConfig
  files: File[]
  fileRecords: UploadedFileRecord[]
  documents: ExtractedDocument[]
  lectures: Lecture[]
  sections: Section[]
  chatKeys?: string[]
  attempts: QuestionAttempt[]
  onBack: () => void
  onUpdateCourse: (updated: Course) => void
  onDeleteCourse: (courseId: string) => void
  onProcessUploadedFiles: (
    courseId: string,
    newFiles: File[],
    newRecords: UploadedFileRecord[],
    newDocs: ExtractedDocument[],
  ) => Promise<string | undefined>
  onCreateCourseFromZip: (
    courseName: string,
    file: File,
    record: UploadedFileRecord,
    docs: ExtractedDocument[],
  ) => Promise<void>
  onReplaceFile: (oldFileId: string, newFile: File) => void
  onDeleteLecture?:(id:string)=>void
  onRemoveFile: (fileId: string,linked:string[]) => Promise<void>
  onUpdateDocument: (doc: ExtractedDocument) => void
  onSaveOrganisation: (lectures: Lecture[], sections: Section[]) => void
  onOpenSection: (sectionId: string) => void
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function CourseWorkspace({
  course,
  files,
  fileRecords,
  documents,
  lectures,
  sections,
  attempts,
  chatKeys=[],
  onBack,
  onUpdateCourse,
  onDeleteCourse,
  onProcessUploadedFiles,
  onCreateCourseFromZip,
  onRemoveFile,onDeleteLecture,
  onUpdateDocument,
  onSaveOrganisation,
  onOpenSection,
}: CourseWorkspaceProps) {
  const [removing,setRemoving]=useState(false)
  const [manage,setManage]=useState(false)
  const [editingCourse, setEditingCourse] = useState(false)
  const [editName, setEditName] = useState(course.name)
  const [editDesc, setEditDesc] = useState(course.description)
  const [editAccent, setEditAccent] = useState<CourseAccent>(course.accent)
  const [editDomain, setEditDomain] = useState<SubjectDomain>(course.subjectDomain)

  const [zipDestination, setZipDestination] = useState<'current' | 'new-course'>('current')
  const [uploading, setUploading] = useState(false)
  const [uploadStatus, setUploadStatus] = useState<string | null>(null)
  const [ocrProgress, setOcrProgress] = useState<Record<string, string>>({})
  const [originalPreview, setOriginalPreview] = useState<{docId:string;url:string;name:string}|null>(null)
  useEffect(()=>()=>{if(originalPreview) URL.revokeObjectURL(originalPreview.url)},[originalPreview])
  const [unitEdit, setUnitEdit] = useState<{docId:string;index:number;text:string}|null>(null)
  const [ocrBusy, setOcrBusy] = useState<string|null>(null)
  const [inspectDocId, setInspectDocId] = useState<string | null>(null)
  const [organising, setOrganising] = useState(false)
  const [organiseBusy, setOrganiseBusy] = useState(false)
  const [organiseNote, setOrganiseNote] = useState<string | null>(null)

  const courseLectures = lectures
    .filter((l) => l.courseId === course.id)
    .sort((a, b) => a.order - b.order)
  const courseSections = sections.filter((s) => s.courseId === course.id)
  const courseDocs = documents.filter((d) => d.courseId === course.id)
  const courseRecords = fileRecords.filter((r) => r.courseId === course.id)
  const metrics = computeCourseMetrics(course, lectures, sections, attempts)
  const percent = sectionPercent(metrics)

  const picker = useRef<HTMLInputElement>(null)
  const mounted = useRef(false)
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false}},[])
  const [reviewId,setReviewId] = useState<string>()
  const review = courseDocs.find(doc=>doc.id===reviewId)
  const [dragging,setDragging] = useState(false)

  async function handleFileUpload(picked: File[]) {
    if (!picked.length || uploading || ocrBusy) return
    setReviewId(undefined)
    setUploading(true)
    try {
      const addedFiles: File[] = []
      const addedRecords: UploadedFileRecord[] = []
      const addedDocs: ExtractedDocument[] = []

      for (const [index,file] of picked.entries()) {
        setUploadStatus('Reading '+file.name+(picked.length>1?' ('+(index+1)+' of '+picked.length+')':'')+'…')
        const isZip = file.name.toLowerCase().endsWith('.zip')
        if (isZip && manage && zipDestination === 'new-course') {
          const tempId = `zip-${Date.now()}`
          const { record, docs } = await extractSingleFile(file, tempId)
          const cleanName = file.name.replace(/\.zip$/i, '').replace(/[_-]+/g, ' ')
          if (!docs.length) {
            addedFiles.push(file); addedRecords.push({...record,courseId:course.id})
            setUploadStatus(record.error ?? 'ZIP contained no readable documents.')
            continue
          }
          await onCreateCourseFromZip(cleanName, file, record, docs)
          setUploadStatus(`Created new course workspace "${cleanName}" from ZIP.`)
        } else {
          const { record, docs } = await extractSingleFile(file, course.id)
          addedFiles.push(file)
          addedRecords.push(record)
          addedDocs.push(...docs)
        }
      }

      if (addedFiles.length > 0) {
        const first = await onProcessUploadedFiles(course.id, addedFiles, addedRecords, addedDocs)
        if (!mounted.current) return
        const failed = addedRecords.filter(r=>r.status==='error')
        const scanned = addedDocs.filter(d=>!d.units.some(u=>u.text.trim()) || d.units.some(u=>u.isEmptyOrScanned))
        if (first && addedDocs.length===1 && !failed.length && !scanned.length &&
            !addedRecords.some(r=>r.warnings.length) && addedFiles.length===picked.length) {
          onOpenSection(first)
          return
        }
        setReviewId(scanned[0]?.id)
        const messages = []
        if (addedDocs.length) messages.push(addedDocs.length===1?'Lecture added.':addedDocs.length+' lectures added.')
        if (failed.length) messages.push(failed.map(r=>r.name+' — '+(r.error||'Could not read this file.')).join(' '))
        if (scanned.length) messages.push(scanned.length===1?'Some text in '+scanned[0].title+' needs review.':scanned.length+' lectures need text review.')
        else if (addedRecords.some(r=>r.warnings.length)) messages.push('Some content may be missing. See Manage for details.')
        setUploadStatus(messages.join(' ') || 'No lecture found. Check the file and try again.')
      }
    } catch(err) {
      setUploadStatus(err instanceof Error ? `Upload failed: ${err.message}` : 'Upload failed.')
    } finally {
      setUploading(false)
    }
  }

  async function prepareOriginal(doc: ExtractedDocument) {
    try {
      const record=courseRecords.find(r=>r.id===doc.fileId)
      const original=files.find(f=>f.name===record?.name&&f.lastModified===record.lastModified&&f.size===record.size)
      if(!original) throw new Error('Original file unavailable')
      const file=record?.isZip?await (await import('../data/zipReader')).readZipEntry(original,doc.sourcePath):original
      const blob=doc.format==='pdf'?new Blob([await file.arrayBuffer()],{type:'application/pdf'}):file
      setOriginalPreview({docId:doc.id,url:URL.createObjectURL(blob),name:file.name})
    } catch(err) {setOcrProgress(prev=>({...prev,[doc.id]:err instanceof Error?err.message:'Original unavailable'}))}
  }

  async function handleRunOcr(doc: ExtractedDocument) {
    if (ocrBusy) return
    const record = courseRecords.find(r=>r.id===doc.fileId)
    const original = files.find(f=>f.name===record?.name && f.lastModified===record.lastModified && f.size===record.size)
    if (!original) {
      setOcrProgress(prev=>({...prev,[doc.id]:'Original file is unavailable. Re-upload it or correct extracted text manually.'}))
      return
    }
    const targetPages=doc.units.filter(u=>u.isEmptyOrScanned && u.extractionMethod!=='manual').map(u=>u.index)
    if (!targetPages.length) return
    setOcrBusy(doc.id)
    setOcrProgress((prev) => ({
      ...prev,
      [doc.id]: `Starting OCR for ${targetPages.length} page(s)...`,
    }))

    try {
      const file = record?.isZip ? await (await import('../data/zipReader')).readZipEntry(original,doc.sourcePath) : original
      const ocrResults = await (await import('../data/pdfReader')).ocrPdfPages(file, targetPages, (done, total, pageNum) => {
        setOcrProgress((prev) => ({
          ...prev,
          [doc.id]: `OCR progress: ${done}/${total} (page ${pageNum})`,
        }))
      })

      const updatedUnits = doc.units.map((u) => {
        const res = ocrResults.get(u.index)
        if (!res) return u
        return {
          ...u,
          text: res.text && (!u.text.trim() || res.confidence >= 65) ? res.text : u.text,
          extractionMethod: 'ocr' as const,
          ocrApplied: true,
          ocrConfidence: res.confidence,
          isEmptyOrScanned: res.text.length < 15 || res.confidence < 65,
          notes:
            res.confidence < 65
              ? `OCR confidence is low (${res.confidence}%). Handwriting or equations may be unclear — please verify.`
              : `OCR applied (${res.confidence}% confidence). Review mathematical symbols and equations.`,
        }
      })

      onUpdateDocument({
        ...doc,
        units: updatedUnits,
        warnings: updatedUnits.some(u=>u.isEmptyOrScanned) ? ['Some pages still need manual review.'] : doc.warnings.filter(w=>!w.includes('selectable text')),
      })

      setOcrProgress((prev) => ({
        ...prev,
        [doc.id]: `OCR returned ${ocrResults.size} of ${targetPages.length} page(s). Review equations and confidence before using.`,
      }))
    } catch (err) {
      setOcrProgress((prev) => ({
        ...prev,
        [doc.id]:
          err instanceof Error ? `OCR error: ${err.message}` : 'OCR failed.',
      }))
    } finally { setOcrBusy(null) }
  }

  async function handleProposeOrganisation() {
    const unlinkedDocs = courseDocs.filter(
      (d) => !courseLectures.some((l) => l.sourceDocIds.includes(d.id)),
    )
    const targetDocs = unlinkedDocs
    if (!targetDocs.length) { setOrganiseNote('All documents are already organised. Edit the existing structure instead.'); return }

    setOrganiseBusy(true)
    setOrganiseNote(null)
    try {
      const result = createLectureChats(course.id, targetDocs, courseLectures)
      onSaveOrganisation(
        [...courseLectures, ...result.lectures],
        [...courseSections, ...result.sections],
      )
      setOrganising(false)
      setOrganiseNote('Each document now has its own lecture chat.')
    } finally {
      setOrganiseBusy(false)
    }
  }

  function renameLecture(lectureId: string, title: string) {
    onSaveOrganisation(
      courseLectures.map((l) => (l.id === lectureId ? { ...l, title } : l)),
      courseSections,
    )
  }

  function moveLecture(lectureId: string, dir: -1 | 1) {
    const idx = courseLectures.findIndex((l) => l.id === lectureId)
    const swapIdx = idx + dir
    if (idx < 0 || swapIdx < 0 || swapIdx >= courseLectures.length) return
    const copy = [...courseLectures]
    const [item] = copy.splice(idx, 1)
    copy.splice(swapIdx, 0, item)
    onSaveOrganisation(
      copy.map((l, i) => ({ ...l, order: i })),
      courseSections,
    )
  }

  function renameSection(sectionId: string, title: string) {
    onSaveOrganisation(
      courseLectures,
      courseSections.map((s) => (s.id === sectionId ? { ...s, title } : s)),
    )
  }

  function moveSection(lectureId: string, sectionId: string, dir: -1 | 1) {
    const inLec = courseSections
      .filter((s) => s.lectureId === lectureId)
      .sort((a, b) => a.order - b.order)
    const idx = inLec.findIndex((s) => s.id === sectionId)
    const swapIdx = idx + dir
    if (idx < 0 || swapIdx < 0 || swapIdx >= inLec.length) return

    const copy = [...inLec]
    const [item] = copy.splice(idx, 1)
    copy.splice(swapIdx, 0, item)
    const reorderedIds = new Map(copy.map((s, i) => [s.id, i]))

    onSaveOrganisation(
      courseLectures,
      courseSections.map((s) =>
        reorderedIds.has(s.id) ? { ...s, order: reorderedIds.get(s.id)! } : s,
      ),
    )
  }

  function hasProgress(s: Section) { return Boolean(s.savedForRevision || chatKeys.some(id=>id===s.id||id.startsWith(s.id+"::")) || s.completed || s.studiedAt || s.summary || s.questions.length || s.flashcards.length || attempts.some(a=>a.sectionId===s.id)) }

  function mergeSectionWithNext(lectureId: string, sectionId: string) {
    const inLec = courseSections
      .filter((s) => s.lectureId === lectureId)
      .sort((a, b) => a.order - b.order)
    const idx = inLec.findIndex((s) => s.id === sectionId)
    if (idx < 0 || idx >= inLec.length - 1) return

    const first = inLec[idx]
    const second = inLec[idx + 1]
    if (hasProgress(first)||hasProgress(second)) { setOrganiseNote('Merge blocked to preserve study materials and attempts. Rename or reorder these sections instead.'); return }
    const merged: Section = {
      ...first,
      title: `${first.title} + ${second.title}`,
      ...withSourceBlocks([...sectionBlocks(first),...sectionBlocks(second)]),
    }

    onSaveOrganisation(
      courseLectures,
      courseSections
        .filter((s) => s.id !== second.id)
        .map((s) => (s.id === first.id ? merged : s)),
    )
  }

  function splitSection(sectionId: string) {
    const target = courseSections.find((s) => s.id === sectionId)
    if (!target) return
    if (hasProgress(target)) { setOrganiseNote('Split blocked to preserve progress.'); return }
    const blocks = sectionBlocks(target)
    if (blocks.length < 2) {
      if (!target.sourceBlocks?.length) {
        const paragraphs=target.content.split('\n\n')
        if (paragraphs.length>1) {
          const midpoint=Math.ceil(paragraphs.length/2)
          const first={...target,title:`${target.title} (Part A)`,content:paragraphs.slice(0,midpoint).join('\n\n')}
          const second={...target,id:makeId('sec'),title:`${target.title} (Part B)`,order:target.order+.5,content:paragraphs.slice(midpoint).join('\n\n')}
          onSaveOrganisation(courseLectures,[...courseSections.map(s=>s.id===target.id?first:s),second])
          return
        }
      }
      setOrganiseNote('Split requires at least two source units. Individual sourced pages stay intact.'); return
    }
    const mid = Math.ceil(blocks.length / 2)
    const updatedFirst: Section = {...target,title:`${target.title} (Part A)`, ...withSourceBlocks(blocks.slice(0,mid))}
    const newSecond: Section = {
      id: makeId('sec'),
      lectureId: target.lectureId,
      courseId: target.courseId,
      title: `${target.title} (Part B)`,
      order: target.order + 0.5,
      ...withSourceBlocks(blocks.slice(mid)),
      completed: false,
      questions: [],
      flashcards: [],
      flashcardsAppropriate: true,
    }

    const updated = courseSections
      .map((s) => (s.id === target.id ? updatedFirst : s))
      .concat(newSecond)
      .sort((a, b) => a.order - b.order)
      .map((s, i) => ({ ...s, order: i }))

    onSaveOrganisation(courseLectures, updated)
  }

  function removeSection(sectionId: string) {
    const target=courseSections.find(s=>s.id===sectionId)
    if (target && hasProgress(target)) {setOrganiseNote('Removal blocked to preserve study progress.');return}
    onSaveOrganisation(
      courseLectures,
      courseSections.filter((s) => s.id !== sectionId),
    )
  }

  function addCustomSection(lectureId: string) {
    const inLec = courseSections.filter((s) => s.lectureId === lectureId)
    const newSec: Section = {
      id: makeId('sec'),
      lectureId,
      courseId: course.id,
      title: `New Section ${inLec.length + 1}`,
      order: inLec.length,
      content: 'Add or paste lecture notes here.',
      sourceReferences: ['Manual entry'],
      completed: false,
      questions: [],
      flashcards: [],
      flashcardsAppropriate: true,
    }
    onSaveOrganisation(courseLectures, [...courseSections, newSec])
  }

  function saveCourseEdits(e: React.FormEvent) {
    e.preventDefault()
    if (!editName.trim()) return
    onUpdateCourse({
      ...course,
      name: editName.trim(),
      description: editDesc.trim(),
      accent: editAccent,
      subjectDomain: editDomain,
      updatedAt: Date.now(),
    })
    setEditingCourse(false)
  }

  const ordered = courseLectures.flatMap(l=>courseSections.filter(s=>s.lectureId===l.id).sort((a,b)=>a.order-b.order))
  const resume = ordered.find(s=>s.id===course.currentSectionId) ?? ordered.find(s=>!s.completed) ?? ordered[0]
  const inspectedDoc = courseDocs.find((d) => d.id === inspectDocId) ?? null

  return (
    <article className="course-view" data-accent={course.accent}
      onDragOver={e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();setDragging(true)}}}
      onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setDragging(false)}}
      onDrop={e=>{e.preventDefault();setDragging(false);void handleFileUpload(Array.from(e.dataTransfer.files))}}>
      <div className="cw-top-actions">
        <button type="button" className="button" onClick={onBack}>
          ← Dashboard
        </button>
        <div className="cw-top-right">
          <button className="button" aria-expanded={manage} onClick={()=>{setManage(!manage);setEditingCourse(false);setOrganising(false)}}>{manage?'Done managing':'Manage'}</button>
          {manage && <>
          <button
            type="button"
            className="button"
            onClick={() => setEditingCourse((v) => !v)}
          >
            {editingCourse ? 'Cancel edit' : 'Edit course'}
          </button>
          <button
            type="button"
            className="button button-danger"
            onClick={() => {
              if (
                window.confirm(
                  `Remove "${course.name}" and its lectures/progress? This cannot be undone.`,
                )
              ) {
                onDeleteCourse(course.id)
              }
            }}
          >
            Remove course
          </button></>}
        </div>
      </div>

      {editingCourse ? (
        <form className="cw-edit-form" onSubmit={saveCourseEdits}>
          <label>
            Course name
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              required
            />
          </label>
          <label>
            Description
            <input
              type="text"
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
            />
          </label>
          <div className="cw-edit-row">
            <label>
              Accent
              <select
                value={editAccent}
                onChange={(e) => setEditAccent(e.target.value as CourseAccent)}
              >
                {courseAccents.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Subject Teaching Profile
              <select
                value={editDomain}
                onChange={(e) => setEditDomain(e.target.value as SubjectDomain)}
              >
                <option value="abstract-algebra">Abstract Algebra</option>
                <option value="dbms">DBMS</option>
                <option value="theory-of-computation">Theory of Computation</option>
                <option value="algorithms">Algorithms Design &amp; Analysis</option>
                <option value="mathematics-iv">Mathematics IV (ODE/PDE)</option>
                <option value="general">General University Course</option>
              </select>
            </label>
          </div>
          <button type="submit" className="button button-primary">
            Save course details
          </button>
        </form>
      ) : (
        <header className="page-header">
          <p className="kicker">Course</p>
          <h1 className="page-title" tabIndex={-1}>
            {course.name}
          </h1>
          <p className="page-subtitle">{course.description}</p>
        </header>
      )}

      <div className={'lecture-upload'+(dragging?' is-dragging':'')}>
        <input hidden ref={picker} type="file" multiple accept=".pdf,.docx,.pptx,.txt,.md,.zip"
          onChange={e=>{
            const selected=Array.from(e.target.files??[])
            e.target.value=''
            void handleFileUpload(selected)
          }}/>
        <button type="button" className="button button-primary" disabled={uploading||!!ocrBusy}
          onClick={()=>picker.current?.click()}>{uploading?'Reading…':'+ Upload lecture'}</button>
        <span className="cw-muted">{dragging?'Drop files here':manage && zipDestination==='new-course'?'Each ZIP creates a new course':'Or drop files here · PDF, DOCX, PPTX, TXT, MD, ZIP'}</span>
        <div role="status" className="upload-feedback">{uploadStatus}</div>
        {review && <>
          {review.format==='pdf' && review.units.some(u=>u.isEmptyOrScanned) &&
            <button className="button" disabled={!!ocrBusy} onClick={()=>handleRunOcr(review)}>Read scanned pages</button>}
          <button className="button" onClick={()=>{setManage(true);setInspectDocId(review.id)
            requestAnimationFrame(()=>document.querySelector('.extracted-pdf')?.scrollIntoView())}}>Review text</button>
          {ocrProgress[review.id] && <span role="status">{ocrProgress[review.id]}</span>}
        </>}
      </div>

      {manage && (
        <div className="cw-zip-mode">
          <span>When uploading a ZIP archive:</span>
          <label>
            <input
              type="radio"
              name="zipDest"
              checked={zipDestination === 'current'}
              onChange={() => setZipDestination('current')}
            />
            Add to {course.name}
          </label>
          <label>
            <input
              type="radio"
              name="zipDest"
              checked={zipDestination === 'new-course'}
              onChange={() => setZipDestination('new-course')}
            />
            Create a separate course workspace
          </label>
        </div>

      )}
      {manage && <div className="course-progress-block">
        <div className="course-progress-head">
          <p>Sections</p>
          <p>
            {metrics.sectionsCompleted} of {metrics.sectionCount}
            <span aria-hidden="true"> · </span>
            <span className="course-progress-percent">{percent}%</span>
          </p>
        </div>
        <ProgressMeter
          value={percent}
          label={`${course.name} sections completed`}
        />
      </div>}

      {resume && !manage && <div className="resume-card">
        <div><p className="kicker">Continue studying</p><h2>{courseLectures.find(l=>l.id===resume.lectureId)?.title ?? resume.title}</h2></div>
        <button className="button button-primary" onClick={()=>onOpenSection(resume.id)}>{course.currentSectionId?'Resume learning':'Start learning'}</button>
      </div>}
      {manage && <dl className="fact-list">
        <div>
          <dt>Lectures</dt>
          <dd>{metrics.lectureCount}</dd>
        </div>
        <div>
          <dt>Current lecture</dt>
          <dd>{metrics.currentSectionTitle || 'Not started'}</dd>
        </div>
        <div>
          <dt>Questions attempted</dt>
          <dd>{metrics.questionsAttempted}</dd>
        </div>
      </dl>}

      {/* Lectures & Sections Workspace */}
      <section className="cw-section-block">
        <div className="cw-block-head">
          <div>
            <h2>Lectures</h2>
            <p className="cw-muted">Open a lecture to continue its chat.</p>
          </div>
          <div className="cw-block-actions">
            {courseDocs.some(d=>!courseLectures.some(l=>l.sourceDocIds.includes(d.id))) && (
              <button
                type="button"
                className="button button-primary"
                onClick={handleProposeOrganisation}
                disabled={organiseBusy}
              >
                {organiseBusy
                  ? 'Organising...'
                  : courseLectures.length === 0
                    ? 'Organise extracted notes into lectures'
                    : 'Organise newly added notes'}
              </button>
            )}
            {(manage || organising) && courseLectures.length > 0 && (
              <button
                type="button"
                className="button"
                onClick={() => setOrganising((v) => !v)}
              >
                {organising ? 'Done editing structure' : 'Edit structure'}
              </button>
            )}
          </div>
        </div>

        {organiseNote && <p className="sw-notice">{organiseNote}</p>}

        {courseLectures.length === 0 ? (
          <p className="cw-empty-hint">
            Upload a file to start your first lecture chat.
          </p>
        ) : (
          <div className="cw-lectures">
            {courseLectures.map((lec, lecIdx) => {
              const lecSections = courseSections
                .filter((s) => s.lectureId === lec.id)
                .sort((a, b) => a.order - b.order)

              if (!organising && (lecSections.length || !manage)) {
                return <div key={lec.id} className="cw-lecture-card lecture-row"><button className="cw-section-open" disabled={!lecSections.length}
                  onClick={()=>onOpenSection(lecSections[0].id)}>
                  {lecSections.length && lecSections.every(part=>part.completed) ? '✓ ' : ''}{lec.title}
                </button>
                {onDeleteLecture && <details><summary>Delete</summary>
                  <p>Delete this lecture, chat and progress? The upload stays in Manage.</p>
                  <button className="button" onClick={()=>onDeleteLecture(lec.id)}>Confirm lecture deletion</button>
                </details>}</div>
              }
              return (
                <div className="cw-lecture-card" key={lec.id}>
                  <div className="cw-lecture-head">
                    {organising ? (
                      <input
                        type="text"
                        className="cw-inline-input"
                        value={lec.title}
                        onChange={(e) => renameLecture(lec.id, e.target.value)}
                      />
                    ) : (
                      <h3>{lec.title}</h3>
                    )}

                    {organising && (
                      <div className="cw-org-controls">
                        <button
                          type="button"
                          className="button-mini"
                          disabled={lecIdx === 0}
                          onClick={() => moveLecture(lec.id, -1)}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="button-mini"
                          disabled={lecIdx === courseLectures.length - 1}
                          onClick={() => moveLecture(lec.id, 1)}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className="button-mini"
                          onClick={() => addCustomSection(lec.id)}
                        >
                          + Section
                        </button>
                      </div>
                    )}
                  </div>

                  <ul className="cw-section-list">
                    {lecSections.map((sec, secIdx) => (
                      <li key={sec.id} className="cw-section-row">
                        {organising ? (
                          <div className="cw-section-edit">
                            <input
                              type="text"
                              className="cw-inline-input"
                              value={sec.title}
                              onChange={(e) => renameSection(sec.id, e.target.value)}
                            />
                            <div className="cw-org-controls">
                              <button
                                type="button"
                                className="button-mini"
                                disabled={secIdx === 0}
                                onClick={() => moveSection(lec.id, sec.id, -1)}
                              >
                                ↑
                              </button>
                              <button
                                type="button"
                                className="button-mini"
                                disabled={secIdx === lecSections.length - 1}
                                onClick={() => moveSection(lec.id, sec.id, 1)}
                              >
                                ↓
                              </button>
                              <button
                                type="button"
                                className="button-mini"
                                disabled={secIdx === lecSections.length - 1}
                                onClick={() => mergeSectionWithNext(lec.id, sec.id)}
                                title="Merge with next section"
                              >
                                Merge
                              </button>
                              <button
                                type="button"
                                className="button-mini"
                                onClick={() => splitSection(sec.id)}
                                title="Split section in two"
                              >
                                Split
                              </button>
                              <button
                                type="button"
                                className="button-mini button-mini-danger"
                                onClick={() => removeSection(sec.id)}
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="cw-section-open"
                            onClick={() => onOpenSection(sec.id)}
                          >
                            <span className="cw-sec-status">
                              {sec.completed ? '✓' : '○'}
                            </span>
                            <span className="cw-sec-title">{sec.title}</span>
                            <span className="cw-sec-meta">
                              {sec.summary ? 'Summary ready' : 'Not generated'} ·{' '}
                              {sec.questions.length} Qs
                            </span>
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {manage && <section className="upload-section" id="materials">
        <h2>Files and extracted notes</h2>
        {courseRecords.length > 0 && (
          <div className="selected-files">
            <h3>Uploaded files ({courseRecords.length})</h3>
            <ul>
              {courseRecords.map((rec) => (
                <li key={rec.id} className="cw-file-item">
                  <div className="cw-file-main">
                    <div>
                      <strong>{rec.name}</strong>{' '}
                      <span className="cw-muted">
                        ({formatFileSize(rec.size)}) · {rec.status}
                      </span>
                    </div>
                    <details><summary>Delete upload</summary>
                      {(()=>{
                        const docs=new Set([...rec.extractedDocIds,...courseDocs.filter(d=>d.fileId===rec.id).map(d=>d.id)])
                        const linked=courseLectures.filter(l=>l.sourceDocIds.some(d=>docs.has(d))||courseSections.some(s=>s.lectureId===l.id&&s.sourceBlocks?.some(b=>docs.has(b.documentId))))
                        const remove=async(ids:string[])=>{
                          setRemoving(true)
                          try{await onRemoveFile(rec.id,ids);setInspectDocId(null);setOriginalPreview(null);setUploadStatus('Upload deleted.')}
                          catch{setUploadStatus('Could not delete the upload. Please try again.')}
                          finally{setRemoving(false)}
                        }
                        return <><p>Remove {rec.name} and its extracted documents? Previous backups stay available.</p>
                        <button className="button" disabled={removing||uploading||!!ocrBusy} onClick={()=>remove([])}>Delete file only</button>
                        {linked.length>0 && <><p>Also delete these lectures, their chats and progress, including any combined notes?</p>
                          <p>{linked.map(l=>l.title).join(' · ')}</p>
                          <button className="button" disabled={removing||uploading||!!ocrBusy} onClick={()=>remove(linked.map(l=>l.id))}>Delete file and listed lectures</button></>}</>
                      })()}
                    </details>
                  </div>

                  {rec.error && <p className="zip-error">{rec.error}</p>}
                  {rec.warnings.length > 0 && (
                    <ul className="cw-warnings">
                      {rec.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {courseDocs.length > 0 && (
          <div className="cw-docs-list">
            <h3>Extracted Documents ({courseDocs.length})</h3>
            {courseDocs.map((doc) => {
              const emptyPages = doc.units.filter((u) => u.isEmptyOrScanned).length
              return (
                <div className="zip-preview" key={doc.id}>
                  <div className="cw-doc-head">
                    <div>
                      <strong>{doc.sourcePath}</strong>{' '}
                      <span className="cw-muted">
                        ({doc.format.toUpperCase()} · {doc.units.length} unit(s))
                      </span>
                    </div>
                    <div className="cw-doc-btns">
                      {doc.format === 'pdf' && emptyPages > 0 && (
                        <button
                          type="button"
                          className="button"
                          disabled={Boolean(ocrBusy)}
                          onClick={() => handleRunOcr(doc)}
                        >
                          Run OCR ({emptyPages} scanned/empty)
                        </button>
                      )}
                      <button
                        type="button"
                        className="button"
                        onClick={() =>
                          setInspectDocId(inspectDocId === doc.id ? null : doc.id)
                        }
                      >
                        {inspectDocId === doc.id ? 'Hide text' : 'Review extracted'}
                      </button>
                    </div>
                  </div>
                  {ocrProgress[doc.id] && (
                    <p className="cw-muted">{ocrProgress[doc.id]}</p>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {inspectedDoc && (
          <div className="extracted-pdf">
            <h4>Extracted Content: {inspectedDoc.sourcePath}</h4>
            <button type="button" className="button" onClick={()=>prepareOriginal(inspectedDoc)}>Prepare original file</button>
            {originalPreview?.docId===inspectedDoc.id && <p><a href={originalPreview.url} target="_blank" rel="noreferrer" download={inspectedDoc.format==='pdf'?undefined:originalPreview.name}>Open original document</a></p>}

            {inspectedDoc.units.map((unit) => (
              <details className="extracted-page" key={unit.index}>
                <summary>
                  {unit.label}
                  {unit.ocrApplied ? ` (OCR ${unit.ocrConfidence ?? ''}%)` : ''}
                  {unit.isEmptyOrScanned ? ' — Needs review' : ''}
                  {unit.extractionMethod==='manual' ? ' — Manually corrected' : ''}
                  {unit.hasDiagrams ? ' — Contains diagrams/images' : ''}
                </summary>
                {unit.notes && <p className="cw-muted">{unit.notes}</p>}
                {inspectedDoc.format==='pdf' && originalPreview?.docId===inspectedDoc.id && <a href={originalPreview.url+'#page='+unit.index} target="_blank" rel="noreferrer">Open original page {unit.index}</a>}
                <p className="extracted-page-text">{cleanText(unit) || 'Text unclear. Check the original or correct it here.'}</p>
                <button type="button" className="button" disabled={Boolean(ocrBusy)} onClick={()=>setUnitEdit({docId:inspectedDoc.id,index:unit.index,text:unit.text})}>Correct extracted text</button>
                {unitEdit?.docId===inspectedDoc.id && unitEdit.index===unit.index && <>
                  <textarea className="sw-textarea" rows={8} value={unitEdit.text} onChange={e=>setUnitEdit({...unitEdit,text:e.target.value})}/>
                  <button type="button" className="button button-primary" disabled={!unitEdit.text.trim()} onClick={()=>{
                    onUpdateDocument({...inspectedDoc,units:inspectedDoc.units.map(u=>u.index===unit.index?{...u,text:unitEdit.text.trim(),extractionMethod:'manual',isEmptyOrScanned:false,notes:'Manually corrected by you; original file retained.'}:u)})
                    setUnitEdit(null)
                  }}>Save correction</button>
                  <button type="button" className="button" onClick={()=>setUnitEdit(null)}>Cancel</button>
                </>}

              </details>
            ))}
          </div>
        )}
      </section>}
    </article>
  )
}

