export type BreakRoomCategoryId =
  | 'games'
  | 'watch'
  | 'music'
  | 'creative'
  | 'random'
  | 'rest'

export type BreakRoomCategory = {
  id: BreakRoomCategoryId
  title: string
  /** One line shown on the Break Room home list. */
  blurb: string
  /** Longer line shown at the top of the category page. */
  intro: string
  /** False until the section is really built. Drives the honest "not built yet" note. */
  built: boolean
  /** Shown only while `built` is false. */
  arrives: string
}

export const breakRoomCategories: BreakRoomCategory[] = [
  {
    id: 'games',
    title: 'Mini games',
    blurb: 'Quick puzzles and card games. Start, stop or restart whenever you like.',
    intro: 'Small games for a clear head. There are no scores to beat and no clock.',
    built: true,
    arrives: '',
  },
  {
    id: 'watch',
    title: 'Watch something',
    blurb: 'Open YouTube, watch a lakeside scene or play your videos.',
    intro: 'Pick something to watch. Nothing plays until you choose it.',
    built: true,
    arrives: '',
  },
  {
    id: 'music',
    title: 'Music and ambience',
    blurb: 'Open Spotify, listen to ambient sounds or play your own music.',
    intro: 'Choose a sound or build a local playlist.',
    built: true,
    arrives: '',
  },
  {
    id: 'creative',
    title: 'Creative corner',
    blurb: 'Browse Pinterest for ideas or sketch and save your drawing.',
    intro: 'Make something just for yourself. Nothing here is graded.',
    built: true,
    arrives: '',
  },
  {
    id: 'random',
    title: 'Random fun',
    blurb: 'Weird facts, would-you-rathers and little quizzes.',
    intro: 'Small, silly questions to take your mind somewhere else.',
    built: true,
    arrives: '',
  },
  {
    id: 'rest',
    title: 'Do nothing',
    blurb: 'A quiet screen to look at. No tasks, no clock.',
    intro: 'Nothing to do here. Stay as long as you like.',
    built: true,
    arrives: '',
  },
]
