import type { EvidenceCitation } from '../types'

export function SourceEvidence({evidence,showExcerpts=true,open}:{evidence?:EvidenceCitation[];showExcerpts?:boolean;open?:(id:string)=>void}) {
  if (!evidence?.length) return null
  const labels=[...new Set(evidence.map(e=>e.label))]
  const short=(label:string)=>label.match(/\((Page \d+|Slide \d+)\)$/i)?.[1]??label
  return <div className="sw-evidence">
    <p> {labels.map(label=>open?<button className="button" key={label} title={label} onClick={()=>open(evidence.find(e=>e.label===label)!.sourceId)}>{short(label)}</button>:<span key={label}>{label} </span>)}</p>
    {showExcerpts && <details><summary>View sources</summary>
      {evidence.map((e,i)=><blockquote key={e.sourceId+'-'+i}><strong>{e.label}</strong><p>{e.excerpt}</p></blockquote>)}
    </details>}
  </div>
}
