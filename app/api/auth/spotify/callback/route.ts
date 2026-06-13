import {cookies} from 'next/headers'
import {NextResponse} from 'next/server'
import {COOKIE, exchangeCodeForTokens, resolveRedirectUri} from '@/lib/auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const url = new URL(req.url)
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')
  const error = url.searchParams.get('error')
  const home = new URL('/', url).toString()

  if (error) {
    return NextResponse.redirect(`${home}?auth_error=${encodeURIComponent(error)}`)
  }
  if (!code || !state) {
    return NextResponse.redirect(`${home}?auth_error=missing_code_or_state`)
  }

  // Verify CSRF state against the cookie set during /login.
  const jar = await cookies()
  const cookieState = jar.get(COOKIE.oauthState)?.value
  console.log('[auth/callback] state from query:', state)
  console.log('[auth/callback] state from cookie:', cookieState ?? '(missing)')
  console.log(
    '[auth/callback] all cookie names:',
    jar.getAll().map((c) => c.name),
  )
  if (!cookieState || cookieState !== state) {
    return NextResponse.redirect(`${home}?auth_error=state_mismatch`)
  }

  try {
    const redirectUri = resolveRedirectUri(req.url)
    const tokens = await exchangeCodeForTokens(code, redirectUri)

    // Fetch the user's display name so we can show "Logged in as X".
    let displayName: string | null = null
    try {
      const meRes = await fetch('https://api.spotify.com/v1/me', {
        headers: {Authorization: `Bearer ${tokens.access_token}`},
        cache: 'no-store',
      })
      if (meRes.ok) {
        const me = (await meRes.json()) as {display_name?: string; id?: string}
        displayName = me.display_name ?? me.id ?? null
      }
    } catch {
      // Non-fatal; we just won't show a name.
    }

    const expiresAtMs = Date.now() + tokens.expires_in * 1000
    const secure = process.env.NODE_ENV === 'production'
    jar.set(COOKIE.accessToken, tokens.access_token, {
      httpOnly: true,
      sameSite: 'lax',
      secure,
      path: '/',
      maxAge: tokens.expires_in,
    })
    jar.set(COOKIE.expiresAt, String(expiresAtMs), {
      httpOnly: true,
      sameSite: 'lax',
      secure,
      path: '/',
      maxAge: tokens.expires_in,
    })
    if (tokens.refresh_token) {
      jar.set(COOKIE.refreshToken, tokens.refresh_token, {
        httpOnly: true,
        sameSite: 'lax',
        secure,
        path: '/',
        maxAge: 60 * 60 * 24 * 90,
      })
    }
    if (displayName) {
      jar.set(COOKIE.userName, displayName, {
        httpOnly: false,
        sameSite: 'lax',
        secure,
        path: '/',
        maxAge: 60 * 60 * 24 * 90,
      })
    }
    jar.delete(COOKIE.oauthState)
    return NextResponse.redirect(home)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    return NextResponse.redirect(`${home}?auth_error=${encodeURIComponent(message)}`)
  }
}
