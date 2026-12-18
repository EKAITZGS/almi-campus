import Link from 'next/link'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import type { ReactNode } from 'react'
import { Brand } from '@/components/Brand'
import { Icon } from '@/components/Icon'
import type { Profile } from '@/lib/auth'
import { t } from '@/lib/i18n'
import { currentItem, navFor } from '@/lib/nav'
import { db } from '@/lib/supabase'

export async function signOut() {
  'use server'
  await (await db()).auth.signOut()
  redirect('/login')
}

export async function toggleLocale(formData: FormData) {
  'use server'
  const supabase = await db()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  await supabase.from('profiles').update({ locale: formData.get('locale') === 'eu' ? 'eu' : 'es' }).eq('id', user.id)
  revalidatePath('/', 'layout')
}

const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()

/** Marco común: menú lateral por secciones (ordenador), cabecera y barra inferior (móvil). */
export async function Shell({ me, children }: { me: Profile; children: ReactNode }) {
  const path = (await headers()).get('x-pathname') ?? ''
  const L = t(me.locale)
  const groups = navFor(me.role, me.locale)
  const current = currentItem(groups, path)
  const supabase = await db()
  const [{ count }, { data: year }, { data: group }] = await Promise.all([
    supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null),
    supabase.from('academic_years').select('name').eq('is_current', true).maybeSingle(),
    me.role === 'alumno'
      ? supabase.from('enrollments').select('group:groups(name)').eq('student_id', me.id).limit(1).maybeSingle()
      : Promise.resolve({ data: null }),
  ])
  // shortcut: el tipo del join no se genera (sin tipos de Supabase); si se generan, quitar el cast.
  const groupName = (group?.group as unknown as { name: string } | null)?.name
  const tabs = groups.flatMap((g) => g.items).slice(0, 4)
  const bell = (
    <Link href="/avisos" className="icon-btn" aria-label={count ? `${L.avisos}: ${count} sin leer` : L.avisos}>
      <Icon name="bell" />{count ? <span className="dot" aria-hidden="true" /> : null}
    </Link>
  )
  return (
    <div className="app">
      <aside className="side" aria-label="Menú principal">
        <Brand />
        <div className="role-card">
          <span className="role-ico"><Icon name={me.role === 'alumno' ? 'grad' : me.role === 'familia' ? 'heart' : me.role === 'profesor' ? 'book' : 'layers'} /></span>
          <span><b>{L.rol[me.role]}</b><small>{groupName ?? me.full_name}</small></span>
        </div>
        <nav>
          {groups.map((g) => (
            <div key={g.label} className="nav-group">
              <div className="nav-label">{g.label}</div>
              {g.items.map((i) => (
                <Link key={i.href} href={i.href} aria-current={current?.href === i.href ? 'page' : undefined}>
                  <Icon name={i.icon} />{i.label}{i.href === '/avisos' && count ? <span className="count">{count}</span> : null}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="side-foot">
          <form action={toggleLocale}>
            <input type="hidden" name="locale" value={me.locale === 'eu' ? 'es' : 'eu'} />
            <button type="submit"><Icon name="globe" />{L.idioma}</button>
          </form>
          <form action={signOut}><button type="submit"><Icon name="logout" />{L.salir}</button></form>
          {year && <small className="muted">Curso {year.name}</small>}
        </div>
      </aside>

      <div className="content">
        <header className="top">
          <div className="top-brand"><Brand /></div>
          <ol className="crumbs" aria-label="Estás en">
            <li>Campus</li><li>{L.rol[me.role]}</li>{current && <li aria-current="page">{current.label}</li>}
          </ol>
          <div className="top-right">
            {bell}
            <div className="who"><span className="avatar" aria-hidden="true">{initials(me.full_name)}</span>
              <span className="who-text"><b>{me.full_name}</b><small>{L.rol[me.role]}</small></span></div>
          </div>
        </header>
        <main className="main" id="contenido">{children}</main>
      </div>

      <nav className="tabs" aria-label="Menú">
        {tabs.map((i) => (
          <Link key={i.href} href={i.href} aria-current={current?.href === i.href ? 'page' : undefined}><Icon name={i.icon} /><span>{i.label}</span></Link>
        ))}
        <Link href="/mas" aria-current={path === '/mas' ? 'page' : undefined}><Icon name="menu" /><span>{L.mas}</span></Link>
      </nav>
    </div>
  )
}
