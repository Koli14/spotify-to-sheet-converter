import {cookies} from 'next/headers'
import {NextResponse} from 'next/server'
import {
  COOKIE,
  SPOTIFY_SCOPES,
  getCredentials,
  randomState,
  resolveRedirectUri,
} from '@/lib/auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    const {clientId} = getCredentials()
    const redirectUri = resolveRedirectUri(req.url)
    const state = randomState()
    console.log('[auth/login] generated state:', state, 'redirect_uri:', redirectUri)

    const params = new URLSearchParams({
      client_id: clientId,
      response_type: 'code',
      redirect_uri: redirectUri,
      scope: SPOTIFY_SCOPES.join(' '),
      state,
      show_dialog: 'false',
    })

    const jar = await cookies()
    jar.set(COOKIE.oauthState, state, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 600, // 10 minutes
    })
    return NextResponse.redirect(`https://accounts.spotify.com/authorize?${params}`)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    return NextResponse.json({error: message}, {status: 500})
  }
}
