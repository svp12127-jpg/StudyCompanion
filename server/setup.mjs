import {copyFileSync,constants,readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {resolve} from 'node:path'
import {parseEnv} from 'node:util'
const target=resolve('server/.env')
try{copyFileSync('server/.env.example',target,constants.COPYFILE_EXCL)}
catch(error){if(error.code!=='EEXIST')throw error}
if(process.argv.includes('--if-missing')){
 const values=parseEnv(readFileSync(target,'utf8'))
 if([process.env.OPENAI_API_KEY,process.env.GEMINI_API_KEY,values.OPENAI_API_KEY,values.GEMINI_API_KEY].some(value=>value?.trim()))process.exit(0)
}
console.log('Enter one authorised provider API key after the matching = sign. Save and close the file. Never share this file. API usage may cost money.')
if(process.platform==='win32')spawnSync('notepad.exe',[target],{stdio:'inherit'})
else console.log('Edit '+target)
