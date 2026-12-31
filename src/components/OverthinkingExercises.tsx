import { useState } from 'react'

type ExerciseId =
  | 'fact-or-fear'
  | 'what-if'
  | 'worry-parking'
  | 'thought-reframe'
  | 'comparison-reset'
  | 'never-enough'
  | 'exam-fear'

const exercises: { id: ExerciseId; title: string; subtitle: string }[] = [
  {
    id: 'fact-or-fear',
    title: '1. Fact or fear?',
    subtitle: 'Separate what is actually known from what anxiety predicts.',
  },
  {
    id: 'what-if',
    title: '2. What if?',
    subtitle: 'Explore a scary thought gently without feeding catastrophe.',
  },
  {
    id: 'worry-parking',
    title: '3. Worry parking lot',
    subtitle: 'Set worries down temporarily so your mind can rest.',
  },
  {
    id: 'thought-reframe',
    title: '4. Thought reframing',
    subtitle: 'Find a more balanced, compassionate interpretation.',
  },
  {
    id: 'comparison-reset',
    title: '5. Comparison reset',
    subtitle: 'Step away from comparing your behind-the-scenes to others.',
  },
  {
    id: 'never-enough',
    title: '6. Never doing enough',
    subtitle: 'Untangle personal worth from daily productivity.',
  },
  {
    id: 'exam-fear',
    title: '7. Exam fear',
    subtitle: 'Separate preparation, uncertainty, and imagined failure.',
  },
]

