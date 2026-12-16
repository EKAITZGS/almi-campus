import { NextResponse, type NextRequest } from 'next/server'
import { db } from '@/lib/supabase'

/** Vuelta desde el correo de recuperación: cambia el código por una sesión. */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code')
  const next = request.nextUrl.searchParams.get('next') ?? '/'
  const safeNext = next.startsWith('/') && !next.startsWith('//') ? next : '/'
  if (code) {
    const { error } = await (await db()).auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(new URL(safeNext, request.url))
  }
  return NextResponse.redirect(new URL('/login?e=1', request.url))
}
