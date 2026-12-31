export type YouTubeCategory =
  | 'Funny animals'
  | 'Comedy'
  | 'Science and interesting facts'
  | 'Nature'
  | 'Travel'
  | 'Food'
  | 'Short documentaries'
  | 'Relaxing videos'
  | 'Satisfying videos'
  | 'Interesting short clips'

export type YouTubeEntry = {
  id: string
  title: string
  description: string
  category: YouTubeCategory
  duration: string
  url: string
  thumbAccent: string
}

export const youtubeCategories: YouTubeCategory[] = [
  'Funny animals',
  'Comedy',
  'Science and interesting facts',
  'Nature',
  'Travel',
  'Food',
  'Short documentaries',
  'Relaxing videos',
  'Satisfying videos',
  'Interesting short clips',
]

export const curatedYouTubeVideos: YouTubeEntry[] = [
  {
    id: 'yt-1',
    title: 'Golden Retrievers & Curious Cats Compilation',
    description: 'Lighthearted animal clips when your brain needs pure silliness.',
    category: 'Funny animals',
    duration: '8 min',
    url: 'https://www.youtube.com/results?search_query=funny+golden+retrievers+and+cats+compilation',
    thumbAccent: '#e2aa72',
  },
  {
    id: 'yt-2',
    title: 'Stand-Up & Dry Observational Comedy Clips',
    description: 'Short stand-up sets for an easy laugh.',
    category: 'Comedy',
    duration: '10 min',
    url: 'https://www.youtube.com/results?search_query=clean+stand+up+comedy+short+set',
    thumbAccent: '#e2a0ae',
  },
  {
    id: 'yt-3',
    title: 'How Deep Is the Ocean Really?',
    description: 'Visual scale journey from sunlight zone down to the Mariana Trench.',
    category: 'Science and interesting facts',
    duration: '9 min',
    url: 'https://www.youtube.com/results?search_query=how+deep+is+the+ocean+really+animation',
    thumbAccent: '#8eb0e4',
  },
  {
    id: 'yt-4',
    title: 'Autumn in Kyoto — Quiet Temple Walk',
    description: 'Slow walking tour through maple leaves and wooden streets.',
    category: 'Travel',
    duration: '15 min',
    url: 'https://www.youtube.com/results?search_query=kyoto+autumn+walking+tour+4k',
    thumbAccent: '#e2aa72',
  },
  {
    id: 'yt-5',
    title: 'Patagonia Winds & Glacial Lakes',
    description: 'Crisp mountain landscapes and wildlife.',
    category: 'Nature',
    duration: '12 min',
    url: 'https://www.youtube.com/results?search_query=patagonia+4k+nature+scenery',
    thumbAccent: '#74c4bb',
  },
  {
    id: 'yt-6',
    title: 'Cozy Ramen & Street Food Making',
    description: 'Watch skilled street chefs prep handmade noodles and broth.',
    category: 'Food',
    duration: '11 min',
    url: 'https://www.youtube.com/results?search_query=japanese+ramen+street+food+making+asmr',
    thumbAccent: '#e2aa72',
  },
  {
    id: 'yt-7',
    title: 'The Tiny Island That Runs on Wind',
    description: 'Short documentary about everyday life on a remote island.',
    category: 'Short documentaries',
    duration: '14 min',
    url: 'https://www.youtube.com/results?search_query=short+documentary+remote+island+life',
    thumbAccent: '#b7a4e6',
  },
  {
    id: 'yt-8',
    title: 'Slow Train Ride Through Norway',
    description: 'Snowy valleys and fjords from a quiet train window.',
    category: 'Relaxing videos',
    duration: '20 min',
    url: 'https://www.youtube.com/results?search_query=norway+train+ride+scenic+4k',
    thumbAccent: '#8eb0e4',
  },
  {
    id: 'yt-9',
    title: 'Kinetic Sand, Pottery & Woodturning',
    description: 'Oddly satisfying craft clips with crisp natural sound.',
    category: 'Satisfying videos',
    duration: '7 min',
    url: 'https://www.youtube.com/results?search_query=satisfying+pottery+wheel+woodturning+video',
    thumbAccent: '#74c4bb',
  },
  {
    id: 'yt-10',
    title: '60-Second Optical Illusions & Curiosities',
    description: 'Quick visual brain-teasers just for fun.',
    category: 'Interesting short clips',
    duration: '4 min',
    url: 'https://www.youtube.com/results?search_query=cool+optical+illusions+short+clips',
    thumbAccent: '#b7a4e6',
  },
]

