import {soundLevel,useSoundPrefs} from '../data/soundPrefs'

import { CalmVideos } from './CalmVideos'
import { ExamSupport } from './ExamSupport'
import { useEffect, useRef, useState } from 'react'
import { CompanionChat } from './CompanionChat'
import { parseYouTubeUrl } from '../data/externalLinks'
import type { GentleNextStep } from '../data/gentleNextStep'
import { AmbientSoundPlayer, type AmbienceKind } from '../data/ambientAudio'
import {
  breathingPatterns,
  calmingMediaLibrary,
  relaxationSessions,
  type CalmingMediaCategory,
} from '../data/supportData'
import type { AIConfig, SupportPreferences, SupportStyle } from '../types'
import { OverthinkingExercises } from './OverthinkingExercises'
import './SupportSpace.css'

type SupportSpaceProps = {
  onSettings?:()=>void
  aiConfig: AIConfig
  preferences: SupportPreferences
  onUpdatePreferences: (next: SupportPreferences) => void
  /** Hidden when not provided, so there is never a button that goes nowhere. */
  onOpenBreakRoom?: () => void
  /** Course names only. Shared with the companion only if the user opts in. */
  studyContextLabel?: string
  /** One optional place to resume, shown only inside the collapsed "When I feel ready" card. */
  gentleStep?: GentleNextStep | null
  onOpenStudyStep?: (courseId: string, sectionId: string) => void
}

type SpeechRecLike = {
  lang: string
  interimResults: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort?: () => void
}

function getSpeechRecognition(): (new () => SpeechRecLike) | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecLike
    webkitSpeechRecognition?: new () => SpeechRecLike
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

type SupportSection =
  | 'landing'
  | 'companion'
  | 'breathing'
  | 'grounding'
  | 'body'
  | 'meditation'
  | 'overthinking'
  | 'comfort'
  | 'preferences'

const grounding54321 = [
  '5 things you can see around you',
  '4 things you can physically feel (chair, fabric, floor)',
  '3 things you can hear right now',
  '2 things you can smell',
  '1 slow breath out',
]

const sensoryAnchors = [
  'Press both feet flat onto the floor and notice the solid support beneath you.',
  'Hold something cool or warm (a glass of water, a mug, or your own hands).',
  'Look slowly around the room and name three calm, neutral colours you see.',
]

