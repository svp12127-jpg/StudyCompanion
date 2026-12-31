import { Creative, Music, RandomFun, Rest, Watch } from './BreakActivities'
import { StudyRoom } from './StudyRoom'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  breakRoomCategories,

  type BreakRoomCategoryId,
} from '../data/breakRoomCategories'
import type { BreakTimerOption } from '../types'
import { MiniGamesHub } from './BreakRoomGames'
import './BreakRoom.css'

type BreakRoomProps = {
  embedded?:boolean
  timerPreference: BreakTimerOption
  onBackToDashboard: () => void
}

type RoomSection = 'home' | BreakRoomCategoryId

const icons: Record<BreakRoomCategoryId, ReactNode> = {
  games: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <circle cx="9" cy="9" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="9" r="1" fill="currentColor" stroke="none" />
      <circle cx="9" cy="15" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="15" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  watch: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <path d="M10.5 9.5v5l4-2.5z" />
    </>
  ),
  music: (
    <>
      <path d="M9 17V6l10-2v11" />
      <circle cx="6.5" cy="17.5" r="2.5" />
      <circle cx="16.5" cy="15.5" r="2.5" />
    </>
  ),
  creative: (
    <>
      <path d="M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19z" />
      <path d="M14 7l3 3" />
    </>
  ),
  random: <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />,
  rest: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />,
}

function Glyph({ id }: { id: BreakRoomCategoryId }) {
  return (
    <svg
      className="br-glyph"
      viewBox="0 0 24 24"
      width="26"
      height="26"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {icons[id]}
    </svg>
  )
}

export function BreakRoom({ embedded,timerPreference, onBackToDashboard }: BreakRoomProps) {
  const [section, setSection] = useState<RoomSection>('home')
  const [favorites,favorite]=useState<string[]>(()=>{
    try{const value=JSON.parse(localStorage.getItem('sc-favourites')||'[]');return Array.isArray(value)?value:[]}catch{return []}
  })
  const [saveError,notice]=useState('')
  function pin(id:string){
    const next=favorites.includes(id)?favorites.filter(x=>x!==id):[...favorites,id]
    favorite(next)
    try{localStorage.setItem('sc-favourites',JSON.stringify(next));notice('')}catch{notice('Favourites available for this visit only.')}
  }
  const headingRef = useRef<HTMLHeadingElement>(null)
  const isFirstRender = useRef(true)

  // Move keyboard and screen-reader focus to the page heading when the user
  // switches section. The first render is handled by the app shell.
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false
      return
    }
    headingRef.current?.focus()
  }, [section])

  const category = breakRoomCategories.find((c) => c.id === section)

  return (
    <section className="br-room" aria-label="Break Room">
      <header className="br-header">
        <div className="br-header-text">
          <h1 className="page-title br-title" tabIndex={-1} ref={headingRef}>
            {category ? category.title : 'Break Room'}
          </h1>
          <p className="page-subtitle">
            {category
              ? category.intro
              : 'Choose a quiet study session or take a break.'}
          </p>
        </div>
        <div className="br-header-actions">
          <button type="button" className="button" onClick={onBackToDashboard}>
            {embedded?'Back to study':'Back to dashboard'}
          </button>
        </div>
      </header>

      {saveError&&<p role="status">{saveError}</p>}
      {category&&<button className="button" aria-pressed={favorites.includes(category.id)} onClick={()=>pin(category.id)}>{favorites.includes(category.id)?'★ Remove favourite':'☆ Add favourite'}</button>}
      {!category&&favorites.length>0&&<div className="br-buttons">Favourites {breakRoomCategories.filter(c=>favorites.includes(c.id)).map(c=><button key={c.id} className="button" onClick={()=>setSection(c.id)}>★ {c.title}</button>)}</div>}
      <nav className="br-nav"  aria-label="Break Room sections">
        <ul>
          <li>
            <button
              type="button"
              className="br-nav-pill"
              aria-current={section === 'home' ? 'page' : undefined}
              onClick={() => setSection('home')}
            >
              Home
            </button>
          </li>
          {breakRoomCategories.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className="br-nav-pill"
                aria-current={section === c.id ? 'page' : undefined}
                onClick={() => setSection(c.id)}
              >
                {c.title}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {timerPreference === 'none' && (
        <p className="br-quiet">
          Timers are optional. Nothing here will close or ask you to go back to
          studying.
        </p>
      )}

      {category ? (
        category.id==='games'?<MiniGamesHub />:
        category.id==='watch'?<Watch/>:
        category.id==='music'?<Music/>:
        category.id==='random'?<RandomFun/>:
        category.id==='rest'?<Rest/>:null
      ) : (
        <ul className="br-doors">
          {breakRoomCategories.map((c) => (
            <li key={c.id}>
              <button type="button" className="br-door" onClick={() => setSection(c.id)}>
                <Glyph id={c.id} />
                <span className="br-door-title">{c.title}</span>
                <span className="br-door-blurb">{c.blurb}</span>

              </button>
            </li>
          ))}
        </ul>
      )}
      <div hidden={section!=='creative'}><Creative/></div>
      {section==='home' && <StudyRoom/>}
    </section>
  )
}
