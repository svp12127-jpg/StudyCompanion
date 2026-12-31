import {useEffect,useState} from 'react'
export const soundNames = ['Soft keys', 'Rain', 'Ocean'] as const
export type SoundName = typeof soundNames[number]
type SoundPrefs = Record<SoundName, {volume: number, muted: boolean}>
const soundKey = 'study-break-sounds-v1'
function defaultSoundPrefs(): SoundPrefs {
  return {'Soft keys': {volume: 20, muted: false}, Rain: {volume: 20, muted: false}, Ocean: {volume: 20, muted: false}}
}
function readSoundPrefs(): SoundPrefs {
  const defaults = defaultSoundPrefs()
  try {
    const raw = JSON.parse(localStorage.getItem(soundKey) || '{}') as Partial<SoundPrefs>
    for (const name of soundNames) {
      const value = raw?.[name]
      if (value && Number.isFinite(value.volume) && value.volume >= 0 && value.volume <= 100 && typeof value.muted === 'boolean') defaults[name] = {volume: value.volume, muted: value.muted}
    }
  } catch { /* Keep safe defaults if storage is unavailable. */ }
  return defaults
}
export function soundLevel(pref: {volume: number, muted: boolean}) { return pref.muted ? 0 : 0.2 * (pref.volume / 100) ** 2 }

export function useSoundPrefs(){
 const [prefs,setPrefs]=useState(readSoundPrefs)
 const [saveError,setError]=useState('')
 useEffect(()=>{
   const sync=()=>setPrefs(readSoundPrefs())
   const storage=(event:StorageEvent)=>{if(event.key===soundKey)sync()}
   window.addEventListener(soundKey,sync)
   window.addEventListener('storage',storage)
   return ()=>{window.removeEventListener(soundKey,sync);window.removeEventListener('storage',storage)}
 },[])
 function change(name:SoundName,patch:Partial<SoundPrefs[SoundName]>){
   const next={...prefs,[name]:{...prefs[name],...patch}}
   setPrefs(next)
   try {
     localStorage.setItem(soundKey,JSON.stringify(next))
     window.dispatchEvent(new Event(soundKey))
     setError('')
   } catch {setError('Could not save sound preferences on this device.')}
 }
 return {prefs,change,saveError}
}
