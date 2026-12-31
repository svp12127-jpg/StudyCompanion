export type ActiveTimer = { elapsedMs: number; runningSince: number | null; startedAt: number | null; label: string }
export type StudySession = { id: string; startedAt: number; endedAt: number; elapsedMs: number; label: string }
export type TimerState = { version: 1; minutes?: number; breaks?: boolean; completed?: boolean; active: ActiveTimer; sessions: StudySession[] }
export type TimerAction = { type: 'finish' | 'skip' | 'start' | 'pause' | 'reset' | 'end'; now: number } | { type: 'plan'; minutes: number; breaks: boolean } | { type: 'label'; label: string }
export const TIMER_KEY = 'study-companion-stopwatch-v1'
export const emptyTimer = (): TimerState => ({ version: 1, minutes: 25, breaks: true, active: { elapsedMs: 0, runningSince: null, startedAt: null, label: '' }, sessions: [] })
const nonnegative = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0
const timestamp = (n: unknown): n is number | null => n === null || nonnegative(n)
export function parseTimer(raw: string | null): TimerState {
  if (raw === null) return emptyTimer()
  const value = JSON.parse(raw) as TimerState
  const a = value?.active
  if (value?.version !== 1 || !a || !nonnegative(a.elapsedMs) || !timestamp(a.runningSince) || !timestamp(a.startedAt) || typeof a.label !== 'string' || !Array.isArray(value.sessions)) throw new Error('Invalid timer data')
  if (!value.sessions.every(s => s && typeof s.id === 'string' && nonnegative(s.startedAt) && nonnegative(s.endedAt) && nonnegative(s.elapsedMs) && typeof s.label === 'string')) throw new Error('Invalid session data')
  if (value.minutes !== undefined && !validMinutes(value.minutes)) throw Error('Invalid duration')
  if (value.breaks !== undefined && typeof value.breaks !== 'boolean') throw Error('Invalid break setting')
  return value
}
export const elapsedAt = (a: ActiveTimer, now: number) => a.elapsedMs + (a.runningSince === null ? 0 : Math.max(0, now - a.runningSince))
export const minute = 60000
const validMinutes = (m: number) => Number.isInteger(m) && m >= 1 && m <= 480
export function planFor(minutes: number, breaks: boolean) {
  const count = breaks ? Math.ceil(minutes / 30) - 1 : 0
  const focus = minutes - count * 5
  const blocks = []
  let start = 0
  for(let i=0;i<=count;i++){
    const length = Math.floor(focus/(count+1)) + Number(i < focus%(count+1))
    blocks.push({rest:false,start,end:start+length*minute})
    start+=length*minute
    if(i<count){
      blocks.push({rest:true,start,end:start+5*minute})
      start+=5*minute
    }
  }
  return blocks
}

export function progress(state:TimerState, now:number) {
  const minutes=state.minutes??25
  const blocks=planFor(minutes,state.breaks??true)
  const elapsed=elapsedAt(state.active,now)
  const index=blocks.findIndex(b=>elapsed<b.end)
  const block=blocks[index]??blocks[blocks.length-1]
  const focused=blocks.reduce((sum,b)=>sum+(b.rest?0:Math.max(0,Math.min(elapsed,b.end)-b.start)),0)
  return {blocks,index,block,focused,remaining:Math.max(0,block.end-elapsed),totalRemaining:Math.max(0,minutes*minute-elapsed)}
}

export function transitionTimer(state: TimerState, action: TimerAction): TimerState {
  const a=state.active
  if(action.type==='plan'){
    if(a.startedAt!==null || !validMinutes(action.minutes))return state
    return {...state,minutes:action.minutes,breaks:action.breaks,completed:false}
  }
  if(action.type==='label')return {...state,active:{...a,label:action.label}}
  const now=action.now
  const clear={...state,minutes:state.minutes??25,breaks:state.breaks??true,active:emptyTimer().active,completed:false}
  if(action.type==='reset')return {...clear,active:{...clear.active,label:a.label}}
  // An unfinished stopwatch from a previous build has no deadline.
  const legacy=state.minutes===undefined && a.startedAt!==null
  const {block,remaining,focused,totalRemaining}=progress(state,now)
  const done=!legacy && a.startedAt!==null && totalRemaining===0
  if(action.type==='finish'&&!done)return state
  if(!done){
    if(action.type==='start')return a.runningSince!==null||legacy?state:{
      ...clear,active:{...a,startedAt:a.startedAt??now,runningSince:now}}
    if(action.type==='pause')return a.runningSince===null?state:{...state,active:{...a,elapsedMs:elapsedAt(a,now),runningSince:null}}
    if(action.type==='skip')return !block.rest||legacy?state:{...state,active:{...a,elapsedMs:elapsedAt(a,now)+remaining,runningSince:a.runningSince===null?null:now}}
  }
  if(a.startedAt===null)return state
  const elapsedMs=legacy?elapsedAt(a,now):focused
  if(elapsedMs===0)return clear
  const endedAt=done&&a.runningSince!==null?a.runningSince+(state.minutes??25)*minute-a.elapsedMs:now
  const session={id:a.startedAt+'-'+endedAt,startedAt:a.startedAt,endedAt,elapsedMs,label:a.label.trim()}
  return {...clear,completed:done,sessions:[...state.sessions,session]}
}
export function countdown(ms:number){
  const formatted=formatElapsed(Math.ceil(ms/1000)*1000)
  return formatted.startsWith('00:')?formatted.slice(3):formatted
}
export function formatElapsed(ms: number): string {
  const seconds = Math.floor(Math.max(0, ms) / 1000)
  const hours = Math.floor(seconds / 3600)
  return `${String(hours).padStart(2, '0')}:${String(Math.floor(seconds / 60) % 60).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}