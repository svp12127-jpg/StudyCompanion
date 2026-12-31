import ReactMarkdown from 'react-markdown'
import remarkMath from 'remark-math'
import remarkGfm from 'remark-gfm'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'

export default function RichAnswer({text}:{text:string}){
 return <div className="formatted"><ReactMarkdown remarkPlugins={[remarkGfm,remarkMath]} rehypePlugins={[rehypeKatex]} components={{img:({alt})=><span>{alt}</span>}}>{text}</ReactMarkdown></div>
}
