import {useEffect,useState} from 'react'
import './pause.css'

const sessions = [
 ['ClqPtWzozXs','Progressive muscle relaxation'],
 ['Wemm-i6XHr8','Deep breathing'],
 ['TWI639oEzmE','Guided imagery']
]

function localFile(id:string, file?:File|null){
 return new Promise<File|undefined>((resolve,reject)=>{
  const request=indexedDB.open('study-calm-media',1)
  request.onupgradeneeded=()=>request.result.createObjectStore('videos')
  request.onerror=()=>reject(request.error)
  request.onsuccess=()=>{
   const db=request.result
   const tx=db.transaction('videos', file===undefined?'readonly':'readwrite')
   const store=tx.objectStore('videos')
   if(file===null) store.delete(id)
   else if(file) store.put(file,id)
   const read=store.get(id)
   tx.oncomplete=()=>resolve(read.result)
   tx.onabort=()=>reject(tx.error)
   db.close()
  }
 })
}

export function CalmVideos(){
 const [index,select]=useState(0)
 return <div className="calm-videos">
  <small>CHOOSE A PRACTICE</small>
  <div className="pause-actions">{sessions.map(([id,title],i)=><button key={id} type="button" aria-pressed={i===index} onClick={()=>select(i)}>{title}</button>)}</div>
  <Player key={index} index={index} id={sessions[index][0]} title={sessions[index][1]}/>
 </div>
}

function Player({id,title,index}:{id:string,title:string,index:number}){
 const [src,setSrc]=useState('')
 const [stream,setStream]=useState(false)
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(true)
 const [revision,update]=useState(0)
 useEffect(()=>{
  let active=true,url=''
  localFile(id).then(file=>{
   if(!active)return
   if(file)url=URL.createObjectURL(file)
   setSrc(url)
  }).catch(()=>{if(active)setError('Local video storage unavailable. You can still use YouTube.')})
   .finally(()=>{if(active)setBusy(false)})
  return ()=>{active=false;if(url)URL.revokeObjectURL(url)}
 },[id,revision])
 async function change(file:File|null){
  setBusy(true);setError('')
  try{await localFile(id,file);setStream(false);update(n=>n+1)}
  catch{setBusy(false);setError('Could not change the local copy. Check browser storage and free space.')}
 }
 return <>
  {stream?<iframe title={title} src={'https://www.youtube-nocookie.com/embed/'+id} allowFullScreen/>:
   <><p>{src?'Your saved video':'StudyCompanion original · 36 seconds · silent · offline'}</p>
   <video key={src||index} controls playsInline preload="metadata" aria-label={src?title:['Unwind','Easy breathing','A quiet shore'][index]} src={src||'/pause-'+index+'.mp4'} onError={()=>setError('This file could not play. Try another MP4.')}/></>}
  <p>Johns Hopkins Rheumatology · {title}</p>
  <div className="pause-actions">
   <button type="button" onClick={()=>setStream(!stream)}>{stream?'Close stream':'Load YouTube player'}</button>
   <a href={'https://www.youtube.com/watch?v='+id} target="_blank" rel="noreferrer">Open on YouTube ↗</a>
  </div>
  {error&&<p role="status">{error}</p>}
  {src?<button type="button" disabled={busy} onClick={()=>{if(confirm('Remove this browser’s saved copy?'))void change(null)}}>Remove local video</button>:
   <details><summary>Save your own copy for offline playback</summary>
    <p>Choose a video you have permission to use. It stays in this browser until removed or browser storage is cleared or reclaimed.</p>
    <input aria-label={'Choose local video for '+title} type="file" accept="video/mp4,video/webm" disabled={busy} onChange={e=>{const file=e.target.files?.[0];if(file)void change(file);e.target.value=''}}/>
   </details>}
 </>
}