export function OverthinkingExercises() {
  const [active, setActive] = useState<ExerciseId>('fact-or-fear')

  // 1. Fact or fear
  const [ffThought, setFfThought] = useState('')
  const [ffItems, setFfItems] = useState<
    { id: number; text: string; kind: 'fact' | 'fear' }[]
  >([])

  // 2. What if
  const [wiFear, setWiFear] = useState('')
  const [wiRealistic, setWiRealistic] = useState('')
  const [wiCope, setWiCope] = useState('')

  // 3. Worry parking lot
  const [parkInput, setParkInput] = useState('')
  const [parked, setParked] = useState<string[]>([])

  // 4. Thought reframing
  const [trHarsh, setTrHarsh] = useState('')
  const [trFriend, setTrFriend] = useState('')
  const [trBalanced, setTrBalanced] = useState('')

  // 5. Comparison reset
  const [cmpTrigger, setCmpTrigger] = useState('')
  const [cmpUnseen, setCmpUnseen] = useState('')

  // 6. Never doing enough
  const [neDoneToday, setNeDoneToday] = useState('')
  const [neAck, setNeAck] = useState(false)

  // 7. Exam fear
  const [exKnow, setExKnow] = useState('')
  const [exUnknown, setExUnknown] = useState('')
  const [exNextSmall, setExNextSmall] = useState('')

  return (
    <div className="sup-overthinking">
      <div className="sup-ex-list" role="tablist" aria-label="Overthinking exercises">
        {exercises.map((ex) => (
          <button
            key={ex.id}
            type="button"
            role="tab"
            aria-selected={active === ex.id}
            className={`sup-ex-btn ${active === ex.id ? 'is-active' : ''}`}
            onClick={() => setActive(ex.id)}
          >
            <strong>{ex.title}</strong>
            <span>{ex.subtitle}</span>
          </button>
        ))}
      </div>

      <div className="sup-ex-panel">
        {active === 'fact-or-fear' && (
          <div className="sup-ex-body">
            <h3>Fact or fear?</h3>
            <p className="sup-muted">
              Write a thought that is bothering you, then sort it into an
              established fact (something observable right now) or an anxious
              prediction.
            </p>
            <div className="sup-row">
              <input
                type="text"
                className="sup-input"
                placeholder="e.g. I haven't finished Unit 3 yet / I'm going to fail everything"
                value={ffThought}
                onChange={(e) => setFfThought(e.target.value)}
              />
              <button
                type="button"
                className="button"
                disabled={!ffThought.trim()}
                onClick={() => {
                  setFfItems((p) => [
                    ...p,
                    { id: Date.now(), text: ffThought.trim(), kind: 'fact' },
                  ])
                  setFfThought('')
                }}
              >
                Add as Fact
              </button>
              <button
                type="button"
                className="button"
                disabled={!ffThought.trim()}
                onClick={() => {
                  setFfItems((p) => [
                    ...p,
                    { id: Date.now(), text: ffThought.trim(), kind: 'fear' },
                  ])
                  setFfThought('')
                }}
              >
                Add as Fear
              </button>
            </div>
            <div className="sup-two-col">
              <div className="sup-col-box">
                <h4>Established Facts</h4>
                {ffItems.filter((i) => i.kind === 'fact').length === 0 ? (
                  <p className="sup-muted">None added yet.</p>
                ) : (
                  <ul>
                    {ffItems
                      .filter((i) => i.kind === 'fact')
                      .map((i) => (
                        <li key={i.id}>{i.text}</li>
                      ))}
                  </ul>
                )}
              </div>
              <div className="sup-col-box">
                <h4>Anxious Predictions (Not Proven)</h4>
                {ffItems.filter((i) => i.kind === 'fear').length === 0 ? (
                  <p className="sup-muted">None added yet.</p>
                ) : (
                  <ul>
                    {ffItems
                      .filter((i) => i.kind === 'fear')
                      .map((i) => (
                        <li key={i.id}>{i.text}</li>
                      ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}

        {active === 'what-if' && (
          <div className="sup-ex-body">
            <h3>What if?</h3>
            <p className="sup-muted">
              Instead of fighting a &quot;what if&quot; thought, gently walk past
              the worst-case loop to what is realistic and how you could cope.
            </p>
            <label className="sup-field">
              1. What is the &quot;what if&quot; thought?
              <input
                className="sup-input"
                value={wiFear}
                onChange={(e) => setWiFear(e.target.value)}
                placeholder="e.g. What if I blank out during the exam?"
              />
            </label>
            <label className="sup-field">
              2. What is a more likely, middle-ground outcome?
              <input
                className="sup-input"
                value={wiRealistic}
                onChange={(e) => setWiRealistic(e.target.value)}
                placeholder="e.g. Some questions might be hard, others I will recognise."
              />
            </label>
            <label className="sup-field">
              3. Even if part of it goes poorly, how would you get through it?
              <input
                className="sup-input"
                value={wiCope}
                onChange={(e) => setWiCope(e.target.value)}
                placeholder="e.g. Skip the hard question, breathe, answer what I know first."
              />
            </label>
            {(wiFear || wiRealistic || wiCope) && (
              <div className="sup-summary-note">
                Anxiety treats the worst case as guaranteed. You just reminded
                yourself that middle-ground outcomes exist and you have ways to
                cope.
              </div>
            )}
          </div>
        )}

        {active === 'worry-parking' && (
          <div className="sup-ex-body">
            <h3>Worry parking lot</h3>
            <p className="sup-muted">
              Park a worry here temporarily. Putting it outside your head gives
              your mind permission to stop rehearsing it for a while.
            </p>
            <div className="sup-row">
              <input
                className="sup-input"
                value={parkInput}
                onChange={(e) => setParkInput(e.target.value)}
                placeholder="Type a worry to set down for now..."
              />
              <button
                type="button"
                className="button button-primary"
                disabled={!parkInput.trim()}
                onClick={() => {
                  setParked((p) => [...p, parkInput.trim()])
                  setParkInput('')
                }}
              >
                Park worry
              </button>
            </div>
            {parked.length > 0 && (
              <>
                <ul className="sup-park-list">
                  {parked.map((w, idx) => (
                    <li key={idx}>
                      <span>{w}</span>
                      <button
                        type="button"
                        className="sup-link-btn"
                        onClick={() =>
                          setParked((p) => p.filter((_, i) => i !== idx))
                        }
                      >
                        Let go
                      </button>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="button"
                  onClick={() => setParked([])}
                >
                  Clear all parked worries
                </button>
              </>
            )}
          </div>
        )}

        {active === 'thought-reframe' && (
          <div className="sup-ex-body">
            <h3>Thought reframing</h3>
            <label className="sup-field">
              The harsh thought in your head right now:
              <input
                className="sup-input"
                value={trHarsh}
                onChange={(e) => setTrHarsh(e.target.value)}
                placeholder="e.g. Everyone else gets this and I'm just slow."
              />
            </label>
            <label className="sup-field">
              If a close friend said this about themselves, what would you tell them?
              <input
                className="sup-input"
                value={trFriend}
                onChange={(e) => setTrFriend(e.target.value)}
                placeholder="e.g. This material is genuinely dense; struggling doesn't mean you're slow."
              />
            </label>
            <label className="sup-field">
              A fairer, kinder statement you can offer yourself:
              <input
                className="sup-input"
                value={trBalanced}
                onChange={(e) => setTrBalanced(e.target.value)}
                placeholder="e.g. I'm still learning this, and it's okay to take it step by step."
              />
            </label>
          </div>
        )}

        {active === 'comparison-reset' && (
          <div className="sup-ex-body">
            <h3>Comparison reset</h3>
            <p className="sup-muted">
              Comparing your internal struggle to someone else&apos;s outward
              confidence always feels unfair.
            </p>
            <label className="sup-field">
              Who or what triggered the comparison?
              <input
                className="sup-input"
                value={cmpTrigger}
                onChange={(e) => setCmpTrigger(e.target.value)}
                placeholder="e.g. Classmates finishing assignments faster"
              />
            </label>
            <label className="sup-field">
              What are you NOT seeing about their situation?
              <input
                className="sup-input"
                value={cmpUnseen}
                onChange={(e) => setCmpUnseen(e.target.value)}
                placeholder="e.g. Prior background, silent stress, or things they also struggle with"
              />
            </label>
            {(cmpTrigger || cmpUnseen) && (
              <div className="sup-summary-note">
                You are only responsible for your own next step—not matching
                anyone else&apos;s timeline.
              </div>
            )}
          </div>
        )}

        {active === 'never-enough' && (
          <div className="sup-ex-body">
            <h3>Never doing enough</h3>
            <p className="sup-muted">
              Your worth as a person does not rise and fall with your daily study
              hours.
            </p>
            <label className="sup-field">
              Name one small thing you already did today (even getting out of bed,
              eating, or opening this app counts):
              <input
                className="sup-input"
                value={neDoneToday}
                onChange={(e) => setNeDoneToday(e.target.value)}
                placeholder="e.g. Made tea and showed up"
              />
            </label>
            <label className="sup-check">
              <input
                type="checkbox"
                checked={neAck}
                onChange={(e) => setNeAck(e.target.checked)}
              />
              <span>
                I allow myself to rest today even if everything on my list is not
                finished.
              </span>
            </label>
          </div>
        )}

        {active === 'exam-fear' && (
          <div className="sup-ex-body">
            <h3>Exam fear</h3>
            <p className="sup-muted">
              Exams mix real preparation with genuine uncertainty. Separating the
              two lowers the noise.
            </p>
            <label className="sup-field">
              What parts do you already have some familiarity with?
              <input
                className="sup-input"
                value={exKnow}
                onChange={(e) => setExKnow(e.target.value)}
                placeholder="e.g. Basic definitions from Lectures 1–2"
              />
            </label>
            <label className="sup-field">
              What feels uncertain right now?
              <input
                className="sup-input"
                value={exUnknown}
                onChange={(e) => setExUnknown(e.target.value)}
                placeholder="e.g. Harder proofs in Lecture 4"
              />
            </label>
            <label className="sup-field">
              Optional: one tiny, low-pressure thing for later (not right now if you need rest):
              <input
                className="sup-input"
                value={exNextSmall}
                onChange={(e) => setExNextSmall(e.target.value)}
                placeholder="e.g. Read 1 example tomorrow morning"
              />
            </label>
          </div>
        )}
      </div>
    </div>
  )
}
