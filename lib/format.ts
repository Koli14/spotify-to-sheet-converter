import type {Track} from './spotify'

export function formatDuration(ms: number): string {
  const totalSeconds = Math.round(ms / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

export function formatArtistTitle(track: Track): string {
  return `${track.artists.join(', ')} - ${track.title}`
}

export function trackUrl(track: Track, playlistId: string | null): string {
  if (playlistId) {
    // Open the playlist with the track highlighted (Spotify's deep-link form).
    return `https://open.spotify.com/playlist/${playlistId}?highlight=${encodeURIComponent(
      `spotify:track:${track.id}`,
    )}`
  }
  return `https://open.spotify.com/track/${track.id}`
}

// Escape a string for embedding inside a Sheets/Excel HYPERLINK formula:
// quotes are doubled. Tabs/newlines would break the TSV row layout — replace.
function escapeForFormula(s: string): string {
  return s.replace(/[\t\r\n]+/g, ' ').replace(/"/g, '""')
}

export function hyperlinkFormula(url: string, displayText: string): string {
  return `=HYPERLINK("${escapeForFormula(url)}","${escapeForFormula(displayText)}")`
}

// TSV: tab-separated, newline-separated. Google Sheets / Excel paste this
// directly into separate columns + rows, and parse the =HYPERLINK formula
// in column 1 as a clickable link.
export function toTsv(tracks: Track[], playlistId: string | null): string {
  return tracks
    .map((t) => {
      const col1 = hyperlinkFormula(trackUrl(t, playlistId), formatArtistTitle(t))
      const col2 = formatDuration(t.durationMs)
      return `${col1}\t${col2}`
    })
    .join('\n')
}
