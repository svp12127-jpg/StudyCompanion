import {OnlineError, usePuterStatus} from './puter'
import type {AIConfig} from '../types'
import {useSyncExternalStore} from 'react'

export const proxyConfig:AIConfig={provider:'proxy',model:'auto',endpoint:'http://127.0.0.1:8787/api/ai',sendOnlyCurrentSection:true}
export function direct(config:AIConfig){
 return config.provider==='openai-compatible'||config.provider==='gemini'
}
const subscribers=new Set<()=>void>()
let record={key:'',state:'Untested',detail:''}
const identity=(config:AIConfig)=>JSON.stringify([config.provider,config.endpoint,config.model])
function subscribe(listener:()=>void){
 subscribers.add(listener)
 return ()=>{subscribers.delete(listener)}
}
export function report(config:AIConfig|undefined,state:string,detail=''){
 record={key:config?identity(config):'',state,detail}
 subscribers.forEach(listener=>listener())
}
export function useConnection(config:AIConfig,keyPresent:boolean){
 const last=useSyncExternalStore(subscribe,()=>record,()=>record)
 const puter=usePuterStatus()
 if(config.provider==='local-fallback')return {state:'Offline',detail:'Select Sign in to AI to connect online.'}
 if(config.provider==='puter'){
  if(puter.status==='signed-in')return last.key===identity(config)&&last.state!=='Untested'?last:{state:'Signed in',detail:puter.detail}
  if(puter.status==='loading')return {state:'Connecting…',detail:puter.detail}
  if(puter.status==='rate-limited'||puter.status==='error')return {state:'Disconnected',detail:puter.detail}
  return {state:'Sign in needed',detail:puter.detail||'Sign in to AI to start chatting.'}
 }
 if(direct(config)&&!keyPresent)return {state:'Key missing',detail:'Direct mode needs a session key after each refresh. Or switch to Puter in AI settings.'}
 return last.key===identity(config)?last:{state:'Untested',detail:''}
}
export function describeError(error:unknown,config:AIConfig){
 if(error instanceof OnlineError)return error.message
 const message=error instanceof Error?error.message:''
 if(/no api key configured|missing_proxy_key/i.test(message))return 'No server key found. Open Tutor → Sign in to AI to use Puter without a server key.'
 if(/required in memory/i.test(message))return 'Your session key is missing. Enter it in AI settings or switch to the local proxy for server/.env.'
 if(/401|403|key_invalid|api_key_invalid/i.test(message))return 'Access denied. Check the key and model permissions. For the proxy, use the localhost address printed at startup.'
 if(/429|quota/i.test(message))return 'The provider has reached a rate or usage limit. Check the quota before retrying.'
 if(/404|model_not_found/i.test(message))return 'Model or endpoint unavailable. Check the model name and endpoint in AI settings.'
 if(/400|422/i.test(message))return 'The provider rejected the request. Check that the model supports this request format and context length.'
 if(/timeout|timed out/i.test(message))return 'The provider took too long to respond. Try a shorter request.'
 if(/50[0-9]|502|503/.test(message))return 'The AI service is temporarily unavailable. Try testing the connection again.'
 if(error instanceof TypeError)return config.provider==='proxy'?'Cannot reach the AI proxy. Start StudyCompanion.cmd and keep the terminal open.':config.provider==='ollama'?'Cannot reach Ollama. Check that the local server is running.':'Cannot reach the provider. Check the endpoint and network.'
 return 'The provider did not return a usable answer. Test the connection in Tutor.'
}