export function SupportSpace({
  aiConfig,onSettings,
  preferences,
  onUpdatePreferences,
  onOpenBreakRoom,
  studyContextLabel,
  gentleStep,
  onOpenStudyStep,
}: SupportSpaceProps) {
  const [section, setSectionRaw] = useState<SupportSection>('landing')

  // Companion chat
  const [draftInitial] = useState(() => {
    try { return { value: localStorage.getItem('studycompanion-chat-draft-v1') || '', error: '' } }
    catch { return { value: '', error: 'Draft could not be read or saved in this browser.' } }
  })
  const [chatInput, setChatInput] = useState(draftInitial.value)
  const [draftError, setDraftError] = useState(draftInitial.error)
  useEffect(() => {
    if (draftInitial.error) return
    let live = true
    try { localStorage.setItem('studycompanion-chat-draft-v1', chatInput) }
    catch { queueMicrotask(() => { if (live) setDraftError('Draft could not be saved in this browser.') }) }
    return () => { live = false }
  }, [chatInput, draftInitial.error])

  const [voiceActive, setVoiceActive] = useState(false)
  const [voiceNote, setVoiceNote] = useState<string | null>(null)

  // Breathing
  const [patternId, setPatternId] = useState(breathingPatterns[0].id)
  const [breathRunning, setBreathRunning] = useState(false)
  const [breathStarted, setBreathStarted] = useState(false)
  const [breathElapsed, setBreathElapsed] = useState(0)
  const [showCountdown, setShowCountdown] = useState(true)

  // Grounding
  const [groundDone, setGroundDone] = useState<number[]>([])
  const [anchorIdx, setAnchorIdx] = useState(0)

  // Body & Meditation
  const [activeRelaxId, setActiveRelaxId] = useState(relaxationSessions[0].id)
  const [relaxStepIdx, setRelaxStepIdx] = useState(0)

  // Media
  const [mediaCategory, setMediaCategory] = useState<CalmingMediaCategory | 'All'>(
    'All',
  )
  const [unavailableIds, setUnavailableIds] = useState<string[]>([])
  const [linkUrl, setLinkUrl] = useState('')
  const [linkTitle, setLinkTitle] = useState('')
  const [linkError, setLinkError] = useState<string | null>(null)

  // Comfort mode ambience
  const [ambience, setAmbience] = useState<AmbienceKind>('off')
  const {prefs,change,saveError}=useSoundPrefs()
  const levelFor=(kind:AmbienceKind)=>kind==='rain'?soundLevel(prefs.Rain):kind==='ocean'?soundLevel(prefs.Ocean):0.008
  const activeLevel=levelFor(ambience)
  const audioRef = useRef<AmbientSoundPlayer | null>(null)
  useEffect(()=>{audioRef.current?.setLevel(activeLevel)},[activeLevel])
  const recognitionRef = useRef<SpeechRecLike | null>(null)

  useEffect(() => {
    audioRef.current = new AmbientSoundPlayer()
    return () => {
      audioRef.current?.stop()
      const rec = recognitionRef.current
      if (rec) {
        rec.onresult = null
        rec.onerror = null
        rec.onend = null
        try {
          if (rec.abort) rec.abort()
          else rec.stop()
        } catch {
          /* already stopped */
        }
      }
    }
  }, [])

  // Every section change goes through here so audio, breathing and dictation
  // always stop when the user leaves the activity.
  function changeSection(next: SupportSection) {
    if (next !== 'breathing') setBreathRunning(false)
    if (next !== 'comfort') {
      audioRef.current?.stop()
      setAmbience('off')
    }
    if (next !== 'companion') stopVoiceInput()
    setSectionRaw(next)
  }

  // Breathing timer cleanup
  const activePattern =
    breathingPatterns.find((p) => p.id === patternId) ?? breathingPatterns[0]
  const totalCycleSecs = activePattern.phases.reduce((s, p) => s + p.seconds, 0)

  useEffect(() => {
    if (!breathRunning || section !== 'breathing') return
    const timer = window.setInterval(() => {
      setBreathElapsed((prev) => (prev + 1) % totalCycleSecs)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [breathRunning, section, totalCycleSecs])

  function getCurrentBreathPhase() {
    let acc = 0
    for (const p of activePattern.phases) {
      if (breathElapsed < acc + p.seconds) {
        return {
          label: p.label,
          scale: p.scale,
          remaining: acc + p.seconds - breathElapsed,
        }
      }
      acc += p.seconds
    }
    return {
      label: activePattern.phases[0].label,
      scale: activePattern.phases[0].scale,
      remaining: activePattern.phases[0].seconds,
    }
  }

  function stopVoiceInput() {
    try {
      recognitionRef.current?.stop()
    } catch {
      /* already stopped */
    }
    setVoiceActive(false)
  }

  function startVoiceInput() {
    setVoiceNote(null)
    const SpeechRec = getSpeechRecognition()

    if (!SpeechRec) {
      setVoiceNote(
        'Voice dictation is not available in this browser. You can tap a quick reply or type a short note instead.',
      )
      return
    }

    try {
      const rec = new SpeechRec()
      rec.lang = navigator.language || 'en-US'
      rec.interimResults = false
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript ?? ''
        if (transcript) {
          setChatInput((prev) => (prev ? `${prev} ${transcript}` : transcript))
        }
      }
      rec.onerror = () => {
        setVoiceNote('Could not capture voice input. You can type or tap a quick reply instead.')
        setVoiceActive(false)
      }
      rec.onend = () => setVoiceActive(false)
      recognitionRef.current = rec
      setVoiceActive(true)
      rec.start()
    } catch {
      setVoiceNote('Could not start voice input.')
      setVoiceActive(false)
    }
  }

  function addCustomLink() {
    const parsed = parseYouTubeUrl(linkUrl)
    if (!parsed) {
      setLinkError(
        "That doesn't look like a YouTube video or playlist link. Copy the address from your browser's address bar and paste it here.",
      )
      return
    }
    const existing = preferences.customCalmingLinks ?? []
    if (existing.some((l) => l.url === parsed.url)) {
      setLinkError('You have already saved that one.')
      return
    }
    onUpdatePreferences({
      ...preferences,
      customCalmingLinks: [
        ...existing,
        {
          id: `ccl-${Date.now()}`,
          title:
            linkTitle.trim() ||
            (parsed.kind === 'playlist' ? 'Saved playlist' : 'Saved video'),
          url: parsed.url,
        },
      ],
    })
    setLinkUrl('')
    setLinkTitle('')
    setLinkError(null)
  }

  function removeCustomLink(id: string) {
    onUpdatePreferences({
      ...preferences,
      customCalmingLinks: (preferences.customCalmingLinks ?? []).filter(
        (l) => l.id !== id,
      ),
    })
  }

  function toggleAmbience(kind: AmbienceKind) {
    setAmbience(kind)
    audioRef.current?.start(kind,levelFor(kind))
  }

  function toggleFavoriteActivity(activityName: string) {
    if (!preferences.rememberPreferences) return
    const exists = preferences.favoriteActivities.includes(activityName)
    onUpdatePreferences({
      ...preferences,
      favoriteActivities: exists
        ? preferences.favoriteActivities.filter((a) => a !== activityName)
        : [...preferences.favoriteActivities, activityName],
    })
  }

  const breathPhase = getCurrentBreathPhase()
  const filteredMedia =
    mediaCategory === 'All'
      ? calmingMediaLibrary
      : calmingMediaLibrary.filter((m) => m.category === mediaCategory)

  const mediaCategories = Array.from(
    new Set(calmingMediaLibrary.map((m) => m.category)),
  )

  return (
    <section className="sup-space">
      <header className="sup-header">
        <div>
          <p className="sup-kicker">Support Space</p>
          <h1 className="page-title" tabIndex={-1}>
            Take a moment
          </h1>
        </div>
        {section !== 'landing' && (
          <button
            type="button"
            className="button"
            onClick={() => changeSection('landing')}
          >
            ← All support options
          </button>
        )}
      </header>

      {section==='landing' && <details className="daily"><summary>Exam anxiety · guided support</summary><ExamSupport/></details>}
      <nav className="sup-nav"  aria-label="Support activities">
        {(
          [
            ['landing', 'Home'],
            ['companion', 'Companion Chat'],
            ['breathing', 'Breathing'],
            ['grounding', 'Grounding'],
            ['body', 'Body Relaxation'],
            ['meditation', 'Meditation'],
            ['overthinking', 'Overthinking Support'],
            ['comfort', 'Comfort Mode'],
            ['preferences', 'Preferences & Privacy'],
          ] as [SupportSection, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`sup-nav-pill ${section === id ? 'is-active' : ''}`}
            onClick={() => changeSection(id)}
          >
            {label}
          </button>
        ))}
      </nav>

      {/* LANDING */}
      {section === 'landing' && (
        <div className="sup-landing">
          <div className="sup-welcome-card">
            <p className="sup-welcome-text">
              &ldquo;Hey. You don&apos;t have to figure everything out right now.
              We can take this one moment at a time.&rdquo;
            </p>
            <p className="sup-muted">
              No questionnaires required. Everything here is private and never
              counted toward academic progress.
            </p>
          </div>

          <div className="sup-choice-grid">
            <button
              type="button"
              className="sup-choice-card"
              onClick={() => changeSection('comfort')}
            >
              <strong>Comfort me</strong>
              <span>Quiet visuals, gentle ambience, and zero expectations.</span>
            </button>

            <button
              type="button"
              className="sup-choice-card"
              onClick={() => changeSection('overthinking')}
            >
              <strong>Quiet my mind</strong>
              <span>Interactive exercises for looping or catastrophic thoughts.</span>
            </button>

            <button
              type="button"
              className="sup-choice-card"
              onClick={() => changeSection('breathing')}
            >
              <strong>Help me calm down</strong>
              <span>Gentle breathing patterns and physical grounding.</span>
            </button>

            <button
              type="button"
              className="sup-choice-card"
              onClick={() => changeSection('companion')}
            >
              <strong>Stay with me</strong>
              <span>Tap-based or open conversation with a calm companion.</span>
            </button>

            {onOpenBreakRoom && (
              <button
                type="button"
                className="sup-choice-card"
                onClick={onOpenBreakRoom}
              >
                <strong>I need a break</strong>
                <span>Step away into The Break Room for games, music, or rest.</span>
              </button>
            )}

            <button
              type="button"
              className="sup-choice-card"
              onClick={() => {
                changeSection('companion')
                setChatInput(prev => prev || "I don't know what I'm feeling.")
              }}
            >
              <strong>I don&apos;t know what I&apos;m feeling</strong>
              <span>Start gently without having to explain anything.</span>
            </button>
          </div>

          {gentleStep && onOpenStudyStep && (
            <details className="sup-ready-card">
              <summary>When I feel ready (optional)</summary>
              <p>
                No pressure at all, and resting is a perfectly good choice. If
                you ever want one small place to restart, this is one option:{' '}
                <strong>{gentleStep.sectionTitle}</strong> in {gentleStep.courseName}.
              </p>
              <button
                type="button"
                className="button"
                onClick={() =>
                  onOpenStudyStep(gentleStep.courseId, gentleStep.sectionId)
                }
              >
                Open that section
              </button>
            </details>
          )}

          <div className="sup-skip-row">
            <button
              type="button"
              className="sup-link-btn"
              onClick={() => changeSection('grounding')}
            >
              Skip all check-ins — go straight to 5-4-3-2-1 grounding →
            </button>
          </div>
        </div>
      )}

      {section === 'companion' && <CompanionChat draft={chatInput} onDraft={setChatInput} draftError={draftError} config={aiConfig} onSettings={onSettings} studyContext={preferences.rememberPreferences && preferences.shareStudyContext ? studyContextLabel : undefined} voiceActive={voiceActive} voiceNote={voiceNote} onVoice={voiceActive ? stopVoiceInput : startVoiceInput} />}

      {/* GUIDED BREATHING */}
      {section === 'breathing' && (
        <div className="sup-panel">
          <div className="sup-panel-head">
            <h2>Guided Breathing</h2>
            <p className="sup-muted">
              Optional—stop immediately if breathing exercises feel uncomfortable.
            </p>
          </div>

          <div className="sup-pattern-row">
            {breathingPatterns.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`sup-chip ${patternId === p.id ? 'is-selected' : ''}`}
                onClick={() => {
                  setPatternId(p.id)
                  setBreathRunning(false)
                  setBreathStarted(false)
                  setBreathElapsed(0)
                }}
              >
                <strong>{p.name}</strong>
              </button>
            ))}
          </div>
          <p className="sup-muted">{activePattern.subtitle}</p>

          <div className="sup-breath-stage">
            <div
              className={`sup-breath-orb ${
                breathStarted ? `is-${breathPhase.scale}` : 'is-idle'
              }`}
              aria-live="polite"
            >
              <span className="sup-orb-label">
                {breathStarted ? breathPhase.label : 'Ready'}
              </span>
              {breathStarted && showCountdown && (
                <span className="sup-orb-count">{breathPhase.remaining}s</span>
              )}
            </div>

            <div className="sup-row">
              <button
                type="button"
                className="button button-primary"
                onClick={() => {
                  setBreathStarted(true)
                  setBreathRunning((r) => !r)
                }}
              >
                {breathRunning ? 'Pause' : breathStarted ? 'Resume' : 'Start'}
              </button>
              <button
                type="button"
                className="button"
                onClick={() => {
                  setBreathRunning(false)
                  setBreathStarted(false)
                  setBreathElapsed(0)
                }}
              >
                Reset
              </button>
              <button
                type="button"
                className="button"
                onClick={() => {
                  setBreathRunning(false)
                  changeSection('grounding')
                }}
              >
                Stop &amp; switch to grounding
              </button>
            </div>

            <label className="sup-check">
              <input
                type="checkbox"
                checked={showCountdown}
                onChange={(e) => setShowCountdown(e.target.checked)}
              />
              <span>Show seconds countdown</span>
            </label>
          </div>
        </div>
      )}

      {/* GROUNDING */}
      {section === 'grounding' && (
        <div className="sup-panel">
          <div className="sup-panel-head">
            <h2>Grounding</h2>
            <p className="sup-muted">
              Move at your own pace ({groundDone.length} of {grounding54321.length}{' '}
              checked).
            </p>
          </div>

          <div className="sup-ground-list">
            {grounding54321.map((item, idx) => {
              const checked = groundDone.includes(idx)
              return (
                <label
                  key={idx}
                  className={`sup-ground-item ${checked ? 'is-checked' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setGroundDone((prev) =>
                        checked ? prev.filter((i) => i !== idx) : [...prev, idx],
                      )
                    }
                  />
                  <span>{item}</span>
                </label>
              )
            })}
          </div>

          <div className="sup-row">
            <button
              type="button"
              className="button"
              onClick={() => setGroundDone([])}
            >
              Restart 5-4-3-2-1
            </button>
            <button
              type="button"
              className="button"
              onClick={() => toggleFavoriteActivity('5-4-3-2-1 Grounding')}
            >
              {preferences.favoriteActivities.includes('5-4-3-2-1 Grounding')
                ? 'Saved to preferred activities'
                : 'Remember as helpful'}
            </button>
          </div>

          <div className="sup-anchor-box">
            <h3>Sensory Alternative</h3>
            <p>{sensoryAnchors[anchorIdx]}</p>
            <button
              type="button"
              className="button"
              onClick={() =>
                setAnchorIdx((i) => (i + 1) % sensoryAnchors.length)
              }
            >
              Another sensory anchor
            </button>
          </div>
        </div>
      )}

      {/* BODY RELAXATION & MEDITATION */}
      {(section === 'body' || section === 'meditation') && (
        <div className="sup-panel">
          {(() => {
            const cat = section === 'body' ? 'body' : 'meditation'
            const list = relaxationSessions.filter((s) => s.category === cat)
            const current =
              list.find((s) => s.id === activeRelaxId) ?? list[0]
            return (
              <>
                <div className="sup-panel-head">
                  <h2>
                    {section === 'body'
                      ? 'Body Relaxation'
                      : 'Guided Meditation'}
                  </h2>
                  <p className="sup-muted">
                    Take each step slowly—there is no rush.
                  </p>
                </div>

                {section==='body'&&<>
                  <CalmVideos/>
                  <details>
                    <summary>Saved links and more videos</summary>
          <div className="sup-custom-links">
            <h3>Your saved links</h3>
            {!preferences.rememberPreferences && (
              <p className="sup-muted">
                Turn on &ldquo;Remember my preferences&rdquo; in Preferences &amp;
                Privacy to save links.
              </p>
            )}
            {(preferences.customCalmingLinks ?? []).map((l) => (
              <div key={l.id} className="sup-custom-link-row">
                <a href={l.url} target="_blank" rel="noopener noreferrer">
                  {l.title} ↗
                </a>
                <span className="sup-badge">Exact link</span>
                <button
                  type="button"
                  className="sup-link-btn"
                  onClick={() => removeCustomLink(l.id)}
                >
                  Remove
                </button>
              </div>
            ))}
            <div className="sup-custom-link-form">
              <input
                className="sup-input"
                placeholder="Optional name"
                aria-label="Name for the link"
                value={linkTitle}
                onChange={(e) => setLinkTitle(e.target.value)}
                disabled={!preferences.rememberPreferences}
              />
              <input
                className="sup-input"
                placeholder="Paste a YouTube video or playlist link"
                aria-label="YouTube link"
                value={linkUrl}
                onChange={(e) => {
                  setLinkUrl(e.target.value)
                  setLinkError(null)
                }}
                disabled={!preferences.rememberPreferences}
              />
              <button
                type="button"
                className="button"
                onClick={addCustomLink}
                disabled={!preferences.rememberPreferences || !linkUrl.trim()}
              >
                Save link
              </button>
            </div>
            {linkError && (
              <p className="sup-muted" role="alert">
                {linkError}
              </p>
            )}
          </div>

          <div className="sup-pattern-row">
            <button
              type="button"
              className={`sup-chip ${mediaCategory === 'All' ? 'is-selected' : ''}`}
              onClick={() => setMediaCategory('All')}
            >
              All ({calmingMediaLibrary.length})
            </button>
            {mediaCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`sup-chip ${mediaCategory === cat ? 'is-selected' : ''}`}
                onClick={() => setMediaCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="sup-media-grid">
            {filteredMedia.map((item) => {
              const isUnavailable = unavailableIds.includes(item.id)
              return (
                <div key={item.id} className="sup-media-card">
                  <div className="sup-media-meta">
                    <span>{item.category}</span>
                    <span>{item.duration}</span>
                  </div>
                  <span className="sup-badge">
                    {item.linkKind === 'search' ? 'YouTube search' : 'Exact video'}
                  </span>
                  <h3>{item.title}</h3>
                  <p className="sup-muted">{item.description}</p>
                  {isUnavailable ? (
                    <p className="sup-muted">
                      Marked unavailable. Try another session or use offline
                      Comfort Mode.
                    </p>
                  ) : (
                    <div className="sup-row">
                      <a
                        href={item.youtubeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="button button-primary"
                      >
                        {item.linkKind === 'search'
                          ? 'Search on YouTube ↗'
                          : 'Open on YouTube ↗'}
                      </a>
                      <button
                        type="button"
                        className="sup-link-btn"
                        onClick={() =>
                          setUnavailableIds((p) => [...p, item.id])
                        }
                      >
                        Report unavailable
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
                  </details>
                  <h3>Step-by-step exercises</h3>
                </>}
                <div className="sup-pattern-row">
                  {list.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`sup-chip ${current.id === s.id ? 'is-selected' : ''}`}
                      onClick={() => {
                        setActiveRelaxId(s.id)
                        setRelaxStepIdx(0)
                      }}
                    >
                      {s.title} ({s.durationLabel})
                    </button>
                  ))}
                </div>

                <div className="sup-relax-card">
                  <h3>{current.title}</h3>
                  <p className="sup-muted">{current.description}</p>
                  <div className="sup-relax-step">
                    <span className="sup-kicker">
                      Step {relaxStepIdx + 1} of {current.steps.length}
                    </span>
                    <p>{current.steps[relaxStepIdx]}</p>
                  </div>
                  <div className="sup-row">
                    <button
                      type="button"
                      className="button"
                      disabled={relaxStepIdx === 0}
                      onClick={() => setRelaxStepIdx((i) => Math.max(0, i - 1))}
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      className="button button-primary"
                      disabled={relaxStepIdx >= current.steps.length - 1}
                      onClick={() =>
                        setRelaxStepIdx((i) =>
                          Math.min(current.steps.length - 1, i + 1),
                        )
                      }
                    >
                      Next step
                    </button>
                    <button
                      type="button"
                      className="button"
                      onClick={() => toggleFavoriteActivity(current.title)}
                    >
                      {preferences.favoriteActivities.includes(current.title)
                        ? 'Saved as helpful'
                        : 'Save as helpful'}
                    </button>
                  </div>
                </div>
              </>
            )
          })()}
        </div>
      )}

      {/* OVERTHINKING SUPPORT */}
      {section === 'overthinking' && (
        <div className="sup-panel">
          <div className="sup-panel-head">
            <h2>Overthinking Support</h2>
            <p className="sup-muted">
              Seven short, guided exercises to untangle racing thoughts.
            </p>
          </div>
          <OverthinkingExercises />
        </div>
      )}

      {/* CALMING MEDIA LIBRARY */}
      {/* COMFORT MODE */}
      {section === 'comfort' && (
        <div className="sup-comfort">
          <div className="sup-comfort-scene">
            <svg viewBox="0 0 600 220" className="sup-comfort-svg" aria-hidden="true">
              <defs>
                <linearGradient id="comfortSky" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1b222c" />
                  <stop offset="100%" stopColor="#23313a" />
                </linearGradient>
              </defs>
              <rect width="600" height="220" fill="url(#comfortSky)" rx="12" />
              <circle cx="480" cy="62" r="24" fill="rgba(236, 234, 230, 0.14)" />
              <path
                d="M0 155 Q 150 135 300 155 T 600 155 L 600 220 L 0 220 Z"
                fill="rgba(116, 196, 187, 0.12)"
                className="sup-wave-a"
              />
              <path
                d="M0 175 Q 150 160 300 175 T 600 175 L 600 220 L 0 220 Z"
                fill="rgba(142, 176, 228, 0.10)"
                className="sup-wave-b"
              />
            </svg>
            <p className="sup-comfort-quote">
              There is nothing you need to fix or study right now. Stay as long as
              you like.
            </p>
          </div>

          <div className="sup-row">
            <span className="sup-muted">Optional gentle ambience:</span>
            {(
              [
                ['off', 'Silent'],
                ['rain', 'Soft Rain'],
                ['ocean', 'Ocean Swell'],
                ['warm-drone', 'Warm Tone'],
              ] as [AmbienceKind, string][]
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={`sup-chip ${ambience === k ? 'is-selected' : ''}`}
                onClick={() => toggleAmbience(k)}
              >
                {label}
              </button>
            ))}
          </div>
          {(['Rain','Ocean'] as const).map(name=><div key={name} className="sup-row">
            <label>{name} volume <input type="range" min="0" max="100" value={prefs[name].volume} onChange={e=>change(name,{volume:Number(e.target.value)})}/> {prefs[name].volume}%</label>
            <button className="sup-chip" type="button" aria-pressed={prefs[name].muted} onClick={()=>change(name,{muted:!prefs[name].muted})}>{prefs[name].muted?'Unmute':'Mute'} {name}</button>
          </div>)}
          {saveError&&<p role="alert">{saveError}</p>}
        </div>
      )}

      {/* PREFERENCES & PRIVACY */}
      {section === 'preferences' && (
        <div className="sup-panel">
          <div className="sup-panel-head">
            <h2>Support Preferences &amp; Privacy</h2>
            <p className="sup-muted">
              Conversations stay in memory only while Support Space is open and
              are cleared when you leave. Support activity is never counted in
              your study progress or metrics.
            </p>
          </div>

          <label className="sup-check">
            <input
              type="checkbox"
              checked={preferences.rememberPreferences}
              onChange={(e) =>
                onUpdatePreferences({
                  ...preferences,
                  rememberPreferences: e.target.checked,
                })
              }
            />
            <span>Remember my preferred support style and helpful activities</span>
          </label>

          <label className="sup-check">
            <input
              type="checkbox"
              checked={Boolean(preferences.shareStudyContext)}
              disabled={!preferences.rememberPreferences}
              onChange={(e) =>
                onUpdatePreferences({
                  ...preferences,
                  shareStudyContext: e.target.checked,
                })
              }
            />
            <span>
              Let the companion know the names of my courses (off by default).
              Never grades, practice results or weak topics. Only used if an AI
              provider is set up.
            </span>
          </label>

          <label className="sup-field">
            Preferred support style
            <select
              className="sup-input"
              value={preferences.preferredStyle}
              onChange={(e) =>
                onUpdatePreferences({
                  ...preferences,
                  preferredStyle: e.target.value as SupportStyle,
                })
              }
            >
              <option value="conversation">Conversation</option>
              <option value="visual">Visual guidance</option>
              <option value="audio">Gentle audio / ambience</option>
              <option value="silence">Quiet / silence</option>
            </select>
          </label>

          <div>
            <h3>Activities marked helpful ({preferences.favoriteActivities.length})</h3>
            {preferences.favoriteActivities.length === 0 ? (
              <p className="sup-muted">None saved yet.</p>
            ) : (
              <div className="sup-quick-chips">
                {preferences.favoriteActivities.map((act) => (
                  <button
                    key={act}
                    type="button"
                    className="sup-chip is-selected"
                    onClick={() => toggleFavoriteActivity(act)}
                    title="Click to remove"
                  >
                    {act} ×
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            className="button"
            onClick={() => {
              
              onUpdatePreferences({
                rememberPreferences: false,
                preferredStyle: 'conversation',
                favoriteActivities: [],
                shareStudyContext: false,
                customCalmingLinks: [],
              })
            }}
          >
            Clear support preferences
          </button>
        </div>
      )}
    </section>
  )
}
