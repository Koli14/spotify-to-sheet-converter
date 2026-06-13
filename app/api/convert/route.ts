import {NextResponse} from 'next/server'
import {fetchPlaylistTracks, fetchTracksByIds, parseInput, type Track} from '@/lib/spotify'
import {formatArtistTitle, formatDuration, toTsv} from '@/lib/format'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type ConvertRequest = {input?: string}

export async function POST(req: Request) {
  let body: ConvertRequest
  try {
    body = (await req.json()) as ConvertRequest
  } catch {
    return NextResponse.json({error: 'Invalid JSON body.'}, {status: 400})
  }

  const input = (body.input ?? '').trim()
  if (!input) {
    return NextResponse.json({error: 'Input is required.'}, {status: 400})
  }

  try {
    const parsed = parseInput(input)
    const tracks: Track[] =
      parsed.kind === 'playlist'
        ? await fetchPlaylistTracks(parsed.id)
        : await fetchTracksByIds(parsed.ids)

    const rows = tracks.map((t) => ({
      artistTitle: formatArtistTitle(t),
      duration: formatDuration(t.durationMs),
    }))

    return NextResponse.json({
      count: tracks.length,
      rows,
      tsv: toTsv(tracks),
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    return NextResponse.json({error: message}, {status: 400})
  }
}
