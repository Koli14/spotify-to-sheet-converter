export type Track = {
  artists: string[]
  title: string
  durationMs: number
}

type SpotifyArtist = {name: string}
type SpotifyTrackObject = {
  name: string
  artists: SpotifyArtist[]
  duration_ms: number
  is_local?: boolean
}
type SpotifyPlaylistItem = {track: SpotifyTrackObject | null}
type SpotifyPlaylistTracksResponse = {
  items: SpotifyPlaylistItem[]
  next: string | null
}
type SpotifyTracksResponse = {tracks: (SpotifyTrackObject | null)[]}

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
    artists: t.artists.map((a) => a.name),
    title: t.name,
    durationMs: t.duration_ms,
  }
}

async function spotifyGet<T>(url: string, token: string): Promise<T> {
  const res = await fetch(url, {
    headers: {Authorization: `Bearer ${token}`},
    cache: 'no-store',
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`Spotify API error (${res.status}): ${text}`)
  }
  return (await res.json()) as T
}

export async function fetchPlaylistTracks(playlistId: string): Promise<Track[]> {
  const token = await getAccessToken()
  const tracks: Track[] = []
  const fields = 'items(track(name,duration_ms,is_local,artists(name))),next'
  let url:
    | string
    | null = `https://api.spotify.com/v1/playlists/${playlistId}/tracks?fields=${encodeURIComponent(
    fields,
  )}&limit=100`

  while (url) {
    const page: SpotifyPlaylistTracksResponse = await spotifyGet(url, token)
    for (const item of page.items) {
      if (!item.track || item.track.is_local) continue
      tracks.push(toTrack(item.track))
    }
    url = page.next
  }
  return tracks
}

export async function fetchTracksByIds(ids: string[]): Promise<Track[]> {
  const token = await getAccessToken()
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
