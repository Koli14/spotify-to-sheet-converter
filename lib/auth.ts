import {cookies} from 'next/headers'
import {randomBytes} from 'node:crypto'

export const SPOTIFY_SCOPES = ['playlist-read-private', 'playlist-read-collaborative']

export const COOKIE = {
  accessToken: 'spotify_access_token',
  refreshToken: 'spotify_refresh_token',
  expiresAt: 'spotify_access_expires_at',
  userName: 'spotify_user_name',
  oauthState: 'spotify_oauth_state',
} as const

const ACCESS_TOKEN_SKEW_MS = 30_000 // refresh 30s before expiry

export function randomState(): string {
  return randomBytes(16).toString('hex')
}

export function getCredentials(): {clientId: string; clientSecret: string} {
  const clientId = process.env.SPOTIFY_CLIENT_ID
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET
  if (!clientId || !clientSecret) {
    throw new Error(
      'Missing SPOTIFY_CLIENT_ID or SPOTIFY_CLIENT_SECRET. See .env.example.',
    )
  }
  return {clientId, clientSecret}
}

export function resolveRedirectUri(reqUrl: string): string {
  if (process.env.SPOTIFY_REDIRECT_URI) return process.env.SPOTIFY_REDIRECT_URI
  const u = new URL(reqUrl)
  // Spotify rejects "localhost" for http; force 127.0.0.1.
  if (u.hostname === 'localhost') u.hostname = '127.0.0.1'
  return `${u.origin}/api/auth/spotify/callback`
}

type TokenResponse = {
  access_token: string
  token_type: string
  expires_in: number
  refresh_token?: string
  scope?: string
}

async function postToken(body: URLSearchParams): Promise<TokenResponse> {
  const {clientId, clientSecret} = getCredentials()
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64')
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
    cache: 'no-store',
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`Spotify token endpoint ${res.status}: ${text}`)
  }
  return (await res.json()) as TokenResponse
}

export async function exchangeCodeForTokens(
  code: string,
  redirectUri: string,
): Promise<TokenResponse> {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
  })
  return postToken(body)
}

export async function refreshTokens(refreshToken: string): Promise<TokenResponse> {
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
  })
  return postToken(body)
}

/**
 * Returns a valid Spotify user access token from cookies, refreshing if needed.
 * Returns null if the user is not logged in (no refresh token).
 * Mutates cookies on refresh.
 */
export async function getValidUserToken(): Promise<string | null> {
  const jar = await cookies()
  const access = jar.get(COOKIE.accessToken)?.value
  const expiresAtRaw = jar.get(COOKIE.expiresAt)?.value
  const refresh = jar.get(COOKIE.refreshToken)?.value

  const expiresAt = expiresAtRaw ? Number(expiresAtRaw) : 0
  const now = Date.now()

  if (access && expiresAt > now + ACCESS_TOKEN_SKEW_MS) {
    return access
  }
  if (!refresh) return null

  try {
    const refreshed = await refreshTokens(refresh)
    const newExpires = now + refreshed.expires_in * 1000
    jar.set(COOKIE.accessToken, refreshed.access_token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: refreshed.expires_in,
    })
    jar.set(COOKIE.expiresAt, String(newExpires), {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: refreshed.expires_in,
    })
    if (refreshed.refresh_token) {
      jar.set(COOKIE.refreshToken, refreshed.refresh_token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 60 * 60 * 24 * 90,
      })
    }
    return refreshed.access_token
  } catch (err) {
    console.error('[auth] refresh failed, clearing cookies:', err)
    clearAuthCookies(jar)
    return null
  }
}

type CookieJar = Awaited<ReturnType<typeof cookies>>

export function clearAuthCookies(jar: CookieJar): void {
  for (const name of [
    COOKIE.accessToken,
    COOKIE.refreshToken,
    COOKIE.expiresAt,
    COOKIE.userName,
  ]) {
    jar.delete(name)
  }
}

export async function getUserDisplayName(): Promise<string | null> {
  const jar = await cookies()
  return jar.get(COOKIE.userName)?.value ?? null
}
