import { useSyncExternalStore } from 'react'
import type { AIRequestMessage } from './aiClient'
import { report } from './connection'
import type { AIConfig } from '../types'

export const puterConfig: AIConfig = {
  provider: 'puter',
  model: 'openai/gpt-5-mini',
  endpoint: '',
  sendOnlyCurrentSection: true,
}

import type {Puter as SDK, ChatMessage} from '@heyputer/puter.js'

export type PuterAuthStatus =
  | 'idle'
  | 'loading'
  | 'signed-out'
  | 'signed-in'
  | 'rate-limited'
  | 'error'

export type PuterSnapshot = {
  status: PuterAuthStatus
  detail: string
  username?: string
}

let loading: Promise<SDK> | undefined
let limited = false
let snapshot: PuterSnapshot = {
  status: 'idle',
  detail: '',
}

const listeners = new Set<() => void>()

function emit(next: PuterSnapshot) {
  snapshot = next
  listeners.forEach((fn) => fn())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function usePuterStatus(): PuterSnapshot {
  return useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => snapshot,
  )
}

export function getPuterSnapshot(): PuterSnapshot {
  return snapshot
}

export function loadPuter(): Promise<SDK> {
  if (typeof window === 'undefined') {
    return Promise.reject(Error('Puter requires a browser environment.'))
  }
  if (window.puter) return Promise.resolve(window.puter)
  if (!loading) {
    emit({ status: 'loading', detail: 'Connecting to Puter…' })
    loading = import('@heyputer/puter.js')
      .then(module => module.default)
      .catch(() => {
        loading = undefined
        const detail = 'AI client failed to load. Extract the complete ZIP and restart StudyCompanion.'
        emit({status:'error',detail})
        throw new OnlineError(detail)
      })
  }
  return loading
}

let revision=0
let signing: Promise<void>|undefined
function errorInfo(e:unknown,depth=0):string {
  if(depth>3||!e)return ''
  if(typeof e!=='object')return String(e)
  const record=e as Record<string,unknown>
  return ['code','message','msg','error','status','statusCode','result','cause'].map(k=>errorInfo(record[k],depth+1)).join(' ')
}
function expire(sdk:SDK){
  disconnectSession(sdk)
  emit({status:'signed-out',detail:'Your session expired. Sign in to AI again.'})
}
function disconnectSession(sdk?:SDK){
  revision++
  try{void Promise.resolve(sdk?.auth.signOut()).catch(()=>{})}catch{/* already signed out */}
}

async function restore(sdk:SDK,current:number) {
  if(current!==revision)return false
  if(!sdk.auth.isSignedIn()){
    emit({status:'signed-out',detail:'Sign in to use AI.'})
    return false
  }
  let username:string|undefined
  let timer:ReturnType<typeof setTimeout>|undefined
  try{
    const user=await Promise.race([sdk.auth.getUser?.(),new Promise<undefined>(resolve=>{
      timer=setTimeout(()=>resolve(undefined),4000)
    })])
    username=user?.username
  }catch(e){
    if(current!==revision)return false
    if(/401|invalid.token|unauthorized|token.expired/i.test(errorInfo(e))){
      expire(sdk)
      return false
    }
  }finally{clearTimeout(timer)}
  if(current!==revision)return false
  if(!sdk.auth.isSignedIn()){
    emit({status:'signed-out',detail:'Sign in to use AI.'})
    return false
  }
  emit({status:limited?'rate-limited':'signed-in',username,detail:limited?limitMessage:'Signed in. Test the connection or send a message.'})
  return !limited
}

// Match the locked SDK's storage marker without reading the credential.
// Opening Tutor always initializes the SDK, even on a first visit.
export function mayHavePuterSession(){
  try{
    return Boolean(window.puter || 'puter.auth.token.v2' in window.localStorage ||
      'puter.auth.token' in window.localStorage || window.location.search || window.location.hash)
  }catch{return true}
}

export async function initPuterSession(): Promise<boolean> {
  if(typeof window==='undefined')return false
  const current=revision
  try{return await restore(await loadPuter(),current)}catch{return false}
}

async function signIn(){
  if(limited)throw new OnlineError(limitMessage)
  const current=++revision
  const sdk=window.puter??await loadPuter()
  if(current!==revision)throw new OnlineError('Sign-in cancelled.')
  emit({status:'loading',detail:'Waiting for Puter…'})
  try{
    if(!sdk.auth.isSignedIn())await sdk.auth.signIn()
    if(!await restore(sdk,current))throw new OnlineError('Sign-in incomplete. Please try again.')
    report(puterConfig,'Signed in')
  }catch(e){
    const code=errorInfo(e)
    const detail=/popup_blocked/i.test(code)?'Allow pop-ups for localhost and click Sign in to AI again.':
      /auth_window_closed/i.test(code)?'Sign-in window closed. Finish signing in before closing it.':
      /unsupported_origin/i.test(code)?'Use Start StudyCompanion.cmd and open http://localhost:5173.':
      'Sign-in incomplete. Check access to puter.com and try again.'
    if(current===revision)emit({status:'signed-out',detail})
    throw new OnlineError(detail)
  }
}
export function authorize(){
  if(!signing)signing=signIn().finally(()=>{signing=undefined})
  return signing
}