export type SpotifyCategory =
  | 'Relaxing music'
  | 'Instrumental music'
  | 'Lo-fi'
  | 'Focus-free background music'
  | 'Chill playlists'
  | 'Ambient music'
  | 'Nature sounds'
  | 'Rain sounds'
  | 'Café ambience'
  | 'Sleep and relaxation music'

export type SpotifyEntry = {
  id: string
  title: string
  subtitle: string
  category: SpotifyCategory
  kind: 'track' | 'album' | 'playlist'
  spotifyUri: string
  webUrl: string
}

export const spotifyCategories: SpotifyCategory[] = [
  'Relaxing music',
  'Instrumental music',
  'Lo-fi',
  'Focus-free background music',
  'Chill playlists',
  'Ambient music',
  'Nature sounds',
  'Rain sounds',
  'Café ambience',
  'Sleep and relaxation music',
]

export const curatedSpotifyItems: SpotifyEntry[] = [
  {
    id: 'sp-1',
    title: 'Peaceful Piano',
    subtitle: 'Soft solo piano for zero-pressure unwinding',
    category: 'Relaxing music',
    kind: 'playlist',
    spotifyUri: 'spotify:playlist:37i9dQZF1DX4sWSpwq3LiO',
    webUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3LiO',
  },
  {
    id: 'sp-2',
    title: 'Instrumental Chill',
    subtitle: 'Warm acoustic and electronic instrumentals',
    category: 'Instrumental music',
    kind: 'playlist',
    spotifyUri: 'spotify:playlist:37i9dQZF1DX692WcMwL2yW',
    webUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX692WcMwL2yW',
  },
  {
    id: 'sp-3',
    title: 'Lofi Beats',
    subtitle: 'Classic mellow beats to zone out to',
    category: 'Lo-fi',
    kind: 'playlist',
    spotifyUri: 'spotify:playlist:37i9dQZF1DWWQRwui0ExPn',
    webUrl: 'https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn',
  },
  {
    id: 'sp-4',
    title: 'Warm Acoustic & Indie Drift',
    subtitle: 'Easy background songs with no study pressure',
    category: 'Focus-free background music',
    kind: 'playlist',
    spotifyUri: 'spotify:search:acoustic%20chill%20background',
    webUrl: 'https://open.spotify.com/search/acoustic%20chill%20background',
  },
  {
    id: 'sp-5',
    title: 'Chill Vibes',
    subtitle: 'Laid-back tracks for taking a breather',
    category: 'Chill playlists',
    kind: 'playlist',
    spotifyUri: 'spotify:playlist:37i9dQZF1DX889U0CL85jj',
    webUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX889U0CL85jj',
  },
  {
    id: 'sp-6',
    title: 'Ambient Relaxation',
    subtitle: 'Floating pads and slow textures',
    category: 'Ambient music',
    kind: 'playlist',
    spotifyUri: 'spotify:playlist:37i9dQZF1DX3Ogo9pFvBkY',
    webUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX3Ogo9pFvBkY',
  },
  {
    id: 'sp-7',
    title: 'Nature Sounds',
    subtitle: 'Forest wind, birds, and streams',
    category: 'Nature sounds',
    kind: 'playlist',
    spotifyUri: 'spotify:playlist:37i9dQZF1DX4PP3DA4J0N8',
    webUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX4PP3DA4J0N8',
  },
  {
    id: 'sp-8',
    title: 'Rain Sounds',
    subtitle: 'Steady rain for resting your eyes',
    category: 'Rain sounds',
    kind: 'playlist',
    spotifyUri: 'spotify:playlist:37i9dQZF1DX8ymLLtm6n0T',
    webUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX8ymLLtm6n0T',
  },
  {
    id: 'sp-9',
    title: 'Coffeehouse Ambience & Jazz',
    subtitle: 'Cozy café chatter with soft jazz',
    category: 'Café ambience',
    kind: 'playlist',
    spotifyUri: 'spotify:search:cafe%20ambience%20jazz',
    webUrl: 'https://open.spotify.com/search/cafe%20ambience%20jazz',
  },
  {
    id: 'sp-10',
    title: 'Deep Sleep & Night Drift',
    subtitle: 'Slow, quiet ambient tones for rest',
    category: 'Sleep and relaxation music',
    kind: 'playlist',
    spotifyUri: 'spotify:playlist:37i9dQZF1DWZd79rJ6a7lp',
    webUrl: 'https://open.spotify.com/playlist/37i9dQZF1DWZd79rJ6a7lp',
  },
]

