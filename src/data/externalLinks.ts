// Helpers for links that open outside the app. A browser app cannot choose which
// browser opens (links use the system default browser) and cannot verify that a
// link is reachable, so these helpers only validate the URL shape.

export type ParsedYouTube = {
  kind: 'video' | 'playlist'
  id: string
  url: string
}

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/
const PLAYLIST_ID = /^[A-Za-z0-9_-]{10,64}$/

/** Accepts watch, youtu.be, shorts, embed and playlist URLs. Returns a clean canonical URL. */
export function parseYouTubeUrl(raw: string): ParsedYouTube | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`)
  } catch {
    return null
  }

  const host = url.hostname.replace(/^www\.|^m\./, '').toLowerCase()

  if (host === 'youtu.be') {
    const id = url.pathname.slice(1).split('/')[0]
    return VIDEO_ID.test(id)
      ? { kind: 'video', id, url: `https://www.youtube.com/watch?v=${id}` }
      : null
  }

  if (host !== 'youtube.com' && host !== 'music.youtube.com') return null

  if (url.pathname === '/watch') {
    const id = url.searchParams.get('v') ?? ''
    return VIDEO_ID.test(id)
      ? { kind: 'video', id, url: `https://www.youtube.com/watch?v=${id}` }
      : null
  }

  const pathMatch = url.pathname.match(/^\/(shorts|embed|live)\/([A-Za-z0-9_-]{11})/)
  if (pathMatch) {
    const id = pathMatch[2]
    return { kind: 'video', id, url: `https://www.youtube.com/watch?v=${id}` }
  }

  if (url.pathname === '/playlist') {
    const id = url.searchParams.get('list') ?? ''
    return PLAYLIST_ID.test(id)
      ? { kind: 'playlist', id, url: `https://www.youtube.com/playlist?list=${id}` }
      : null
  }

  return null
}

/** Thumbnail from YouTube's public image host (no API key). Only meaningful for exact video IDs. */
export function youtubeThumbnail(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
}

export function isHttpsUrl(raw: string): boolean {
  try {
    return new URL(raw).protocol === 'https:'
  } catch {
    return false
  }
}
