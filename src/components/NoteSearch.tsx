import {useMemo,useState} from 'react'
import type {Section} from '../types'
import {sectionBlocks} from '../data/sourceGrounding'

export function NoteSearch({section,open,ask}:{section:Section,open?:(id:string)=>void,ask:(q:string)=>void}){
 const [query,setQuery]=useState('')
 const [position,setPosition]=useState(0)
 const blocks=useMemo(()=>sectionBlocks(section),[section])
 const results=useMemo(()=>blocks.filter(b=>!query.trim()||b.text.toLowerCase().includes(query.trim().toLowerCase())||b.label.toLowerCase().includes(query.trim().toLowerCase())),[blocks,query])
 const idx=Math.min(position,results.length-1)
 const item=results[idx]
 if(!blocks.length)return <p>No notes yet.</p>
 return <section className="note-search">
  <input type="search" aria-label="Search within lecture" value={query} placeholder="Find a term or page…" onChange={e=>{setQuery(e.target.value);setPosition(0)}}/>
  {item?<><div className="focus-actions">
    <button disabled={idx===0} onClick={()=>setPosition(idx-1)}>Previous</button>
    <span>{idx+1} / {results.length}</span>
    <button disabled={idx===results.length-1} onClick={()=>setPosition(idx+1)}>Next</button>
    {open&&item.label.match(/\.pdf \(Page /i)&&<button onClick={()=>open(item.id)}>Open in PDF</button>}
    {item.text&&<button onClick={()=>ask('Explain this passage from '+item.label+' in simple terms: '+item.text.slice(0,1000))}>Ask about passage</button>}
   </div><strong>{item.label}</strong>
   <pre className="sw-notes-pre" key={item.id}>{item.text||'No readable text here.'}</pre></>:<p>No matching notes.</p>}
 </section>
}
