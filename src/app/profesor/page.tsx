import { Flash } from '@/components/Flash'
import { requireRole } from '@/lib/auth'
import { myClasses, publishedSlots } from '@/lib/classes'
import { fDateTime, fLong, greeting, hm, isoWeekday, KIND } from '@/lib/format'
import { db } from '@/lib/supabase'
import { redirect } from 'next/navigation'

async function cancelEvent(formData: FormData) {
  'use server'
  await requireRole('profesor')
  // RLS: solo borra eventos de asignaturas que imparte quien lo pide.
  const { error } = await (await db()).from('academic_events').delete().eq('id', String(formData.get('id')))
  redirect(error ? '/profesor?e=No se pudo cancelar.' : '/profesor?ok=Evento cancelado.')
}

export default async function PanelProfesor({ searchParams }: PageProps<'/profesor'>) {
  const sp = await searchParams
  const me = await requireRole('profesor')
  const classes = await myClasses({ teacherId: me.id })
  const byId = new Map(classes.map((c) => [c.id, c]))
  const today = (await publishedSlots(classes.map((c) => c.id))).filter((s) => s.weekday === isoWeekday())
  const { data: events } = classes.length
    ? await (await db()).from('academic_events').select('id, kind, title, starts_at, group_subject_id')
      .in('group_subject_id', classes.map((c) => c.id)).gte('starts_at', new Date().toISOString()).order('starts_at').limit(10)
    : { data: [] }
  return (
    <>
      <div className="page-head">
        <div><h1>{greeting()}, {me.full_name.split(' ')[0]}</h1><p className="sub">{fLong()}</p></div>
        <a className="btn" href="/profesor/eventos/nuevo">Nuevo evento</a>
      </div>
      <Flash ok={sp.ok} e={sp.e} />
      <section className="card">
        <h2>Clases de hoy</h2>
        {today.length ? (
          <ul className="list">
            {today.map((s) => {
              const c = byId.get(s.group_subject_id)!
              return (
                <li key={s.id}>
                  <b style={{ width: 110 }}>{hm(s.starts_at)}–{hm(s.ends_at)}</b>
                  <span style={{ flex: 1 }}>{c.subject} · {c.group}{s.room ? ` · Aula ${s.room}` : ''}</span>
                  <a className="btn" href={`/profesor/clase/${c.id}#lista`}>Pasar lista</a>
                </li>
              )
            })}
          </ul>
        ) : <p className="muted">Hoy no tienes clases en un horario publicado.</p>}
      </section>
      <section className="card">
        <h2>Mis grupos</h2>
        {classes.length ? (
          <ul className="list">
            {classes.map((c) => <li key={c.id}><a href={`/profesor/clase/${c.id}`} style={{ flex: 1 }}>{c.subject} · {c.group}</a></li>)}
          </ul>
        ) : <p className="muted">Administración todavía no te ha asignado asignaturas.</p>}
      </section>
      <section className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}><h2>Próximos exámenes y entregas</h2><a className="btn secondary" href="/profesor/eventos/nuevo">Nuevo evento</a></div>
        {events?.length ? (
          <ul className="list">
            {events.map((e) => (
              <li key={e.id}><span className={`chip ${e.kind}`}>{KIND[e.kind]}</span><span style={{ flex: 1 }}>{e.title} · {byId.get(e.group_subject_id)?.group}</span><span className="muted small">{fDateTime(e.starts_at)}</span>
                <form action={cancelEvent}><input type="hidden" name="id" value={e.id} /><button className="btn danger" type="submit">Cancelar</button></form></li>
            ))}
          </ul>
        ) : <p className="muted">Nada programado.</p>}
      </section>
    </>
  )
}
