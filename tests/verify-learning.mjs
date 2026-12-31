// Integration checks use real extraction functions and mocked model responses;
// no API key, external AI call or actual student content is required.
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import JSZip from 'jszip'
import {JSDOM} from 'jsdom'
import {fileURLToPath} from 'node:url'

const dom=new JSDOM('')
globalThis.DOMParser=dom.window.DOMParser
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',optimizeDeps:{disabled:true}})
const originalFetch=globalThis.fetch
let passed=0
async function test(name,fn){await fn();passed++;console.log('PASS: '+name)}
try {
  const load=(p)=>server.ssrLoadModule('/src/'+p+'.ts')
  const pdf=await load('data/pdfReader')
  const pdfjs=await import('pdfjs-dist/legacy/build/pdf.mjs')
  pdfjs.GlobalWorkerOptions.workerSrc=new URL('../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs',import.meta.url).href
  const options=fileURLToPath(new URL('../node_modules/pdfjs-dist/',import.meta.url)).replaceAll('\\','/')
  const {reconstructPageLines}=await load('data/pdfLayout')
  const docs=await load('data/docExtractors')
  const zipReader=await load('data/zipReader')
  const grounding=await load('data/sourceGrounding')
  const org=await load('data/noteOrganizer')
  const gen=await load('ai/learningGenerator')
  const tutor=await load('ai/tutorEngine')
  const progress=await load('data/learningProgress')
  const {normalizePersistedState,validateBackupPayload}=await load('data/storage')

  await test('Progress excludes reveal-only attempts and counts each question once per section',async()=>{
    const {questionCounts,computeCourseMetrics}=await load('data/studyData')
    const attempt={courseId:'a',sectionId:'s',questionId:'q',outcome:'correct',steps:[{}]}
    const attempts=[attempt,attempt,{...attempt,questionId:'r',steps:[],revealedSolution:true},
      {...attempt,sectionId:'t',revealedSolution:true}]
    assert.deepEqual(questionCounts(attempts),{attempted:2,solved:1})
    const metrics=computeCourseMetrics({id:'a',currentSectionId:'removed'},[],[{courseId:'a',id:'s',title:'Next'}],attempts)
    assert.equal(metrics.questionsAttempted,2)
    assert.equal(metrics.currentSectionTitle,'Next')
  })
  await test('Malformed backups fail closed and old AI credential fields are dropped',async()=>{
    for(const bad of [{courses:[null]},{courses:[],plan:{}},{courses:[],preferences:{user:{name:7}}},{courses:[],sections:{}},{courses:[],tutorThreads:{x:[null]}},{courses:[],attempts:[{}]}]){
      assert.equal(validateBackupPayload(bad),null)
    }
    const restored=validateBackupPayload({courses:[],preferences:{ai:{apiKey:'private-test',endpoint:'https://example.org?key=private-test'}}})
    assert.ok(restored)
    assert.ok(!JSON.stringify(restored).includes('private-test'))
  })
  await test('Direct requests reject unsafe URLs and keep Gemini keys out of URLs',async()=>{
    const {safeEndpoint}=await load('data/endpoint')
    for(const url of ['https://a:b@example.org','http://example.org','https://example.org/?key=value','https://example.org/#token'])assert.equal(safeEndpoint(url),false)
    assert.equal(safeEndpoint('http://127.0.0.1:8787/api/ai'),true)
    const client=await load('ai/aiClient')
    const prior=globalThis.fetch
    let calls=0
    try{
      client.setSessionApiKey('test-only')
      globalThis.fetch=async(url,init)=>{
        calls++
        assert.ok(!url.includes('test-only'))
        assert.equal(init.headers['x-goog-api-key'],'test-only')
        assert.equal(init.redirect,'error')
        return Response.json({candidates:[{content:{parts:[{text:'OK'}]}}]})
      }
      await assert.rejects(client.callAIProvider({provider:'openai-compatible',endpoint:'http://example.org'},[]))
      assert.equal(calls,0)
      assert.equal((await client.callAIProvider({provider:'gemini'},[{role:'user',content:'Test'}])).text,'OK')
      assert.equal(calls,1)
    }finally{client.setSessionApiKey('');globalThis.fetch=prior}
  })

  const stream='BT /F1 12 Tf 72 720 Td (Groups satisfy the identity axiom.) Tj ET'
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream']
  let pdfText='%PDF-1.4\n',offsets=[0]
  for(let i=0;i<objects.length;i++){offsets.push(pdfText.length);pdfText+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n'}
  const xref=pdfText.length
  pdfText+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n'
  await test('Real generated PDF read via PDF.js with original page reference',async()=>{
    const pages=await pdf.readPdf(new File([pdfText],'Groups.pdf'),options)
    assert.equal(pages.length,1);assert.equal(pages[0].label,'Page 1');assert.match(pages[0].text,/identity axiom/);assert.equal(pages[0].isEmptyOrScanned,false)
  })
  await test('PDF run reconstruction preserves adjacent text, Unicode and probable superscript',()=>{
    const run=(str,x,y,height,width)=>({str,transform:[height,0,0,height,x,y],height,width})
    assert.equal(reconstructPageLines([run('x',0,100,12,6),run('2',6,105,7,4),run('+',13,100,12,7),run('∑',25,100,12,8),run('next',0,80,12,20)]),'x^{2} + ∑\nnext')
  })
  await test('Real DOCX extraction preserves superscript notation in text',async()=>{
    const zip=new JSZip()
    zip.file('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
    zip.file('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
    zip.file('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>x</w:t></w:r><w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:t>2</w:t></w:r></w:p></w:body></w:document>')
    const r=await docs.extractDocx(new File([await zip.generateAsync({type:'uint8array'})],'math.docx'))
    assert.match(r.units[0].text,/x\^\{2\}/)
  })
  const pptx=new JSZip()
  pptx.file('ppt/slides/slide1.xml','<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:p><a:r><a:t>Group identity</a:t></a:r></a:p><p:pic/></p:sld>')
  pptx.file('ppt/slides/_rels/slide1.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide7.xml"/></Relationships>')
  pptx.file('ppt/notesSlides/notesSlide7.xml','<p:notes xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:p><a:r><a:t>Prove uniqueness.</a:t></a:r></a:p></p:notes>')
  const pptBytes=await pptx.generateAsync({type:'uint8array'})
  await test('Actual PPTX extractor follows notes relationship and identifies images',async()=>{
    const r=await docs.extractPptx(new File([pptBytes],'lecture.pptx'))
    assert.equal(r.units[0].label,'Slide 1');assert.match(r.units[0].text,/Prove uniqueness/);assert.equal(r.units[0].hasDiagrams,true)
  })
  await test('Actual mixed ZIP extraction, Markdown headings, unsupported entry and retrieving original PDF',async()=>{
    const archive=new JSZip()
    archive.file('Week 1/notes.md','# Groups\nA group has an identity.\n# Rings\nA ring has two operations.')
    archive.file('Week 1/slides.pptx',pptBytes);archive.file('unknown.xyz','unsupported');archive.file('__MACOSX/._junk','junk')
    const packageFile=new File([await archive.generateAsync({type:'uint8array'})],'mixed.zip')
    const r=await zipReader.extractSupportedFilesFromZip(packageFile)
    assert.equal(r.extractedDocs.length,2);assert.equal(r.ignoredSystemFiles,1);assert.deepEqual(r.unsupportedFiles,['unknown.xyz'])
    assert.equal(r.extractedDocs.find(d=>d.format==='md').units.length,2)
    archive.file('Week 2/nested.pdf',pdfText)
    const nested=new File([await archive.generateAsync({type:'uint8array'})],'nested.zip')
    assert.equal(await (await zipReader.readZipEntry(nested,'Week 2/nested.pdf')).text(),pdfText)
  })

  const course={id:'alg',name:'Abstract Algebra',subjectDomain:'abstract-algebra'}
  const config={provider:'proxy',endpoint:'http://mock.invalid',model:'mock',sendOnlyCurrentSection:true}
  const offline={...config,provider:'local-fallback'}
  const unit=(i,text)=>({index:i,label:'Page '+i,text,isEmptyOrScanned:false,ocrApplied:false})
  const doc={id:'doc',courseId:'alg',fileId:'file',sourcePath:'Lecture.pdf',title:'Lecture',format:'pdf',units:Array.from({length:82},(_,i)=>unit(i+1,'Group axiom proof and identity: statement number '+(i+1))),warnings:[]}
  const local=org.proposeOrganisationFromDocuments('alg',[doc],[])
  const section=local.sections[0]
  const other=org.createLectureChats('alg',[{...doc,id:'second',title:'Other lecture',units:[unit(1,'Other notes')]}],local.lectures)
  await test('One chat per document with direct retrieval of the last page',async()=>{
    const result=org.createLectureChats('alg',[doc,{...doc,id:'next',units:[unit(1,'More')]}],[])
    assert.equal(result.lectures.length,2)
    assert.equal(result.sections.length,2)
    assert.notEqual(result.sections[0].lectureId,result.sections[1].lectureId)
    assert.equal(result.sections[0].sourceBlocks.length,82)
    assert.match(grounding.selectContext(result.sections[0],'Explain page 82')[0].label,/Page 82/)
  })
  await test('Lecture cleanup isolates legacy chats, notes, materials and other courses',async()=>{
    const {clearLecture}=await load('data/clearLecture')
    const second=other.sections[0]
    const old=local.sections[1].id+'::chat-old'
    const state={lectures:[...local.lectures,...other.lectures],documents:[doc],
      sections:[{...section,completed:true,summary:{},questions:[{id:'first'}],flashcards:[{}]},...local.sections.slice(1),second],
      attempts:[{sectionId:section.id},{sectionId:second.id}],weakConcepts:[{sectionId:section.id}],
      tutorThreads:{[old]:[{}],[section.id]:[{}],[second.id]:[{}]}}
    const clean=mode=>clearLecture(state,section.lectureId,mode)
    assert.deepEqual(Object.keys(clean('chat').tutorThreads),[second.id])
    assert.equal(clean('chat').sections[0].content,section.content)
    assert.equal(clean('chat').sections[0].clearVersion,1)
    assert.equal(clean('chat').sections.at(-1),second)
    assert.equal(clean('materials').tutorThreads,state.tutorThreads)
    assert.equal(clean('materials').attempts.length,1)
    assert.equal(clean('ai').sections[0].content,section.content)
    assert.equal(clean('ai').sections[0].questions.length,0)
    const notes=clean('notes')
    assert.equal(notes.sections[0].content,'')
    assert.equal(notes.sections[0].questions[0].needsReview,true)
    assert.equal(notes.attempts,state.attempts)
    assert.equal(notes.documents[0].units[0].text,'')
    assert.equal(grounding.chunksForSection(notes.sections[0]).length,0)
    const restored=grounding.refreshSectionSources(notes.sections[0],doc)
    assert.match(restored.content,/Group axiom/)
    const all=clean('all')
    assert.equal(all.sections[0].completed,false)
    assert.equal(all.sections[0].flashcards.length,0)
    assert.equal(all.sections.at(-1),second)
    assert.equal(all.weakConcepts.length,0)
    const shared={...state,lectures:[...state.lectures,{id:'another',sourceDocIds:[doc.id]}]}
    assert.equal(clearLecture(shared,section.lectureId,'all').documents[0],doc)
  })
  let responses=()=>({}),requests=[]
  globalThis.fetch=async(_url,opts)=>{
    const body=JSON.parse(opts.body);requests.push(body)
    const value=responses(body)
    return new Response(JSON.stringify({text:typeof value==='string'?value:JSON.stringify(value),model:'mock'}),{headers:{'Content-Type':'application/json'}})
  }
  await test('82 units are preserved in local and AI organisation across batches',async()=>{
    assert.equal(local.sections.flatMap(s=>s.sourceBlocks).length,82)
    requests=[];responses=body=>({lectures:[{title:'Batch',sections:[{title:'All units',unitIds:JSON.parse(body.messages.at(-1).content).map(u=>u.unitId)}]}]})
    const r=await org.proposeOrganisationWithAI(config,'Algebra','alg',[doc],[])
    assert.equal(r.mode,'ai');assert.equal(requests.length,3)
    assert.equal(new Set(r.sections.flatMap(s=>s.sourceBlocks.map(b=>b.id))).size,82)
  })
  await test('AI organisation with omitted/duplicate units falls back without losing pages',async()=>{
    responses=()=>({lectures:[{title:'Bad',sections:[{title:'Incomplete',unitIds:[0,0]}]}]})
    const r=await org.proposeOrganisationWithAI(config,'Algebra','alg',[doc],[])
    assert.equal(r.mode,'heuristic');assert.equal(r.sections.flatMap(s=>s.sourceBlocks).length,82)
  })
  await test('Old saved sections migrate only when exact provenance can be established',()=>{
    const old={...section,sourceBlocks:undefined,content:doc.units.slice(0,4).map(u=>'['+u.label+']\n'+u.text).join('\n\n')}
    assert.equal(normalizePersistedState({documents:[doc],sections:[old]}).sections[0].sourceBlocks.length,4)
    const edited={...old,content:'My own edited explanation'}
    assert.equal(grounding.upgradeLegacySectionSources(edited,[doc]),edited)
  })
  await test('Manual/OCR source correction updates linked section without losing history',()=>{
    const q={id:'old-question'}
    const original={...section,questions:[q],summary:{},completed:true}
    const corrected={...doc,units:doc.units.map(u=>u.index===1?{...u,text:'Corrected equation: x² + y²',extractionMethod:'manual'}:u)}
    const updated=grounding.refreshSectionSources(original,corrected)
    assert.match(updated.content,/Corrected equation/);assert.equal(updated.questions[0].id,'old-question');assert.equal(updated.questions[0].needsReview,true);assert.equal(updated.completed,true);assert.equal(updated.materialsStale,true)
    assert.equal(grounding.refreshSectionSources(local.sections[1],corrected),local.sections[1])
  })
  await test('Long source chunking covers the whole text and retrieves relevant late passage',()=>{
    const content=('General lecture content. '.repeat(1000))+'\nUnique term: Lagrange theorem.'
    const long={...section,sourceBlocks:[{...section.sourceBlocks[0],text:content}]}
    const chunks=grounding.chunksForSection(long)
    assert.equal(chunks.map(c=>c.text).join(''),content)
    assert.ok(grounding.selectContext(long,'Lagrange theorem',[],3000)[0].text.includes('Lagrange'))
    assert.equal(grounding.batchChunks(chunks).flat().length,chunks.length)
  })
  const source=grounding.chunksForSection(section)[0]
  const evidence=[{sourceId:source.id,excerpt:'Group axiom proof and identity'}]
  const question={id:'q1',sectionId:section.id,courseId:'alg',prompt:'Explain the identity axiom.',type:'proof',marks:4,hints:['Recall definition','Consider two identities','Compare their product'],solution:'Apply the identity condition in both directions.',keyConcepts:['identity axiom'],createdAt:1}
  const payload=(ev=evidence)=>({summary:{definitions:['Identity axiom'],coreConcepts:['Groups'],theoremsAndProperties:[],equations:[],examples:[],observations:[],connections:[],supplementalNotes:[],evidence:ev},questions:[{...question,evidence:ev},{...question,prompt:'How do identities act on group elements?',evidence:ev}],flashcardsAppropriate:false,flashcardsNote:'Proof practice preferred',flashcards:[]})
  await test('Generation validates question source IDs and excerpts and progressive hints',async()=>{
    responses=()=>payload()
    const r=await gen.generateSectionLearningContent(config,course,section)
    assert.equal(r.usedFallback,false);assert.equal(r.questions.length,2)
    assert.equal(r.questions[0].evidence[0].label,source.label);assert.equal(r.questions[0].hints.length,3)
    responses=()=>payload([{sourceId:'invented',excerpt:'Invented source text'}])
    assert.equal((await gen.generateSectionLearningContent(config,course,section)).usedFallback,true)
    responses=()=>payload([{sourceId:source.id,excerpt:'Fabricated lecture statement'}])
    assert.equal((await gen.generateSectionLearningContent(config,course,section)).usedFallback,true)
  })
  await test('Empty AI question bank rejected; unreadable notes do not produce questions',async()=>{
    responses=()=>({...payload(),questions:[]})
    assert.equal((await gen.generateSectionLearningContent(config,course,section)).usedFallback,true)
    const r=await gen.generateSectionLearningContent(offline,course,{...section,sourceBlocks:[{...section.sourceBlocks[0],text:''}]})
    assert.equal(r.questions.length,0)
  })
  await test('Generation sends all batches of a long section and preserves unique questions',async()=>{
    const long={...section,sourceBlocks:[{...section.sourceBlocks[0],text:'Group identity defined. '.repeat(800)}]}
    requests=[]
    responses=body=>{
      const prompt=body.messages.at(-1).content, batch=JSON.parse(prompt.split('Sources: ')[1].split('\nSchema: ')[0])
      const e=[{sourceId:batch[0].sourceId,excerpt:'Group identity defined.'}]
      const result=payload(e)
      result.questions=result.questions.map((q,i)=>({...q,prompt:'Question '+requests.length+'-'+i}))
      return result
    }
    const r=await gen.generateSectionLearningContent(config,course,long)
    assert.equal(r.usedFallback,false);assert.ok(requests.length>1);assert.equal(r.questions.length,requests.length*2)
    const ids=requests.flatMap(b=>JSON.parse(b.messages.at(-1).content.split('Sources: ')[1].split('\nSchema: ')[0]).map(c=>c.sourceId))
    assert.deepEqual(ids,grounding.chunksForSection(long).map(c=>c.id))
  })
  await test('Disconnected tutor never fabricates replies and connected summaries stay short, relevant and cited',async()=>{
    const lecture=org.createLectureChats('alg',[{...doc,units:[
      unit(1,'Staff directory and administrative details'),
      unit(2,'Summary\n• Transactions protect changes.\n• Storage is independent of applications.'),
      unit(3,'Indexes speed up lookups in a table.')
    ]}],[]).sections[0]
    const ask=(userQuestion,provider=config)=>tutor.askSectionTutor({config:provider,course,section:lecture,thread:[{role:'tutor',content:'Staff directory '.repeat(120)}],weakConcepts:[],recentAttempts:[],userQuestion})
    const count=requests.length
    for(const q of ['Hi!','Explain simply','What are indexes?','What is photosynthesis?','page 3']){
      const result=await ask(q,offline)
      assert.equal(result.sourceMode,'unavailable')
      assert.equal(result.evidence,undefined)
      assert.doesNotMatch(result.reply,/Transactions|Indexes|Hi!|Staff directory/)
    }
    assert.equal(requests.length,count)
    responses=body=>{
      const {question,sources}=JSON.parse(body.messages.at(-1).content)
      if(question==='Hi!'){assert.deepEqual(sources,[]);return {answer:'',supplemental:'Hi!',evidence:[]}}
      if(question.includes('photosynthesis'))return {answer:'',supplemental:'Beyond this lecture',evidence:[]}
      const excerpt=question==='Explain simply'?'Transactions protect changes.':'Indexes speed up lookups in a table.'
      const match=grounding.chunksForSection(lecture).find(c=>c.text.includes(excerpt))
      assert.ok(JSON.stringify(sources).includes(match.id))
      return {answer:excerpt,supplemental:'',evidence:[{sourceId:match.id,excerpt}]}
    }
    const greeting=await ask('Hi!')
    assert.deepEqual(greeting.evidence,[])
    assert.match(greeting.reply,/Hi!/)
    const summary=await ask('Explain simply')
    assert.equal(summary.sourceMode,'ai');assert.equal(summary.evidence.length,1)
    assert.match(summary.reply,/Transactions/)
    assert.doesNotMatch(summary.reply,/Staff directory|Indexes/)
    assert.ok(summary.reply.length<230)
    assert.match((await ask('What are indexes?')).reply,/lookups/)
    assert.deepEqual((await ask('What is photosynthesis?')).evidence,[])
    assert.match((await ask('page 3')).reply,/Indexes/)
  })
  await test('Deleting old lectures removes earlier section chats and resume links only for those lectures',async()=>{
    const {removeLectures}=await load('data/clearLecture')
    const first=local.sections[0], second=other.sections[0]
    const result=removeLectures({courses:[{...course,currentSectionId:first.id}],lastLecture:first.id,
      sections:[...local.sections,second],lectures:[...local.lectures,...other.lectures],
      weakConcepts:[{sectionId:first.id}],attempts:[{sectionId:second.id}],
      tutorThreads:{[first.id]:[{}],[local.sections[1].id+'::old']:[{}],[second.id]:[{}]}},[first.lectureId])
    assert.deepEqual(Object.keys(result.tutorThreads),[second.id])
    assert.deepEqual(result.sections,[second])
    assert.equal(result.courses[0].currentSectionId,null)
    assert.equal(result.lastLecture,undefined)
    assert.equal(result.attempts.length,1)
  })

  await test('Missing session keys and usage limits give distinct, sanitised errors',async()=>{
    const client=await load('ai/aiClient')
    const {describeError}=await load('ai/connection')
    client.setSessionApiKey('')
    const before=requests.length
    await assert.rejects(client.callAIProvider({...config,provider:'openai-compatible'},[]),/session key is missing/i)
    assert.equal(requests.length,before)
    assert.match(describeError(new Error('AI proxy error (429)'),config),/usage limit/)
    assert.match(describeError(new Error('No API key configured'),config),/server key/)
    assert.doesNotMatch(describeError(new Error('HTTP 401 SECRET'),config),/SECRET/)
    assert.match(describeError(new TypeError('Failed to fetch'),config),/proxy/)
  })
  await test('Greetings omit source pages and private attempt context',async()=>{
    responses=()=>({answer:'',supplemental:'Hello!',evidence:[]})
    const r=await tutor.askSectionTutor({config,course,section,thread:[],weakConcepts:[],recentAttempts:[],userQuestion:'Hi'})
    assert.equal(r.reply,'Hello!')
    assert.doesNotMatch(requests.at(-1).messages.at(-1).content,/Group axiom proof/)
  })
  await test('Tutor sends current question once and respects current-section privacy',async()=>{
    const related={...section,id:'related',sourceBlocks:[{...section.sourceBlocks[0],id:'related:1',label:'Related.pdf',text:'Lagrange theorem and subgroup order'}]}
    const unrelated={...related,id:'outside',courseId:'other',sourceBlocks:[{...related.sourceBlocks[0],id:'outside:1',label:'Outside.pdf'}]}
    const prompt='What is Lagrange theorem?'
    const params={config,course,section,thread:[{role:'user',content:prompt}],weakConcepts:[],recentAttempts:[],userQuestion:prompt,relatedSections:[related,unrelated]}
    requests=[];responses=()=>({answer:'',supplemental:'Additional explanation',evidence:[]})
    await tutor.askSectionTutor(params)
    const messages=requests[0].messages
    assert.equal(messages.filter(m=>m.role==='user').length,1)
    assert.ok(!messages.at(-1).content.includes('Related.pdf'))
    await tutor.askSectionTutor({...params,config:{...config,sendOnlyCurrentSection:false}})
    assert.ok(requests[1].messages.at(-1).content.includes('Related.pdf'))
    assert.ok(!requests[1].messages.at(-1).content.includes('Outside.pdf'))
  })
  await test('Tutor rejects fabricated citations and labels supplemental context',async()=>{
    const params={config,course,section,thread:[],weakConcepts:[],recentAttempts:[],userQuestion:'Explain identity'}
    responses=()=>({answer:'Definition',supplemental:'Further explanation',evidence})
    const valid=await tutor.askSectionTutor(params)
    assert.equal(valid.sourceMode,'ai');assert.match(valid.reply,/Supplemental/);assert.equal(valid.evidence[0].sourceId,source.id)
    responses=()=>({answer:'Grounded answer',evidence})
    const short=await tutor.askSectionTutor(params)
    assert.equal(short.sourceMode,'ai');assert.equal(short.evidence[0].sourceId,source.id)
    responses=()=>({supplemental:'Extra explanation'})
    assert.equal((await tutor.askSectionTutor(params)).reply,'Extra explanation')
    responses=()=> 'Plain response from a compatible model'
    const plain=await tutor.askSectionTutor(params)
    assert.match(plain.reply,/not verified/);assert.deepEqual(plain.evidence,[])
    responses=()=>({answer:'Unsupported',supplemental:'',evidence:[{sourceId:'fake',excerpt:'made up text'}]})
    assert.equal((await tutor.askSectionTutor(params)).sourceMode,'unavailable')
  })
  const attemptParams={config,course,section,question,previousSteps:[],studentReasoning:'Every group element is an identity.'}
  await test('Reasoning verdicts distinguish mistakes, insufficient and unavailable; reject string booleans',async()=>{
    const base={whatWasRight:'You identified the identity concept.',breakPoint:'Uniqueness is missing.',feedback:'Check the defining property.',hintGiven:'Try the product of two identities.',weakConcepts:['identity axiom']}
    responses=()=>({...base,verdict:'incorrect'})
    const r=await tutor.evaluateReasoningAttempt(attemptParams)
    assert.equal(r.step.verdict,'incorrect');assert.deepEqual(r.weakConcepts,['identity axiom'])
    responses=()=>({...base,verdict:'insufficient'})
    assert.deepEqual((await tutor.evaluateReasoningAttempt(attemptParams)).weakConcepts,[])
    responses=()=>({...base,verdict:'incorrect',isCorrect:'false'})
    const invalid=await tutor.evaluateReasoningAttempt(attemptParams)
    assert.equal(invalid.step.verdict,'unassessed');assert.equal(invalid.step.isCorrect,false)
    assert.equal((await tutor.evaluateReasoningAttempt({...attemptParams,config:offline})).step.verdict,'unassessed')
    responses=()=>({...base,verdict:'correct',breakPoint:'',hintGiven:''})
    assert.equal((await tutor.evaluateReasoningAttempt(attemptParams)).step.isCorrect,true)
  })
  await test('Hints progress after retries; reference solution is not returned on offline attempt',async()=>{
    const r=await tutor.evaluateReasoningAttempt({...attemptParams,config:offline,previousSteps:[{},{}]})
    assert.equal(r.step.hintGiven,question.hints[2]);assert.equal(r.step.verdict,'unassessed')
    assert.ok(!r.step.feedback.includes(question.solution))
  })
  await test('Weak-concept tracking retains reasoning examples and requires distinct independent correct questions',()=>{
    const base={id:'a1',courseId:'alg',sectionId:section.id,questionId:'q1',steps:[],revealedSolution:false,weakConceptsIdentified:['identity axiom']}
    const step={reasoning:'My proof',feedback:'Not unique',breakPoint:'Missing identity axiom',isCorrect:false,verdict:'incorrect',timestamp:1}
    const attempt={...base,steps:[step]}
    let weak=progress.updateWeakConcepts([],attempt,['identity axiom','Identity Axiom'],question)
    assert.equal(weak.length,1);assert.equal(weak[0].mistakeCount,1);assert.match(weak[0].examples[0],/My proof/)
    assert.equal(progress.updateWeakConcepts(weak,{...attempt,steps:[{...step,verdict:'unassessed'}]},['identity axiom'],question),weak)
    const correct={...attempt,steps:[{...step,isCorrect:true,verdict:'correct'}]}
    weak=progress.updateWeakConcepts(weak,correct,[],question)
    weak=progress.updateWeakConcepts(weak,correct,[],question)
    assert.equal(weak[0].successfulRetries,1);assert.equal(weak[0].resolved,false)
    weak=progress.updateWeakConcepts(weak,{...correct,questionId:'q2',revealedSolution:true},[],question)
    assert.equal(weak[0].resolved,false)
    weak=progress.updateWeakConcepts(weak,{...correct,questionId:'q2'},[],question)
    assert.equal(weak[0].resolved,true)
    weak=progress.updateWeakConcepts(weak,attempt,['identity axiom'],question)
    assert.equal(weak[0].successfulRetries,0);assert.equal(weak[0].resolved,false)
    const other={...question,id:'other',courseId:'different'}
    assert.equal(progress.prioritiseQuestions([other,question],[],weak)[0].id,question.id)
  })

  await test('Low quality handwriting is withheld, manual corrections and clean notes survive',async()=>{
    const {cleanText}=await load('data/reading')
    const noise='Eee A i HHH zz xx aa ABcDe XyZy EEE ff hh UU qq iii ttw ee o aa jj bb ee'
    assert.equal(cleanText({text:noise}),'')
    assert.equal(cleanText({text:'maybe',ocrConfidence:32}),'')
    assert.equal(cleanText({text:'x=1',ocrConfidence:32,extractionMethod:'manual'}),'x=1')
    const d={...doc,units:[unit(1,'A graph is a collection of vertices and edges.')]}
    assert.equal(org.createLectureChats('alg',[d],[]).sections[0].flashcards.length,1)
  })
  await test('Difficulty affects AI instructions and disconnected generation creates no tasks',async()=>{
    const easy=await gen.generateSectionLearningContent(offline,course,section,'Easy')
    const hard=await gen.generateSectionLearningContent(offline,course,section,'Hard')
    for (const r of [easy,hard]){
      assert.equal(r.usedFallback,true);assert.equal(r.summary,undefined)
      assert.deepEqual(r.questions,[]);assert.deepEqual(r.flashcards,[])
    }
    responses=()=>payload()
    const result=await gen.generateSectionLearningContent(config,course,section,'Easy')
    assert.equal(result.usedFallback,false)
    assert.match(requests.at(-1).messages[0].content,/Easy difficulty/)
    responses=()=>payload()
    await gen.generateSectionLearningContent(config,course,section,'Hard')
    assert.match(requests.at(-1).messages[0].content,/Hard difficulty/)
  })
  await test('Vision request passes the selected image to the proxy only on that call',async()=>{
    const client=await load('ai/aiClient')
    responses=()=> 'transcript'
    await client.callAIProvider(config,[{role:'user',content:'Read this',image:'ZmFrZQ=='}])
    assert.equal(requests.at(-1).messages[0].image,'ZmFrZQ==')
    await client.callAIProvider(config,[{role:'user',content:'Next'}])
    assert.equal(requests.at(-1).messages[0].image,undefined)
  })

  await test('Section workspace UI hides metadata, accepts feedback and preserves attempted question on regeneration',async()=>{
    const w=dom.window
    for(const k of ['window','document','HTMLElement','HTMLInputElement','HTMLTextAreaElement','HTMLButtonElement','KeyboardEvent','MouseEvent','Event','Node']) {
      Object.defineProperty(globalThis,k,{value:k==='window'?w:w[k],configurable:true,writable:true})
    }
    Object.defineProperty(globalThis,'navigator',{value:w.navigator,configurable:true})
    globalThis.IS_REACT_ACT_ENVIRONMENT=true
    const React=await import('react')
    const {createRoot}=await import('react-dom/client')
    const {SectionWorkspace}=await server.ssrLoadModule('/src/components/SectionWorkspace.tsx')
    const {act,createElement,useState}=React
    await test('Code, simple math and source search render safely',async()=>{
      const {Answer}=await server.ssrLoadModule('/src/components/Answer.tsx')
      const {NoteSearch}=await server.ssrLoadModule('/src/components/NoteSearch.tsx')
      const host=w.document.createElement('div'),root=createRoot(host)
      try{
        await act(async()=>root.render(createElement(Answer,{text:'**Term** $x^2$\n```cpp\nint i=0;\n```\n<img src=x>'})))
        assert.equal(host.querySelector('sup').textContent,'2')
        assert.equal(host.querySelector('pre code').textContent,'int i=0;')
        assert.equal(host.querySelector('img'),null)
        await act(async()=>root.render(createElement(NoteSearch,{section,ask:()=>{}})))
        assert.equal(host.querySelectorAll('pre').length,1)
        const field=host.querySelector('input')
        await act(async()=>{Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype,'value').set.call(field,'Page 3');field.dispatchEvent(new w.Event('input',{bubbles:true}))})
        assert.match(host.querySelector('pre').textContent,/number 3/)
      }finally{await act(async()=>root.unmount())}
    })
    await test('Exam support is local, private and accessible during tutor use',async()=>{
      const {StudyTools}=await server.ssrLoadModule('/src/components/StudyTools.tsx')
      const {studySafety}=await load('ai/studySafety')
      assert.match(studySafety('I am terrified of my exam'),/overwhelmed/)
      assert.match(studySafety("I can't breathe"),/emergency/)
      assert.equal(studySafety('Explain BFS'),undefined)
      const node=w.document.createElement('div'),root=createRoot(node)
      w.document.body.append(node)
      w.HTMLDialogElement.prototype.showModal=function(){this.open=true}
      w.HTMLDialogElement.prototype.close=function(){this.open=false}
      const click=async label=>act(async()=>[...node.querySelectorAll('button')].find(b=>b.textContent===label).click())
      const before=requests.length
      let connected
      try{
        await act(async()=>root.render(createElement(StudyTools,{config:offline,connect:c=>{connected=c},inRoom:false})))
        await click('I’m overwhelmed')
        assert.match(node.textContent,/Breathe in/)
        await click('More support')
    await click('Next')
        assert.match(node.textContent,/chair meets your back/)
        await click('This feels worse')
        assert.match(node.textContent,/invigilator/)
        await click('Back to grounding')
        await click('Guided videos')
        assert.equal(node.querySelector('iframe'),null)
        await click('Guided imagery')
        await click('Load YouTube player')
        assert.match(node.querySelector('iframe').src,/TWI639oEzmE/)
        await click('Try gentle breathing')
        assert.equal(node.querySelector('iframe'),null)
        assert.match(node.textContent,/No holding or forcing/)
        await click('I keep expecting to fail')
        node.querySelector('textarea').value='private note'
        await click('Close')
        assert.equal(node.querySelector('textarea'),null)
        assert.equal(requests.length,before)
        responses=()=> 'OK'
        await click('Tutor');await click('Connect AI')
        assert.equal(connected.provider,'proxy')
        assert.equal(requests.at(-1).messages.length,1)
        assert.equal(requests.at(-1).messages[0].content,'Reply with OK.')
        await act(async()=>root.render(createElement(StudyTools,{config,connect:()=>{},inRoom:false})))
        const ask=async text=>{
          const field=node.querySelector('textarea')
          await act(async()=>{Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype,'value').set.call(field,text);field.dispatchEvent(new w.Event('input',{bubbles:true}))})
          await click('Send')
        }
        await ask('I am panicking')
        assert.equal(requests.length,before+1)
        await ask('What is a spanning tree?')
        await ask('Give me an example')
        assert.equal(requests.at(-1).messages.at(-3).content,'What is a spanning tree?')
        assert.doesNotMatch(JSON.stringify(requests.at(-1)),/panicking|private note/)
      }finally{await act(async()=>root.unmount())}
    })
    await test('Upcoming exam plan prioritises repeated mistakes and links to their lecture',async()=>{
      const {ExamPlan}=await server.ssrLoadModule('/src/components/ExamPlan.tsx')
      const host=w.document.createElement('div'),root=createRoot(host)
      const data={courses:[course],lectures:[...local.lectures,...other.lectures],sections:[...local.sections,...other.sections],weakConcepts:[{courseId:course.id,sectionId:other.sections[0].id,mistakeCount:4,concept:'Identity proof'}],plan:{exams:{[course.id]:'2027-01-03'}}}
      let selected
      try{
        await act(async()=>root.render(createElement(ExamPlan,{data,today:Date.parse('2027-01-01')/86400000,open:(_,id)=>{selected=id}})))
        assert.equal(host.querySelectorAll('button').length,3)
        assert.match(host.querySelector('button').textContent,/Identity proof/)
        await act(async()=>host.querySelector('button').click())
        assert.equal(selected,other.sections[0].id)
      }finally{await act(async()=>root.unmount())}
    })
    await test('Mock exam keeps solutions hidden until finish and locks answers',async()=>{
      const {MockExam}=await server.ssrLoadModule('/src/components/MockExam.tsx')
      const host=w.document.createElement('div'),root=createRoot(host)
      try{
        await act(async()=>root.render(createElement(MockExam,{questions:[{...question,id:'test',solution:'Reference solution'}]})))
        assert.doesNotMatch(host.textContent,/Reference solution/)
        await act(async()=>host.querySelector('button').click())
        assert.match(host.textContent,/Reference solution/)
        assert.equal(host.querySelector('textarea').readOnly,true)
      }finally{await act(async()=>root.unmount())}
    })
    await test('Study room countdown pauses, resumes and saves across remounts',async()=>{
    const {StudyRoom}=await server.ssrLoadModule('/src/components/StudyRoom.tsx')
    const {ClockProvider,ClockLabel}=await server.ssrLoadModule('/src/components/Clock.tsx')
    const host=w.document.createElement('div')
    let root=createRoot(host), now=1000
    const originalNow=Date.now, descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
    const map=new Map(), storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v))}
    Object.defineProperty(globalThis,'localStorage',{value:storage,configurable:true,writable:true})
    Date.now=()=>now
    const click=async label=>act(async()=>[...host.querySelectorAll('button')].find(x=>x.textContent===label).click())
    const render=async()=>act(async()=>root.render(createElement(ClockProvider,null,createElement(ClockLabel),createElement(StudyRoom))))
    try {
      await render()
      assert.equal(host.querySelector('[aria-label="Session minutes"]').value,'25')
      await click('Start focus session')
      now=3500
      await act(async()=>root.unmount()); root=createRoot(host); await render()
      assert.match(host.textContent,/Focus 24:58/)
      assert.match(host.textContent,/Block 1 of 1/)
      now=4500; await click('Pause')
      assert.match(host.textContent,/24:57/)
      await act(async()=>root.unmount()); root=createRoot(host); await render()
      assert.match(host.textContent,/24:57/)
      assert.match(host.textContent,/Paused/)
      assert.match(host.textContent,/Paused 24:57/)
      now=10000; await click('Resume')
      now=14000; await click('End session')
      assert.equal(JSON.parse(storage.getItem('study-companion-stopwatch-v1')).sessions[0].elapsedMs,7500)
      assert.equal(JSON.parse(storage.getItem('study-companion-stopwatch-v1')).sessions.length,1)
      assert.equal(host.querySelector('[role=timer]'),null)
      assert.match(host.textContent,/Start focus session/)
      await act(async()=>root.unmount()); root=createRoot(host); await render()
      assert.match(host.textContent,/Recent sessions \(1\)/)
      assert.equal(host.querySelectorAll('[aria-label^="Light "]').length,9)
    } finally {
      await act(async()=>root.unmount()); Date.now=originalNow
      if(descriptor) Object.defineProperty(globalThis,'localStorage',descriptor); else delete globalThis.localStorage
    }
  })
  await test('Daily progress uses real messages and plans weak concepts first',async()=>{
      const {Planner}=await server.ssrLoadModule('/src/components/Planner.tsx')
      const host=w.document.createElement('div'),root=createRoot(host)
      try{
        const data={attempts:[],courses:[course],sections:[section],lectures:local.lectures,tutorThreads:{test:[{role:'user',timestamp:Date.now()}]},weakConcepts:[{id:'w',concept:'Group identity',sectionId:section.id,mistakeCount:3,lastSeenAt:Date.now()}]}
        await act(async()=>root.render(createElement(Planner,{data})))
        assert.match(host.textContent,/1\/3 study actions/)
        assert.match(host.textContent,/Review Group identity/)
      }finally{await act(async()=>root.unmount())}
    })
    await test('Course picker opens one readable lecture, while batches, empty files and errors stay in the course',async()=>{
      const {CourseWorkspace}=await server.ssrLoadModule('/src/components/CourseWorkspace.tsx')
      const host=w.document.createElement('div')
      const root=createRoot(host)
      const opens=[],uploads=[]
      try {
        await act(async()=>root.render(createElement(CourseWorkspace,{
          course,files:[],fileRecords:[],documents:[],lectures:[],sections:[],attempts:[],chatKeys:[],
          onOpenSection:id=>opens.push(id),onProcessUploadedFiles:async(id,files,records,docs)=>{
            uploads.push(docs)
            return docs.length?'first':undefined
          }
        })))
        assert.equal(host.querySelector('.cw-zip-mode'),null)
        const input=host.querySelector('input[type=file]')
        let opened=false
        input.click=()=>{opened=true}
        await act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent.includes('Upload lecture')).click())
        assert.ok(opened)
        const pick=async files=>{
          Object.defineProperty(input,'files',{value:files,configurable:true})
          await act(async()=>input.dispatchEvent(new w.Event('change',{bubbles:true})))
        }
        const notes=new File(['A group has an identity and inverses for all elements.'],'Group.txt')
        await pick([notes])
        assert.deepEqual(opens,['first'])
        const drop=new w.Event('drop',{bubbles:true,cancelable:true})
        Object.defineProperty(drop,'dataTransfer',{value:{files:[notes,new File(['More notes about group theory and rings.'],'Rings.txt')]}})
        await act(async()=>host.querySelector('article').dispatchEvent(drop))
        assert.equal(uploads.at(-1).length,2)
        assert.match(host.textContent,/2 lectures added/)
        await pick([new File([''],'Empty.txt')])
        assert.match(host.textContent,/needs review/)
        await pick([new File(['bad'],'Bad.xyz')])
        assert.match(host.textContent,/Unsupported file format/)
        assert.deepEqual(opens,['first'])
      } finally {await act(async()=>root.unmount())}
    })
    let current,recorded,currentMain,cleared
    function Harness(){
      const [s,setS]=useState(section),[a,setA]=useState([]),[threads,setThreads]=useState({
        [local.sections[1].id+'::chat-old']:[{id:'old',role:'user',content:'Earlier question',timestamp:1}]
      })
      current=s;recorded=a;if(s.id===section.id)currentMain=s
      return createElement(SectionWorkspace,{course,key:s.lectureId,section:s,onClear:mode=>{cleared=mode},library:{docs:[doc],records:[],files:[],save:()=>{}},lectures:[...local.lectures,...other.lectures],relatedSections:[s,...local.sections.filter(x=>x.id!==s.id),...other.sections.filter(x=>x.id!==s.id)],onNavigateSection:id=>setS(id===section.id?currentMain:other.sections[0]),aiConfig:config,attempts:a,weakConcepts:[],threads,tutorThread:threads[s.id]??[],onBackToCourse:()=>{},onUpdateSection:setS,onRecordAttempt:attempt=>setA(prev=>[...prev.filter(x=>x.id!==attempt.id),attempt]),onUpdateTutorThread:(id,msg)=>setThreads(prev=>({...prev,[id]:[...(prev[id]??[]),...msg.filter(m=>!prev[id]?.some(old=>old.id===m.id))]})),onLogActivity:()=>{}})
    }
    const container=w.document.createElement('div');w.document.body.append(container)
    const root=createRoot(container)
    const button=(text)=>[...container.querySelectorAll('button')].find(b=>b.textContent.trim()===text)
    const click=async b=>{assert.ok(b);await act(async()=>b.dispatchEvent(new w.MouseEvent('click',{bubbles:true})))}
    try {
      responses=()=>payload()
      await act(async()=>root.render(createElement(Harness)))
      await click(button('Generate summary & practice'))
      assert.equal(current.questions.length,2)
      const firstId=current.questions[0].id
      await click(button('Practice (2)'))
      assert.equal(container.querySelector('.sw-q-meta'),null)
      const area=container.querySelector('textarea')
      await act(async()=>{Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype,'value').set.call(area,'All elements are identities.');area.dispatchEvent(new w.Event('input',{bubbles:true}))})
      responses=()=>({verdict:'incorrect',whatWasRight:'Identity definition identified.',breakPoint:'Uniqueness missing.',feedback:'Check how identity acts on arbitrary elements.',hintGiven:'Try comparing two identities.',weakConcepts:['identity axiom']})
      await click(button('Check my reasoning'))
      assert.equal(recorded[0].outcome,'incorrect')
      assert.match(container.textContent,/Uniqueness missing/)
      assert.ok(container.querySelector('.sw-q-meta'))
      responses=()=>payload()
      await click(button('Regenerate study materials'))
      assert.ok(current.questions.some(q=>q.id===firstId));assert.equal(recorded[0].questionId,firstId)
      await test('Old page chats appear once and stay separate across lecture switches',async()=>{
        await click(button('Learn'))
        responses=()=>({answer:'An identity leaves elements unchanged.',supplemental:'',evidence})
        await click(button('Explain simply'))
        assert.match(container.querySelector('.sw-thread').textContent,/leaves elements unchanged/)
        assert.equal(button('＋ New conversation'),undefined)
        assert.equal(container.querySelectorAll('.focus-rail [aria-current]').length,1)
        assert.equal(container.querySelectorAll('.sw-msg.is-user').length,2)
        await click(button('Other lecture'))
        assert.equal(container.querySelectorAll('.sw-msg').length,0)
        await click(button('Lecture'))
        await click(button('Another example'))
        assert.equal(container.querySelectorAll('.sw-msg.is-user').length,3)
        assert.match(container.querySelector('.sw-thread').textContent,/Earlier question/)
      })
      await test('PDF citation opens its page and keeps saved text when original is absent',async()=>{
        await click(container.querySelector('.sw-thread .sw-evidence button'))
        assert.equal(container.querySelector('.reader select').value,'1')
        assert.match(container.querySelector('.reader').textContent,/Original unavailable/)
        await click(button('→'))
        assert.equal(container.querySelector('.reader select').value,'2')
        await click(button('Close PDF'))
        await click(button('Open PDF'))
        assert.equal(container.querySelector('.reader select').value,'2')
        await click(button('Close PDF'))
      })
      await test('Visible clear chat lets the student cancel or confirm',async()=>{
        await click(button('Clear chat'))
        await click(button('Cancel'))
        assert.equal(cleared,undefined)
        await click(button('Clear chat'))
        await click(button('Confirm deletion'))
        assert.equal(cleared,'chat')
        cleared=undefined
      })
      await test('Clearing requires confirmation and sends only the selected mode',async()=>{
        const select=container.querySelector('.clear-lecture select')
        await act(async()=>{select.value='ai';select.dispatchEvent(new w.Event('change',{bubbles:true}))})
        w.confirm=()=>false
        await click(button('Clear AI content'))
        assert.equal(cleared,undefined)
        w.confirm=()=>true
        await click(button('Clear AI content'))
        assert.equal(cleared,'ai')
      })
      await test('Inline practice has one exercise and passes its prompt to the tutor',async()=>{
        await click(button('Quiz me'))
        assert.equal(container.querySelectorAll('.sw-q-prompt').length,1)
        await click(button('Next question'))
        assert.equal(container.querySelector('.sw-q-prompt').textContent,current.questions[1].prompt)
        await click(button('Why this step?'))
        assert.ok(JSON.parse(requests.at(-1).messages.at(-1).content).currentFocus.includes(current.questions[1].prompt))
        await click(button('Back to lesson'))
      })
      await test('Revision bookmark, feedback review, sidebar collapse and enter-to-send',async()=>{
        await click(button('☆ Save for revision'));assert.equal(current.savedForRevision,true)
        await click(button('Revise'));assert.match(container.textContent,/Uniqueness missing/)
        await click(button('Hide sidebar'));assert.equal(container.querySelector('.focus-rail'),null)
        const field=container.querySelector('.focus-dock textarea')
        await act(async()=>{Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype,'value').set.call(field,'Show a counterexample');field.dispatchEvent(new w.Event('input',{bubbles:true}))})
        const before=requests.length
        await act(async()=>field.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',shiftKey:true,bubbles:true})))
        assert.equal(requests.length,before)
        await act(async()=>field.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true})))
        assert.equal(requests.length,before+1)
        assert.equal(field.value,'')
      })
    } finally {await act(async()=>root.unmount());container.remove()}
  })
  console.log(`${passed} passed, 0 failed — ALL LEARNING ENGINE CHECKS PASSED`)
} finally {
  globalThis.fetch=originalFetch
  dom.window.close()
  await server.close()
}
