export type Track = {
  id: string
  artists: string[]
  title: string
  durationMs: number
}

type SpotifyArtist = {name: string}
type SpotifyTrackObject = {
  id: string
  name: string
  artists: SpotifyArtist[]
  duration_ms: number
  is_local?: boolean
}
type SpotifyPlaylistItem = {
  // Spotify is mid-migration: items may have `track` (legacy) and/or `item` (new).
  track?: SpotifyTrackObject | null
  item?: SpotifyTrackObject | null
  is_local?: boolean
}
type SpotifyPlaylistTracksPage = {
  items: SpotifyPlaylistItem[]
  next: string | null
  total?: number
}
type SpotifyTracksResponse = {tracks: (SpotifyTrackObject | null)[]}

export type PlaylistFetchResult = {
  tracks: Track[]
  truncated: boolean
  total: number | null
}

let cachedToken: {value: string; expiresAt: number} | null = null

async function getAccessToken(): Promise<string> {
  const now = Date.now()
  if (cachedToken && cachedToken.expiresAt > now + 5_000) {
    return cachedToken.value
  }

  const clientId = process.env.SPOTIFY_CLIENT_ID
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET
  if (!clientId || !clientSecret) {
    throw new Error(
      'Missing SPOTIFY_CLIENT_ID or SPOTIFY_CLIENT_SECRET environment variables. See .env.example.',
    )
  }

  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64')
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
    cache: 'no-store',
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`Spotify token request failed (${res.status}): ${text}`)
  }

  const data = (await res.json()) as {access_token: string; expires_in: number}
  cachedToken = {
    value: data.access_token,
    expiresAt: now + data.expires_in * 1000,
  }
  return data.access_token
}

export type ParsedInput =
  | {kind: 'playlist'; id: string}
  | {kind: 'tracks'; ids: string[]}

const ID_RE = /^[A-Za-z0-9]{22}$/

function extractIdFromToken(token: string): {type: 'playlist' | 'track'; id: string} | null {
  const trimmed = token.trim()
  if (!trimmed) return null

  // URI form: spotify:playlist:ID or spotify:track:ID
  const uriMatch = trimmed.match(/^spotify:(playlist|track):([A-Za-z0-9]{22})$/)
  if (uriMatch) {
    return {type: uriMatch[1] as 'playlist' | 'track', id: uriMatch[2]}
  }

  // URL form: https://open.spotify.com/(playlist|track)/ID(?si=...)
  const urlMatch = trimmed.match(
    /^(?:https?:\/\/)?open\.spotify\.com\/(?:intl-[a-z]{2}\/)?(playlist|track)\/([A-Za-z0-9]{22})(?:[/?#].*)?$/,
  )
  if (urlMatch) {
    return {type: urlMatch[1] as 'playlist' | 'track', id: urlMatch[2]}
  }

  // Bare ID — ambiguous, treat as track only when explicit
  if (ID_RE.test(trimmed)) {
    return {type: 'track', id: trimmed}
  }

  return null
}

export function parseInput(raw: string): ParsedInput {
  const tokens = raw
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter(Boolean)

  if (tokens.length === 0) {
    throw new Error('Please provide a Spotify playlist URL or one or more track URLs.')
  }

  const parsed = tokens.map((t) => {
    const result = extractIdFromToken(t)
    if (!result) {
      throw new Error(`Not a recognized Spotify URL or ID: "${t}"`)
    }
    return result
  })

  const playlists = parsed.filter((p) => p.type === 'playlist')
  const tracks = parsed.filter((p) => p.type === 'track')

  if (playlists.length > 0 && tracks.length > 0) {
    throw new Error('Please provide either a playlist URL or track URLs, not a mix.')
  }
  if (playlists.length > 1) {
    throw new Error('Please provide only one playlist at a time.')
  }
  if (playlists.length === 1) {
    return {kind: 'playlist', id: playlists[0].id}
  }
  return {kind: 'tracks', ids: tracks.map((t) => t.id)}
}

function toTrack(t: SpotifyTrackObject): Track {
  return {
    id: t.id,
    artists: t.artists.map((a) => a.name),
    title: t.name,
    durationMs: t.duration_ms,
  }
}

async function spotifyGet<T>(url: string, token: string, _context?: string): Promise<T> {
  const maxRetries = 3
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {
      headers: {Authorization: `Bearer ${token}`},
      cache: 'no-store',
    })
    if (res.status === 429 && attempt < maxRetries) {
      const retryAfterHeader = res.headers.get('Retry-After')
      const retryAfterSec = Math.max(1, Number(retryAfterHeader ?? '1') || 1)
      // Exponential backoff layered on Retry-After: 1×, 2×, 4× the server hint.
      const waitMs = Math.min(retryAfterSec * 1000 * 2 ** attempt, 30_000)
      console.warn(`[spotify] 429 — waiting ${waitMs}ms (attempt ${attempt + 1}/${maxRetries})`)
      await new Promise((r) => setTimeout(r, waitMs))
      continue
    }
    if (!res.ok) {
      const text = await res.text()
      console.error(`[spotify] ${res.status} ${url} → ${text}`)
      throw new Error(`Spotify API ${res.status} — ${text}`)
    }
    return (await res.json()) as T
  }
}

// Use /v1/playlists/{id}/items — the non-deprecated successor to /tracks.
// Each playlist item has either `track` (legacy) or `item` (new schema) or both;
// read from whichever is present. No fields filter — response stays small enough.
export async function fetchPlaylistTracks(
  playlistId: string,
  userToken: string,
): Promise<PlaylistFetchResult> {
  let url:
    | string
    | null = `https://api.spotify.com/v1/playlists/${playlistId}/items?limit=100`

  const tracks: Track[] = []
  let total: number | null = null

  while (url) {
    const page: SpotifyPlaylistTracksPage = await spotifyGet(url, userToken, 'playlist')
    if (total === null && typeof page.total === 'number') total = page.total
    for (const item of page.items) {
      const trackData = item.track ?? item.item
      if (!trackData) continue
      if (item.is_local || trackData.is_local) continue
      tracks.push(toTrack(trackData))
    }
    url = page.next
  }

  return {tracks, truncated: false, total}
}

export async function fetchTracksByIds(ids: string[], userToken?: string): Promise<Track[]> {
  const token = userToken ?? (await getAccessToken())
  const tracks: Track[] = []
  // Spotify allows up to 50 IDs per request
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50)
    const url = `https://api.spotify.com/v1/tracks?ids=${chunk.join(',')}`
    const data: SpotifyTracksResponse = await spotifyGet(url, token)
    for (const t of data.tracks) {
      if (t) tracks.push(toTrack(t))
    }
  }
  return tracks
}
