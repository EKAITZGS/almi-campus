import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

const PUBLIC = ['/login', '/activar', '/recuperar', '/auth', '/manifest.webmanifest', '/sw.js', '/offline.html']

/** Refresca la sesión y envía al login a quien no la tenga. Los permisos reales los aplica la base de datos. */
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname
  request.headers.set('x-pathname', path) // para marcar la sección activa del menú
  let response = NextResponse.next({ request })
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value)
        response = NextResponse.next({ request })
        for (const { name, value, options } of list) response.cookies.set(name, value, options)
      },
    },
  })
  const { data: { user } } = await supabase.auth.getUser()
  if (!user && !PUBLIC.some((p) => path === p || path.startsWith(p + '/'))) {
    return NextResponse.redirect(new URL('/login', request.url))
  }
  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|svg|ico)$).*)'],
}
