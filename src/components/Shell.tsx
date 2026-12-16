import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import type { ReactNode } from 'react'
import { isStaff, type Profile } from '@/lib/auth'
import { t } from '@/lib/i18n'
import { db } from '@/lib/supabase'

async function signOut() {
  'use server'
  await (await db()).auth.signOut()
  redirect('/login')
}

async function toggleLocale(formData: FormData) {
  'use server'
  const supabase = await db()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  await supabase.from('profiles').update({ locale: formData.get('locale') === 'eu' ? 'eu' : 'es' }).eq('id', user.id)
  revalidatePath('/', 'layout')
}

/** Marco común: menú según el rol y contenido. */
export async function Shell({ me, children }: { me: Profile; children: ReactNode }) {
  const path = (await headers()).get('x-pathname') ?? ''
  const L = t(me.locale)
  const links: [string, string][] =
    me.role === 'alumno'
      ? [['/hoy', L.hoy], ['/horario', L.horario], ['/calendario', L.calendario], ['/asignaturas', L.asignaturas], ['/convalidaciones', L.convalidaciones]]
      : me.role === 'profesor'
        ? [['/profesor', L.inicio], ['/profesor/eventos/nuevo', L.nuevoEvento], ['/calendario', L.calendario]]
        : isStaff(me.role)
          ? [['/admin', L.inicio], ['/admin/invitaciones', L.usuarios], ['/admin/usuarios', L.cuentas], ['/admin/estructura', L.estructura],
             ['/admin/horarios', L.horarios], ['/admin/calendario', L.calCentro], ['/admin/convalidaciones', L.convalidaciones],
             ['/admin/auditoria', L.auditoria]]
          : me.role === 'familia'
            ? [['/familia', L.familia], ['/calendario', L.calendario]]
            : []
  const { count } = await (await db()).from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null)
  links.push(['/avisos', count ? `${L.avisos} (${count})` : L.avisos])
  return (
    <div className="shell">
      <nav className="nav" aria-label="Menú principal">
        <div className="brand">ALMI <span>CAMPUS</span></div>
        {links.map(([href, label]) => (
          <a key={href} href={href} aria-current={path === href ? 'page' : undefined}>{label}</a>
        ))}
        <div className="spacer" />
        <form action={toggleLocale}>
          <input type="hidden" name="locale" value={me.locale === 'eu' ? 'es' : 'eu'} />
          <button type="submit">{L.idioma}</button>
        </form>
        <form action={signOut}><button type="submit">{L.salir} · {me.full_name.split(' ')[0]}</button></form>
      </nav>
      <main className="main">{children}</main>
    </div>
  )
}