export function parseSpotifyLink(rawUrl: string): {
  kind: 'track' | 'album' | 'playlist'
  spotifyUri: string
  webUrl: string
} | null {
  const trimmed = rawUrl.trim()
  if (!trimmed) return null

  const uriMatch = trimmed.match(/^spotify:(track|album|playlist):([a-zA-Z0-9]+)$/)
  if (uriMatch) {
    const kind = uriMatch[1] as 'track' | 'album' | 'playlist'
    const id = uriMatch[2]
    return {
      kind,
      spotifyUri: trimmed,
      webUrl: `https://open.spotify.com/${kind}/${id}`,
    }
  }

  const webMatch = trimmed.match(
    /open\.spotify\.com\/(?:intl-[a-z]+\/)?(track|album|playlist)\/([a-zA-Z0-9]+)/,
  )
  if (webMatch) {
    const kind = webMatch[1] as 'track' | 'album' | 'playlist'
    const id = webMatch[2]
    return {
      kind,
      spotifyUri: `spotify:${kind}:${id}`,
      webUrl: `https://open.spotify.com/${kind}/${id}`,
    }
  }

  return null
}

export const drawingPrompts = [
  'Draw a cozy rainy window with a warm mug on the sill.',
  'Sketch a tiny treehouse floating on a cloud.',
  'Draw a sleepy cat curled up inside a giant teacup.',
  'Create an abstract pattern using only circles and waves.',
  'Draw what your ideal quiet weekend morning looks like.',
  'Sketch a friendly little robot watering a plant.',
]

export const weirdFacts = [
  'Octopuses have three hearts, nine brains, and blue copper-based blood.',
  'Bananas are technically berries, while strawberries are not.',
  'Wombat poop is cube-shaped so it does not roll off rocks.',
  'A day on Venus is longer than a year on Venus.',
  'Sea otters hold hands while sleeping so they do not drift apart.',
  'Honey found in 3,000-year-old Egyptian tombs is still edible.',
  'Sharks existed before trees—by about 50 million years.',
  'Oxford University is older than the Aztec Empire.',
]

export const wouldYouRatherList = [
  ['Have a personal chef for life', 'Have a personal driver for life'],
  ['Be able to speak every human language', 'Be able to talk to animals'],
  ['Live in a cozy cabin in the mountains', 'Live in a glass house by the ocean'],
  ['Only listen to one favourite song forever', 'Never hear music again but watch any movie'],
  ['Have a pause button for time', 'Have a rewind button for 10 seconds'],
]

export const thisOrThatList = [
  ['Rainy afternoon indoors', 'Sunny breezy evening walk'],
  ['Hot chai / coffee', 'Iced matcha / cold brew'],
  ['Sci-fi mystery', 'Cozy slice-of-life'],
  ['Night owl', 'Early bird'],
  ['Paper books', 'Audiobooks'],
]

export const movieGuesses = [
  {
    clues: [
      'A clownfish crosses the ocean to find his son.',
      'Features a forgetful blue tang fish.',
      'P. Sherman, 42 Wallaby Way, Sydney.',
    ],
    answer: 'Finding Nemo',
  },
  {
    clues: [
      'A rat in Paris secretly dreams of becoming a chef.',
      'He controls a human cook by pulling his hair.',
      'Title is a pun on a classic French vegetable dish.',
    ],
    answer: 'Ratatouille',
  },
  {
    clues: [
      'A team enters people’s dreams to plant an idea.',
      'A spinning top is used as a totem.',
      'Directed by Christopher Nolan.',
    ],
    answer: 'Inception',
  },
  {
    clues: [
      'A girl wanders into a spirit world bathhouse.',
      'Her parents are turned into pigs at the start.',
      'Directed by Hayao Miyazaki.',
    ],
    answer: 'Spirited Away',
  },
]

export const characterGuesses = [
  {
    clues: [
      'Lives at 221B Baker Street.',
      'Famous for deductive reasoning and playing the violin.',
      'Best friend is Dr. John Watson.',
    ],
    answer: 'Sherlock Holmes',
  },
  {
    clues: [
      'A friendly neighbourhood superhero bitten by a radioactive spider.',
      'Real name is Peter Parker.',
      'Uncle Ben gave him a famous motto about responsibility.',
    ],
    answer: 'Spider-Man',
  },
  {
    clues: [
      'A small green Jedi Master.',
      'Speaks in reversed sentence order.',
      'Over 800 years old.',
    ],
    answer: 'Yoda',
  },
]

export const randomQuestions = [
  'If you could instantly master one completely useless party trick, what would it be?',
  'What is a small comfort meal that always makes a bad day slightly better?',
  'If your week had a movie genre, what would it be right now?',
  'What fictional world would you visit for a 3-day vacation (with zero danger)?',
]
