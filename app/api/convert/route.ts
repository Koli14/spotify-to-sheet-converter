import {NextResponse} from 'next/server'
import {fetchPlaylistTracks, fetchTracksByIds, parseInput, type Track} from '@/lib/spotify'
import {formatArtistTitle, formatDuration, toTsv, trackUrl} from '@/lib/format'
import {getValidUserToken} from '@/lib/auth'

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
    const userToken = await getValidUserToken()

    let tracks: Track[]
    let warning: string | null = null
    let playlistId: string | null = null
    if (parsed.kind === 'playlist') {
      if (!userToken) {
        return NextResponse.json(
          {
            error:
              'Reading playlist contents requires a Spotify login. Click "Log in with Spotify" and try again — or paste the individual track URLs.',
            needsLogin: true,
          },
          {status: 401},
        )
      }
      playlistId = parsed.id
      const result = await fetchPlaylistTracks(parsed.id, userToken)
      tracks = result.tracks
      if (result.truncated && result.total !== null) {
        warning = `Got the first ${tracks.length} of ${result.total} tracks — Spotify’s pagination endpoint is blocked for this app. For the rest, paste their URLs directly.`
      } else if (result.truncated) {
        warning = `Got the first ${tracks.length} tracks — pagination is blocked for this app. For the rest, paste their URLs directly.`
      }
    } else {
      tracks = await fetchTracksByIds(parsed.ids, userToken ?? undefined)
    }

    const rows = tracks.map((t) => ({
      artistTitle: formatArtistTitle(t),
      url: trackUrl(t, playlistId),
      duration: formatDuration(t.durationMs),
    }))

    return NextResponse.json({
      count: tracks.length,
      rows,
      tsv: toTsv(tracks, playlistId),
      warning,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    return NextResponse.json({error: message}, {status: 400})
  }
}
