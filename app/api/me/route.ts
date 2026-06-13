import {NextResponse} from 'next/server'
import {getUserDisplayName, getValidUserToken} from '@/lib/auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const token = await getValidUserToken()
  const displayName = await getUserDisplayName()
  return NextResponse.json({
    loggedIn: token !== null,
    displayName: token !== null ? displayName : null,
  })
}
