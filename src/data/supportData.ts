export type BreathingPattern = {
  id: string
  name: string
  subtitle: string
  phases: { label: string; seconds: number; scale: 'inhale' | 'hold' | 'exhale' }[]
}

export const breathingPatterns: BreathingPattern[] = [
  {
    id: 'calming-446',
    name: '4-4-6 Calming Breath',
    subtitle: 'Longer exhale gently signals your nervous system to slow down.',
    phases: [
      { label: 'Inhale slowly', seconds: 4, scale: 'inhale' },
      { label: 'Hold gently', seconds: 4, scale: 'hold' },
      { label: 'Exhale slowly', seconds: 6, scale: 'exhale' },
    ],
  },
  {
    id: 'deep-478',
    name: '4-7-8 Deep Rest',
    subtitle: 'Helpful when your heart feels fast or before sleep.',
    phases: [
      { label: 'Inhale through nose', seconds: 4, scale: 'inhale' },
      { label: 'Hold softly', seconds: 7, scale: 'hold' },
      { label: 'Exhale steadily', seconds: 8, scale: 'exhale' },
    ],
  },
  {
    id: 'box-4444',
    name: 'Box Breathing (4-4-4-4)',
    subtitle: 'Even, steady rhythm when thoughts feel scattered.',
    phases: [
      { label: 'Inhale', seconds: 4, scale: 'inhale' },
      { label: 'Hold', seconds: 4, scale: 'hold' },
      { label: 'Exhale', seconds: 4, scale: 'exhale' },
      { label: 'Rest empty', seconds: 4, scale: 'exhale' },
    ],
  },
  {
    id: 'gentle-46',
    name: 'No-Hold Gentle Breath (4-6)',
    subtitle: 'No breath-holding at all—just an easy in and out.',
    phases: [
      { label: 'Breathe in', seconds: 4, scale: 'inhale' },
      { label: 'Let go', seconds: 6, scale: 'exhale' },
    ],
  },
]

export type RelaxationSession = {
  id: string
  category: 'body' | 'meditation'
  title: string
  durationLabel: string
  description: string
  steps: string[]
}

export const relaxationSessions: RelaxationSession[] = [
  {
    id: 'pmr-full',
    category: 'body',
    title: 'Progressive Muscle Relaxation',
    durationLabel: '4–5 min',
    description: 'Gently tense each muscle group for 4 seconds, then completely let go.',
    steps: [
      'Hands & forearms: Curl your fingers into loose fists for 4 seconds… now let them fall open and feel the warmth.',
      'Shoulders: Lift your shoulders gently toward your ears for 4 seconds… drop them completely down away from your ears.',
      'Jaw & face: Notice if your teeth are clenched. Soften your jaw, let your tongue rest, and smooth your forehead.',
      'Stomach & back: Take one easy breath into your belly, then let your back settle into the chair.',
      'Feet & legs: Press your feet gently into the floor for 4 seconds… release and feel the ground supporting you.',
    ],
  },
  {
    id: 'shoulder-neck',
    category: 'body',
    title: 'Shoulder & Neck Tension Release',
    durationLabel: '2–3 min',
    description: 'Quick physical reset for desk tension and tight shoulders.',
    steps: [
      'Drop your hands into your lap and let your shoulders fall 1 inch lower.',
      'Slowly tilt your right ear toward your right shoulder. Hold for 2 easy breaths.',
      'Return to center, then tilt your left ear toward your left shoulder for 2 easy breaths.',
      'Roll both shoulders backward in 3 slow circles, exhaling as they drop.',
    ],
  },
  {
    id: 'body-scan',
    category: 'body',
    title: 'Quiet Body Scan',
    durationLabel: '3–4 min',
    description: 'Notice physical sensations without trying to force them to change.',
    steps: [
      'Notice where your body touches the chair or floor—let that surface hold your weight.',
      'Bring attention to your forehead and eyes. Allow them to soften.',
      'Notice your chest and breathing—no need to change its speed.',
      'Notice your hands. Are they warm, cool, resting, or fidgeting? Just observe kindly.',
    ],
  },
  {
    id: 'med-breath',
    category: 'meditation',
    title: 'Beginner Breath Awareness',
    durationLabel: '3 min',
    description: 'Simple anchor meditation—wandering thoughts are completely normal.',
    steps: [
      'Sit comfortably. You can close your eyes or rest your gaze on one calm spot.',
      'Notice the feeling of air moving in and out—no need to breathe in any special way.',
      'When your mind wanders to worries or to-do lists (it will!), gently note "thinking" and come back to one breath.',
      'Stay for 5–10 breaths, or as long as feels comfortable.',
    ],
  },
  {
    id: 'med-compassion',
    category: 'meditation',
    title: 'Self-Compassion Break',
    durationLabel: '3 min',
    description: 'Speak to yourself the way you would speak to a close friend who is struggling.',
    steps: [
      'Acknowledge honestly: "This is a really hard moment right now."',
      'Remind yourself: "Struggling and feeling overwhelmed is part of being human—I am not broken or alone in this."',
      'Place a hand on your chest or arm if that feels comforting, and silently offer: "May I be gentle with myself right now."',
    ],
  },
  {
    id: 'med-letgo',
    category: 'meditation',
    title: 'Letting Go of Worries',
    durationLabel: '4 min',
    description: 'Visualise setting down heavy thoughts for just a few minutes.',
    steps: [
      'Imagine placing each looping thought onto a leaf floating slowly down a quiet stream.',
      'You don’t have to destroy the thought or solve it—just let it drift past for now.',
      'If the same worry floats back, simply place it on another leaf without frustration.',
    ],
  },
  {
    id: 'med-sleep',
    category: 'meditation',
    title: 'Rest & Sleep Preparation',
    durationLabel: '5 min',
    description: 'For late-night overthinking when you need permission to stop for the day.',
    steps: [
      'Remind yourself: nothing productive happens from worrying in the dark—your brain needs rest to recover.',
      'Dim your screen brightness and let your eyelids feel heavy.',
      'Count backward slowly from 10 to 1, one number per slow exhale.',
      'Give yourself permission to pick things up tomorrow, one small piece at a time.',
    ],
  },
]

