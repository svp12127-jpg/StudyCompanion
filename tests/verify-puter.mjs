import assert from 'node:assert/strict'
import {createServer} from 'vite'
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'})
try{
 const {authorize,disconnect,initPuterSession,getPuterSnapshot,puterConfig}=await server.ssrLoadModule('/src/ai/puter.ts')
 const {defaultPreferences}=await server.ssrLoadModule('/src/data/studyData.ts')
 const {callAIProvider}=await server.ssrLoadModule('/src/ai/aiClient.ts')
 assert.equal(defaultPreferences.ai.provider,'puter','Default provider must be puter, not unconfigured proxy')
 const calls=[]
 let signed=false
 let reply=async()=>({message:{content:'OK'}})
 globalThis.window={puter:{
  auth:{isSignedIn:()=>signed,signIn:async()=>{signed=true},signOut:()=>{signed=false},getUser:async()=>({username:'student-demo'})},
  ai:{chat:(messages,options)=>{calls.push({messages,options});return reply()}}
 }}
 // Simulate already-signed-in browser session after page refresh
 signed=true
 assert.equal(await initPuterSession(),true)
 assert.equal(getPuterSnapshot().status,'signed-in')
 assert.equal(getPuterSnapshot().username,'student-demo')
 signed=false
 disconnect()
 assert.equal(getPuterSnapshot().status,'signed-out')
 const ask=signal=>callAIProvider(puterConfig,[{role:'user',content:'Hello'}],{signal})
 await assert.rejects(ask(),/Connect online/)
 assert.equal(calls.length,0)
 await authorize()
 assert.equal((await ask()).text,'OK')
 assert.equal(calls[0].options.model,'openai/gpt-5-mini')
 reply=async()=>({message:{content:[{type:'text',text:'Answer'}]}})
 assert.equal((await ask()).text,'Answer')
 disconnect()
 await assert.rejects(ask(),/Connect online/)
 await authorize()
 const login=window.puter.auth.signIn
 reply=async()=>{throw {status:401}}
 await assert.rejects(ask(),/expired/)
 assert.equal(signed,false)
 assert.equal(getPuterSnapshot().status,'signed-out')
 window.puter.auth.signIn=async()=>{throw {error:'popup_blocked'}}
 await assert.rejects(authorize(),/Allow pop-ups/)
 window.puter.auth.signIn=login
 await authorize()
 window.puter.auth.getUser=async()=>{throw {status:401}}
 assert.equal(await initPuterSession(),false)
 assert.equal(signed,false)
 window.puter.auth.getUser=async()=>({username:'student-demo'})
 await authorize()
 const {askSectionTutor}=await server.ssrLoadModule('/src/ai/tutorEngine.ts')
 const partial=[]
 const params={config:puterConfig,course:{name:'DBMS',subjectDomain:'dbms'},section:{id:'intro',title:'Keys',sourceReferences:[],content:'A key uniquely identifies a row in a table.'},thread:[],weakConcepts:[],recentAttempts:[],userQuestion:'Explain primary keys',onDelta:piece=>partial.push(piece)}
 reply=async function*(){
   yield {type:'reasoning',text:'private'}
   yield {type:'text',text:'Each row'}
   yield {type:'text',text:' has a key.<<<SOU'}
   const src=JSON.parse(calls.at(-1).messages.at(-1).content).sources[0]
   yield {type:'text',text:'RCES>>>'+JSON.stringify({evidence:[{sourceId:src.sourceId,excerpt:'uniquely identifies a row'}]})}
 }
 const result=await askSectionTutor(params)
 assert.equal(result.reply,'Each row has a key.')
 assert.equal(result.evidence.length,1)
 assert.equal(calls.at(-1).options.stream,true)
 assert.equal(partial[0],'Each row')
 assert.doesNotMatch(partial.join(''),/private|<<<|sourceId/)
 reply=async function*(){yield {type:'text',text:'Actual explanation.<<<SOURCES>>>{"evidence":[{"sourceId":"fake","excerpt":"not there"}]}'}}
 const invalid=await askSectionTutor(params)
 assert.match(invalid.reply,/not verified/)
 assert.match(invalid.reply,/Actual explanation/)
 assert.deepEqual(invalid.evidence,[])
 reply=async function*(){yield {type:'error',status:429,message:'Rate limit'}}
 assert.match((await askSectionTutor(params)).reply,/busy/)
 reply=async()=>({message:{content:'One complete response'}})
 assert.match((await askSectionTutor(params)).reply,/One complete response/)
 console.log('Streaming, partial rendering, hidden metadata, citations, stream errors and complete responses passed')
 const {tutorTask,cleanOpener}=await server.ssrLoadModule('/src/ai/tutorStyle.ts')
 assert.match(tutorTask('Another example'),/exactly one new example/)
 assert.match(tutorTask('Try writing and tracing a different SQL query on the Students table'),/Trace just/)
 assert.match(tutorTask('Quiz me'),/one focused question/)
 assert.equal(cleanOpener('hello\n\nA key'), 'A key')
 assert.equal(cleanOpener('Hello world in SQL'), 'Hello world in SQL')
 reply=async()=>({message:{content:'hello\n\n1. Which attribute identifies a row?'}})
 const practice=await askSectionTutor({...params,userQuestion:'Give me questions',thread:[{role:'user',content:'hello'},{role:'tutor',content:'hello\n\nA primary key identifies one row.'}]})
 assert.match(practice.reply,/1\. Which/)
 assert.doesNotMatch(practice.reply,/hello/)
 assert.match(calls.at(-1).messages[0].content,/only numbered practice questions/)
 assert.doesNotMatch(calls.at(-1).messages[0].content,/trace SQL queries row-by-row/)
 assert.equal(calls.at(-1).messages[1].content,'A primary key identifies one row.')
 console.log('DBMS follow-up, trace, question requests and greeting cleanup passed')
 reply=()=>new Promise(()=>{})
 const abort=new AbortController()
 const pending=ask(abort.signal)
 abort.abort()
 await assert.rejects(pending,{name:'AbortError'})
 reply=async()=>{throw Object.assign(new Error('usage limit'),{code:'insufficient_funds'})}
 await assert.rejects(ask(),/usage limit/)
 const before=calls.length
 await assert.rejects(ask(),/usage limit/)
 assert.equal(calls.length,before)
 console.log('Puter mock checks passed: sign-in, response formats, disconnect, cancellation, quota lockout')
}finally{
 delete globalThis.window
 await server.close()
}
