import Link from 'next/link'
import { revalidatePath } from 'next/cache'
import { requireRole } from '@/lib/auth'
import { fDateTime } from '@/lib/format'
import { db } from '@/lib/supabase'

async function markAllRead() {
  'use server'
  const me = await requireRole()
  await (await db()).from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', me.id).is('read_at', null)
  revalidatePath('/', 'layout')
}

export default async function Avisos() {
  await requireRole()
  const { data } = await (await db()).from('notifications').select('id, title, link, read_at, created_at')
    .order('created_at', { ascending: false }).limit(100)
  return (
    <>
      <h1>Avisos</h1>
      <section className="card">
        {data?.length ? (
          <>
            <ul className="list">{data.map((n) => (
              <li key={n.id}>
                <span style={{ flex: 1, fontWeight: n.read_at ? 400 : 700 }}>
                  {n.link ? <Link href={n.link}>{n.title}</Link> : n.title}
                </span>
                <span className="muted small">{fDateTime(n.created_at)}</span>
              </li>
            ))}</ul>
            <form action={markAllRead}><button className="btn secondary" type="submit">Marcar todo como leído</button></form>
          </>
        ) : <p className="muted">No tienes avisos.</p>}
      </section>
    </>
  )
}
