import type {Track} from './spotify'

export function formatDuration(ms: number): string {
  const totalSeconds = Math.round(ms / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

export function formatArtistTitle(track: Track): string {
  const artists = track.artists.join(', ')
  return `${artists} - ${track.title}`
}

// Tab-separated values, newline-separated rows.
// Google Sheets / Excel pastes this directly into separate columns + rows.
// Sanitize internal tabs and newlines so they don't break the layout.
export function toTsv(tracks: Track[]): string {
  return tracks
    .map((t) => {
      const col1 = formatArtistTitle(t).replace(/[\t\r\n]+/g, ' ')
      const col2 = formatDuration(t.durationMs)
      return `${col1}\t${col2}`
    })
    .join('\n')
}