export function disconnect() {
  disconnectSession(window.puter)
  emit({ status: 'signed-out', detail: 'Signed out.' })
  report(puterConfig, 'Untested')
}

export class OnlineError extends Error {}

export const limitMessage =
  'Puter reported a usage limit. Requests are paused for this tab. Check your allowance before reconnecting. No upgrade is required here.'

export async function puterChat(
  messages: AIRequestMessage[],
  signal: AbortSignal,
  json = false,
  onDelta?: (text:string)=>void,
) {
  if (limited) throw new OnlineError(limitMessage)

  const current=revision
  let sdk = window.puter
  if (!sdk) {
    try {
      sdk = await loadPuter()
    } catch (err) {
      throw new OnlineError(
        err instanceof Error
          ? err.message
          : 'Could not load Puter. Check your internet connection.',
      )
    }
  }

  if (current!==revision||!sdk?.auth.isSignedIn()||snapshot.status==='signed-out') {
    emit({ status: 'signed-out', detail: 'Sign in to AI to continue.' })
    throw new OnlineError(
      'Please sign in to AI (or open Tutor → Connect online) to continue.',
    )
  }

  signal.throwIfAborted()
  const input:ChatMessage[] = messages.map(({ role, content, image }) => {
    const text =
      json && role === 'system'
        ? content + ' Return only valid JSON. No markdown fences.'
        : content
    return {
      role,
      content: image
        ? [
            { type: 'text', text },
            { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + image } },
          ]
        : text,
    }
  })

  let cancel: () => void = () => {}
  try {
    const stopped = new Promise<never>((_, reject) => {
      cancel = () => reject(signal.reason)
      signal.addEventListener('abort', cancel, { once: true })
    })
    const options={model:puterConfig.model,signal,normalize:true}
    const reply=await Promise.race([
      onDelta ? sdk.ai.chat(input,{...options,stream:true,reasoning_effort:'minimal'})
              : sdk.ai.chat(input,options),
      stopped,
    ])
    let text=''
    if(reply && typeof reply==='object' && Symbol.asyncIterator in reply){
      // The SDK can emit internal reasoning, tool calls and usage events too.
      const read=async()=>{
        let lastPaint=0
        for await(const part of reply){
          if(signal.aborted || current!==revision)break
          if(part.type==='error')throw part
          if((part.type==='text'||!part.type)&&typeof part.text==='string'){
            text+=part.text
            if(!lastPaint || Date.now()-lastPaint>=50){
              onDelta?.(text)
              lastPaint=Date.now()
            }
          }
        }
      }
      await Promise.race([read(),stopped])
      signal.throwIfAborted()
    }else{
      if(reply && typeof reply==='object' && 'error' in reply && reply.error)throw reply.error
      const value=typeof reply==='string'?reply:reply?.message?.content
      text=typeof value==='string'?value:Array.isArray(value)
        ?value.map(p=>typeof p==='string'?p:p&&'text' in p&&typeof p.text==='string'?p.text:'').join(''):''
    }
    if(current!==revision)throw new OnlineError('AI session changed. Please retry.')
    if (!text.trim()) {
      throw new OnlineError('Puter returned no text. Try a shorter question.')
    }
    return {
      text: text.trim(),
      providerLabel: 'Puter · GPT-5 mini',
      usedFallback: false,
    }
  } catch (e) {
    if (signal.aborted || e instanceof OnlineError) throw e
    if(current!==revision)throw new OnlineError('AI session changed. Please retry.')
    const detail=errorInfo(e)
    if (
      /quota|insufficient|allowance|credit|balance|payment|spending|usage.limit|402/i.test(
        detail,
      )
    ) {
      limited = true
      emit({ status: 'rate-limited', detail: limitMessage })
      throw new OnlineError(limitMessage)
    }
    if (/429|rate.limit/i.test(detail)) {
      throw new OnlineError('Puter is busy. Wait a minute before sending again.')
    }
    if (/unauthorized|auth.required|invalid.token|token.expired|sign.in|401/i.test(detail)) {
      expire(sdk)
      throw new OnlineError('Your AI session expired. Click Sign in to AI to continue.')
    }
    if(/403|forbidden|permission/i.test(detail))throw new OnlineError('Puter denied this request. Check access for this account.')
    if(/404|model.not.found|invalid.model/i.test(detail))throw new OnlineError('GPT-5 mini is unavailable for this account. Check model access in Puter.')
    if(/context.length|too.long|413/i.test(detail))throw new OnlineError('This request is too long. Select a smaller excerpt.')
    if(/network|fetch|offline/i.test(detail))throw new OnlineError('Could not reach api.puter.com. Check the network connection.')
    throw new OnlineError(
      'Puter could not answer right now. Check your internet connection and try again.',
    )
  } finally {
    signal.removeEventListener('abort', cancel)
  }
}
