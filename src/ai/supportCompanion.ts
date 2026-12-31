import {urgentSymptoms,urgentHelp} from './urgent'
import type { AIConfig } from '../types'
import { callAIProvider } from './aiClient'

export type SupportSuggestionTarget =
  | 'breathing'
  | 'grounding'
  | 'body'
  | 'overthinking'
  | 'comfort'

export type SupportSuggestion = {
  target: SupportSuggestionTarget
  label: string
}

export type SupportMessage = {
  id: string
  role: 'user' | 'companion'
  content: string
  timestamp: number
  sourceMode: 'ai' | 'unavailable' | 'safety'
  providerLabel?: string
  /** At most one optional, tappable idea. Never shown as a requirement. */
  suggestion?: SupportSuggestion
}

const CRISIS_PATTERN = new RegExp(
  [
    'kill(?:ing)? myself',
    'end(?:ing)? my (?:own )?life',
    'take my own life',
    'suicid(?:e|al)',
    'want(?:ed)? to die',
    'wanna die',
    'hurt(?:ing)? myself',
    'self[- ]?harm',
    'cut(?:ting)? myself(?! (?:some|a little|a bit of) slack)',
    "don'?t want to (?:live|be alive|be here)",
    'better off dead',
    'no reason to live',
    'not worth living',
    'end it all',
  ].join('|'),
  'i',
)

export function detectCrisisRisk(text: string): boolean {
  return CRISIS_PATTERN.test(text.replaceAll('’',"'")) || /\b(?:can(?:not|['’]?t) (?:keep myself|stay) safe|unsafe with myself)\b/i.test(text)
}

export const CRISIS_SUPPORT_MESSAGE = `I’m glad you said something. Please tell a trusted adult or someone nearby now and ask them to stay with you. Move away from anything you might use to hurt yourself. If you might act on these thoughts, have already hurt yourself or cannot stay safe, call local emergency services now or go to the nearest emergency department with someone. This app cannot contact help for you.`

function buildSystemPrompt(studyContext?: string): string {
  const context = studyContext
    ? `\n\nOptional background the student chose to share: their courses are: ${studyContext}. Only mention this if they bring up studying themselves. Never use it to steer them back to work.`
    : ''

  return `You are a warm, calm companion inside a study app, talking with a university student who may be anxious or overwhelmed. You are not a therapist and cannot diagnose anything.

How to respond:
1. Listen first. Respond to a specific detail. Skip formulaic validation, automatic paraphrases and repeated openings. A single sentence can be enough. Match their casual language without mimicking distress.
If they say something did not help, stop suggesting it. Remember what they already tried. Distinguish being in the exam from worrying beforehand. During intense fear use one short concrete step, no elaborate questions or breath holds. Never assume symptoms are anxiety. For possible emergencies direct them to nearby human and emergency help immediately. Never ask for identifying information.
2. Sound like a kind, grounded person, not a clinician, coach, or motivational poster. Avoid stock phrases like "you've got this", "everything happens for a reason", or "stay positive".
3. Keep replies short: usually 2 to 4 sentences. Plain language. No bullet lists, no headings.
4. Offer at most ONE small, optional idea per reply, and only when it fits. It is fine to offer none. If they say they don't want to talk, respect that and say you'll stay quiet.
5. Ask at most one gentle question, and only if it would help. Never ask several questions.
6. Do not steer them toward studying, productivity, or schedules unless they ask. Resting is a valid choice.
7. Do not promise outcomes ("you'll definitely pass"). You can gently separate a frightening prediction from what is actually known.
8. If distress sounds ongoing or heavy, or they mention physical symptoms that worry them, mention once, kindly, that a friend, family member, campus counsellor or doctor can help. If they mention thoughts of harming themselves, encourage them to contact a crisis line or emergency services right away.
9. Never claim to be human, never diagnose, never give medical or medication advice.${context}`
}

export async function askSupportCompanion(params: {
  style?: "Listen" | "Guide me" | "Talk it through"
  config: AIConfig
  thread: SupportMessage[]
  userMessage: string
  /** Opt-in only. Course names, never grades, attempts or weak topics. */
  studyContext?: string
}): Promise<SupportMessage> {
  const { config, thread, userMessage, studyContext } = params
  const now = Date.now()

  if (detectCrisisRisk(userMessage)||urgentSymptoms(userMessage)) {
    return {
      id: `sup-${now}-s`,
      role: 'companion',
      content: urgentSymptoms(userMessage)?urgentHelp:CRISIS_SUPPORT_MESSAGE,
      timestamp: now,
      sourceMode: 'safety',
    }
  }

  const unavailable = (providerLabel:string):SupportMessage => ({
    id:`sup-${now}-error`, role:'companion', content:'', timestamp:now,
    sourceMode:'unavailable', providerLabel
  })
  if(config.provider==='local-fallback')return unavailable('No AI configured')

  // `thread` already contains the current user message when called from the UI,
  // so drop it before building history to avoid sending it twice.
  const priorThread =
    thread.length > 0 &&
    thread[thread.length - 1].role === 'user' &&
    thread[thread.length - 1].content === userMessage
      ? thread.slice(0, -1)
      : thread

  let start=0
  priorThread.forEach((turn,i)=>{if(turn.sourceMode==='safety')start=i+1})
  const preference=params.style==='Listen'?'Just listen. No advice or exercises unless safety requires it.':
    params.style==='Guide me'?'Offer one optional action in under 35 words. Wait for feedback.':'Help explore the specific concern gently. Do not force a question every turn.'
  const history = priorThread.slice(start).slice(-10).map((m) => ({
    role: m.role === 'user' ? ('user' as const) : ('assistant' as const),
    content: m.content,
  }))

  try {
    const res = await callAIProvider(
      config,
      [
        { role: 'system', content: buildSystemPrompt(studyContext)+"\n"+preference },
        ...history,
        { role: 'user', content: userMessage },
      ],
      { temperature: 0.6 },
    )

    return {
      id: `sup-${now}-a`,
      role: 'companion',
      content: res.text,
      timestamp: now,
      sourceMode: 'ai',
      providerLabel: res.providerLabel,
    }
  } catch {
    return unavailable('AI provider unreachable')
  }
}
