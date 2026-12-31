import {Fragment,useState,lazy,Suspense} from 'react'

function Code({text,language}:{text:string,language:string}){
 const [status,setStatus]=useState('Copy code')
 return <div className="answer-code"><header>{language}<button onClick={async()=>{
  try{await navigator.clipboard.writeText(text);setStatus('Copied')}catch{setStatus('Select code to copy')}
 }}>{status}</button></header><pre><code>{text}</code></pre></div>
}
function Formula({value}:{value:string}){
 const symbols:Record<string,string>={sum:'∑',infty:'∞',le:'≤',leq:'≤',ge:'≥',geq:'≥',neq:'≠',to:'→',rightarrow:'→',times:'×',cdot:'·',alpha:'α',beta:'β',theta:'θ',Theta:'Θ',pi:'π',in:'∈',forall:'∀',exists:'∃',lambda:'λ',Delta:'Δ',log:'log'}
 const clean=value.replace(/\\([A-Za-z]+)/g,(whole,key)=>symbols[key]??whole)
 return <span className="answer-math">{clean.split(/(\\frac\{[^{}]+\}\{[^{}]+\}|\\sqrt\{[^{}]+\}|[_^](?:\{[^{}]+\}|[\w]))/g).map((v,i)=>{
  const frac=v.match(/^\\frac\{([^{}]+)\}\{([^{}]+)\}$/)
  if(frac)return <span key={i} className="answer-frac"><span>{frac[1]}</span><span>{frac[2]}</span></span>
  if(v.startsWith('\\sqrt{'))return <span key={i}>√({v.slice(6,-1)})</span>
  if(v.startsWith('^'))return <sup key={i}>{v.slice(1).replace(/[{}]/g,'')}</sup>
  if(v.startsWith('_'))return <sub key={i}>{v.slice(1).replace(/[{}]/g,'')}</sub>
  return v
 })}</span>
}
const RichAnswer=lazy(()=>import('./RichAnswer'))
export function Answer({text}:{text:string}){
 if(/\|\s*:?-{3,}/.test(text)&&text.includes('\x60\x60\x60')){
   return <div className="answer">{text.split(/(\x60\x60\x60[^\n]*\n[\s\S]*?\x60\x60\x60)/g).map((part,i)=>i%2?<Simple key={i} text={part}/>:<Suspense key={i} fallback={<Simple text={part}/>}><RichAnswer text={part}/></Suspense>)}</div>
 }
 if(!text.includes('\x60\x60\x60')&&(/\|\s*:?-{3,}|\$\$|\\(?:begin|sum|frac|sqrt|int|lim|prod)\b/.test(text))){
  return <Suspense fallback={<Simple text={text}/>}><RichAnswer text={text}/></Suspense>
 }
 return <Simple text={text}/>
}
function Simple({text}:{text:string}){
 return <div className="answer">{text.split(/(```[^\n]*\n[\s\S]*?```)/g).map((chunk,i)=>{
  if(i%2)return <Code key={i} language={chunk.slice(3,chunk.indexOf('\n')).trim()} text={chunk.slice(chunk.indexOf('\n')+1,-3).trimEnd()}/>
  return <Fragment key={i}>{chunk.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`|\$\$[^$]+\$\$|\$[^$\n]+\$|\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\])/g).map((token,j)=>{
   if(!(j%2))return token
   if(token.startsWith('**'))return <strong key={j}>{token.slice(2,-2)}</strong>
   if(token.startsWith('`'))return <code key={j}>{token.slice(1,-1)}</code>
   const offset=token.startsWith('$')&&!token.startsWith('$$')?1:2
   return <Formula key={j} value={token.slice(offset,-offset)}/>
  })}</Fragment>
 })}</div>
}
