import {cookies} from 'next/headers'
import {NextResponse} from 'next/server'
import {COOKIE} from '@/lib/auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST() {
  const jar = await cookies()
  for (const name of [
    COOKIE.accessToken,
    COOKIE.refreshToken,
    COOKIE.expiresAt,
    COOKIE.userName,
  ]) {
    jar.delete(name)
  }
  return NextResponse.json({ok: true})
}
