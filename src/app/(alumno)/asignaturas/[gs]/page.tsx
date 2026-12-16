import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireRole } from '@/lib/auth'
import { myClasses } from '@/lib/classes'
import { fDate, fDateTime, KIND } from '@/lib/format'
import { db } from '@/lib/supabase'

export default async function Asignatura({ params }: PageProps<'/asignaturas/[gs]'>) {
  const me = await requireRole('alumno')
  const { gs } = await params
  const cls = (await myClasses()).find((c) => c.id === gs)
  if (!cls) notFound() // convalidada o ajena: RLS no la devuelve
  const supabase = await db()
  const [{ data: materials }, { data: tasks }, { data: events }, { data: subs }] = await Promise.all([
    supabase.from('materials').select('id, unit, title, storage_path, url, created_at').eq('group_subject_id', gs).order('unit').order('created_at'),
    supabase.from('tasks').select('id, title, due_at').eq('group_subject_id', gs).order('due_at'),
    supabase.from('academic_events').select('id, kind, title, starts_at, room').eq('group_subject_id', gs).gte('starts_at', new Date().toISOString()).order('starts_at'),
    supabase.from('submissions').select('task_id, status, grade').eq('student_id', me.id),
  ])
  const { data: absences } = await supabase.from('attendance').select('id, class_date, starts_at, status')
    .eq('group_subject_id', gs).eq('student_id', me.id).neq('status', 'P').order('class_date', { ascending: false })
  const sub = new Map((subs ?? []).map((s) => [s.task_id, s]))
  const links = await Promise.all((materials ?? []).map(async (m) =>
    m.storage_path ? (await supabase.storage.from('apuntes').createSignedUrl(m.storage_path, 3600)).data?.signedUrl ?? null : m.url))
  const units = [...new Set((materials ?? []).map((m) => m.unit))]
  return (
    <>
      <Link href="/asignaturas" className="small">← Asignaturas</Link>
      <h1>{cls.subject}</h1>
      <section className="card">
        <h2>Próximos exámenes</h2>
        {events?.length ? (
          <ul className="list">{events.map((e) => (
            <li key={e.id}><span className={`chip ${e.kind}`}>{KIND[e.kind]}</span><span style={{ flex: 1 }}>{e.title}</span><span className="muted small">{fDateTime(e.starts_at)}{e.room ? ` · Aula ${e.room}` : ''}</span></li>
          ))}</ul>
        ) : <p className="muted">Ninguno programado.</p>}
      </section>
      <section className="card">
        <h2>Tareas</h2>
        {tasks?.length ? (
          <ul className="list">{tasks.map((t) => {
            const s = sub.get(t.id)
            const late = new Date(t.due_at) < new Date()
            return (
              <li key={t.id}>
                <a href={`/tareas/${t.id}`} style={{ flex: 1 }}>{t.title}</a>
                {s?.grade != null ? <span className="chip ok">Nota {s.grade}</span>
                  : s?.status === 'entregada' ? <span className="chip ok">Entregada</span>
                  : late ? <span className="chip err">Cerrada</span> : <span className="chip warn">Pendiente</span>}
                <span className="muted small">{fDateTime(t.due_at)}</span>
              </li>
            )
          })}</ul>
        ) : <p className="muted">Sin tareas.</p>}
      </section>
      <section className="card">
        <h2>Faltas y retrasos</h2>
        {absences?.length ? (
          <ul className="list">{absences.map((a) => (
            <li key={a.id}><span style={{ flex: 1 }}>{fDate(a.class_date)} · {a.starts_at.slice(0, 5)}</span>
              <span className={`chip ${a.status === 'A' ? 'err' : a.status === 'J' ? 'ok' : 'warn'}`}>{{ A: 'Falta', R: 'Retraso', J: 'Justificada' }[a.status as 'A']}</span></li>
          ))}</ul>
        ) : <p className="muted">Ninguna.</p>}
      </section>
      <section className="card">
        <h2>Apuntes</h2>
        {units.length ? units.map((u) => (
          <div key={u}>
            <h3 className="small muted" style={{ margin: '8px 0 0' }}>{u}</h3>
            <ul className="list">{(materials ?? []).map((m, i) => m.unit === u && (
              <li key={m.id}>{links[i] ? <a href={links[i]!} target="_blank" rel="noreferrer" style={{ flex: 1 }}>{m.title}</a> : <span style={{ flex: 1 }}>{m.title}</span>}<span className="muted small">{fDate(m.created_at)}</span></li>
            ))}</ul>
          </div>
        )) : <p className="muted">Todavía no hay apuntes.</p>}
      </section>
    </>
  )
}
