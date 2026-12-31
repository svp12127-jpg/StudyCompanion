import type {PersistedStudyState} from './storage'
export const cleanup={
 chat:['Clear chat','Remove all messages, including older section chats. Keep notes and practice.'],
 materials:['Clear study materials','Remove summaries, questions, flashcards, attempts and tracked mistakes. Keep notes and chat.'],
 ai:['Clear AI content','Remove chat and all study materials, including attempts and tracked mistakes. Keep notes.'],
 notes:['Clear notes','Remove typed and extracted notes. Keep chat and previous materials, which may quote those notes. Old practice will need regeneration.'],
 all:['Clear everything in lecture','Remove notes, chat, materials, attempts, tracked mistakes and completion status.']
} as const
export type Cleanup=keyof typeof cleanup

export function clearLecture(state:PersistedStudyState,id:string,mode:Cleanup):PersistedStudyState{
 const lecture=state.lectures.find(l=>l.id===id)
 if(!lecture)return state
 const parts=state.sections.filter(s=>s.lectureId===id)
 const ids=new Set(parts.map(s=>s.id))
 const chat=mode==='chat'||mode==='ai'||mode==='all'
 const materials=mode==='materials'||mode==='ai'||mode==='all'
 const notes=mode==='notes'||mode==='all'
 const docs=new Set(lecture.sourceDocIds)
 if(notes){
  for(const part of parts)for(const b of part.sourceBlocks??[])docs.add(b.documentId)
  // Never erase the document backing a different lecture.
  for(const l of state.lectures)if(l.id!==id)for(const d of l.sourceDocIds)docs.delete(d)
  for(const s of state.sections)if(!ids.has(s.id))for(const b of s.sourceBlocks??[])docs.delete(b.documentId)
 }
 return {...state,
  tutorThreads:chat?Object.fromEntries(Object.entries(state.tutorThreads).filter(([key])=>!ids.has(key.split('::')[0]))):state.tutorThreads,
  attempts:materials?state.attempts.filter(a=>!ids.has(a.sectionId)):state.attempts,
  weakConcepts:materials?state.weakConcepts.filter(w=>!ids.has(w.sectionId)):state.weakConcepts,
  documents:notes?state.documents.map(d=>docs.has(d.id)&&d.courseId===lecture.courseId?{...d,warnings:[],units:d.units.map(u=>({...u,text:'',isEmptyOrScanned:true,ocrApplied:false,ocrConfidence:undefined,extractionMethod:undefined,notes:'Text cleared.'}))}:d):state.documents,
  sections:state.sections.map(s=>{
   if(!ids.has(s.id))return s
   const next={...s,clearVersion:(s.clearVersion??0)+1}
   if(notes){
    next.content=''
    next.sourceBlocks=s.sourceBlocks?.filter(b=>docs.has(b.documentId)).map(b=>({...b,text:'',warning:'Text cleared.'}))
    next.sourceReferences=[]
    next.materialsStale=Boolean(s.summary||s.questions.length||s.flashcards.length)
    next.questions=s.questions.map(q=>({...q,needsReview:true}))
   }
   if(materials)Object.assign(next,{summary:undefined,questions:[],flashcards:[],flashcardsNote:undefined,flashcardsAppropriate:true,materialsStale:false})
   if(mode==='all')Object.assign(next,{completed:false,studiedAt:undefined,savedForRevision:false})
   return next
  })
 }
}

export function removeLectures(state:PersistedStudyState,lectureIds:string[]){
 const lectures=new Set(lectureIds)
 const ids=new Set(state.sections.filter(s=>lectures.has(s.lectureId)).map(s=>s.id))
 return {...state,
  lastLecture:state.lastLecture&&ids.has(state.lastLecture)?undefined:state.lastLecture,
  lectures:state.lectures.filter(l=>!lectures.has(l.id)),
  sections:state.sections.filter(s=>!ids.has(s.id)),
  weakConcepts:state.weakConcepts.filter(w=>!ids.has(w.sectionId)),
  attempts:state.attempts.filter(a=>!ids.has(a.sectionId)),
  courses:state.courses.map(c=>c.currentSectionId&&ids.has(c.currentSectionId)?{...c,currentSectionId:null}:c),
  tutorThreads:Object.fromEntries(Object.entries(state.tutorThreads).filter(([k])=>!ids.has(k.split('::')[0])))}
}