export type CalmingMediaCategory =
  | 'Nature and scenery'
  | 'Rain and thunderstorms'
  | 'Ocean and waterfalls'
  | 'Forest ambience'
  | 'Guided meditation'
  | 'Guided relaxation'
  | 'Sleep and rest'
  | 'Anxiety-management exercises'
  | 'Progressive muscle relaxation'
  | 'Short calming sessions'

/**
 * 'search' = opens YouTube search results for a query (the user picks a video).
 * 'video'  = opens one exact video.
 * Exact video IDs cannot be verified offline, so the built-in library only
 * contains search links, and the UI labels them as such. Users can add exact
 * YouTube links of their own (see SupportPreferences.customCalmingLinks).
 */
export type CalmingMediaLinkKind = 'search' | 'video'

export type CalmingMediaItem = {
  id: string
  title: string
  category: CalmingMediaCategory
  duration: string
  description: string
  youtubeUrl: string
  linkKind: CalmingMediaLinkKind
}

function ytSearch(query: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`
}

function media(
  n: number,
  title: string,
  category: CalmingMediaCategory,
  duration: string,
  description: string,
  query: string,
): CalmingMediaItem {
  return {
    id: `cm-${n}`,
    title,
    category,
    duration,
    description,
    youtubeUrl: ytSearch(query),
    linkKind: 'search',
  }
}

export const calmingMediaLibrary: CalmingMediaItem[] = [
  // Nature and scenery
  media(1, 'Alpine Meadows & Gentle Wind', 'Nature and scenery', 'Around 15 min', 'Quiet mountain scenery with soft wind. Look for results with no talking or music.', '4k calm mountain meadow nature ambience no music'),
  media(13, 'Slow Sunrise Over Hills', 'Nature and scenery', 'Varies', 'Unhurried landscape footage for when you just want something gentle to look at.', 'slow sunrise landscape relaxing nature 4k'),
  media(14, 'Quiet Lake in the Morning', 'Nature and scenery', 'Varies', 'Still water, mist and birdsong.', 'calm lake morning mist birdsong relaxing'),
  media(15, 'Gentle Snowfall', 'Nature and scenery', 'Varies', 'Soft falling snow with muffled, quiet sound.', 'gentle snowfall quiet ambience relaxing'),

  // Rain and thunderstorms
  media(2, 'Night Rain on a Window', 'Rain and thunderstorms', 'Around 30 min', 'Steady rain. Add "no thunder" in the search box if you want it softer.', 'gentle rain on window ambience no thunder'),
  media(3, 'Cozy Rain with Distant Thunder', 'Rain and thunderstorms', 'Around 1 hr', 'Indoor-feeling rain with low rolling thunder.', 'cozy rain and distant thunder ambience'),
  media(16, 'Rain on a Tin Roof', 'Rain and thunderstorms', 'Varies', 'A closer, rhythmic rain sound.', 'rain on tin roof sound relaxing'),
  media(17, 'Rain in a Forest', 'Rain and thunderstorms', 'Varies', 'Rain through leaves, no music.', 'rain in forest sounds relaxing no music'),

  // Ocean and waterfalls
  media(4, 'Calm Ocean Waves', 'Ocean and waterfalls', 'Around 20 min', 'Rhythmic waves rolling onto sand.', 'calm ocean waves ambience relaxing'),
  media(5, 'Forest Stream & Waterfall', 'Ocean and waterfalls', 'Around 30 min', 'Clear stream and gentle waterfall sounds.', 'forest waterfall stream nature sounds'),
  media(18, 'Beach at Dusk', 'Ocean and waterfalls', 'Varies', 'Softer evening waves.', 'beach waves sunset ambience relaxing'),
  media(19, 'Underwater Reef (Quiet)', 'Ocean and waterfalls', 'Varies', 'Slow coral reef footage with calm sound.', 'relaxing coral reef underwater footage calm'),

  // Forest ambience
  media(6, 'Morning Forest & Birds', 'Forest ambience', 'Around 25 min', 'Light through trees with soft birdsong.', 'quiet morning forest ambience birds'),
  media(20, 'Forest Walk, No Talking', 'Forest ambience', 'Varies', 'A slow walk through woods with natural sound only.', 'forest walk nature sounds no talking relaxing'),
  media(21, 'Crickets & Night Forest', 'Forest ambience', 'Varies', 'Evening insects and a soft breeze.', 'night forest crickets ambience relaxing'),

  // Guided meditation
  media(7, 'Guided Meditation for Overthinking', 'Guided meditation', 'Around 10 min', 'A gentle voice to help step out of racing thoughts.', '10 minute guided meditation for overthinking'),
  media(22, 'Guided Meditation for Exam Stress', 'Guided meditation', 'Around 10 min', 'For nerves before or around exams.', 'guided meditation exam stress students'),
  media(23, 'Self-Compassion Meditation', 'Guided meditation', 'Around 10 min', 'Kind, unhurried guidance for a hard day.', 'self compassion guided meditation short'),
  media(24, 'Mindful Breathing, Beginner', 'Guided meditation', 'Around 5 min', 'Very short and simple.', '5 minute mindful breathing guided meditation beginners'),

  // Guided relaxation / body
  media(8, 'Guided Body Scan', 'Guided relaxation', 'Around 12 min', 'A slow spoken body scan to release held tension.', '10 minute guided body scan relaxation'),
  media(25, 'Body Relaxation for Restlessness', 'Guided relaxation', 'Around 15 min', 'For when you feel wired and cannot settle.', 'guided relaxation for restlessness body'),
  media(11, 'Progressive Muscle Relaxation', 'Progressive muscle relaxation', 'Around 10 min', 'Tense and release, step by step.', '10 minute progressive muscle relaxation guided'),
  media(26, 'Shoulder and Neck Release', 'Progressive muscle relaxation', 'Around 5 min', 'For tight shoulders after long sitting.', 'neck and shoulder tension release guided short'),

  // Sleep and rest
  media(9, 'Dark-Screen Sleep Ambience', 'Sleep and rest', 'Around 45 min', 'Soft sound that works with the screen dimmed.', 'dark screen sleep ambience rain calm'),
  media(27, 'Guided Sleep Wind-Down', 'Sleep and rest', 'Around 20 min', 'A slow voice to help you ease into rest.', 'guided sleep meditation wind down short'),
  media(28, 'Soft Brown Noise', 'Sleep and rest', 'Varies', 'A low, steady sound that some people find settling.', 'brown noise relaxing sleep'),

  // Anxiety-management exercises
  media(10, 'Physiological Sigh Reset', 'Anxiety-management exercises', 'Around 5 min', 'A short breathing reset. Skip it if breathing exercises feel uncomfortable.', '5 minute breathing exercise for anxiety relief'),
  media(29, 'Grounding Exercise, Guided', 'Anxiety-management exercises', 'Around 5 min', 'A guided 5-4-3-2-1 style grounding practice.', 'guided grounding exercise 5 4 3 2 1 anxiety'),

  // Short calming sessions
  media(12, '3-Minute Quiet Reset', 'Short calming sessions', '3 min', 'An ultra-short visual break.', '3 minute calming nature reset'),
  media(30, '2-Minute Pause', 'Short calming sessions', '2 min', 'When you only have a moment.', '2 minute relaxing break nature video'),
  media(31, '5-Minute Calm Scenery', 'Short calming sessions', '5 min', 'A short, quiet scenic break.', '5 minute relaxing scenery break'),
]
