import { after } from 'next/server'
import { mailPendingNotifications } from '@/lib/notifyMail'
import { redirect } from 'next/navigation'
import { Flash } from '@/components/Flash'
import { requireRole } from '@/lib/auth'
import { myClasses } from '@/lib/classes'
import { dbError, KIND, madridToISO } from '@/lib/format'
import { db } from '@/lib/supabase'

const KINDS = ['examen', 'recuperacion', 'parcial', 'entrega', 'practica'] as const

async function createEvent(formData: FormData) {
  'use server'
  const me = await requireRole('profesor')
  const gs = String(formData.get('gs') ?? '')
  const back = (e: string) => redirect(`/profesor/eventos/nuevo?gs=${gs}&e=${encodeURIComponent(e)}`)
  const date = String(formData.get('date') ?? '')
  const starts = madridToISO(`${date}T${formData.get('start') || '08:00'}`)
  const ends = formData.get('end') ? madridToISO(`${date}T${formData.get('end')}`) : null
  const title = String(formData.get('title') ?? '').trim()
  const kind = String(formData.get('kind'))
  if (!gs || !starts || !title || !KINDS.includes(kind as (typeof KINDS)[number])) back('Rellena asignatura, tipo, título y fecha.')
  const targets = formData.getAll('target').map(String)
  if (kind === 'recuperacion' && !targets.length) back('Una recuperación es para alumnos concretos: márcalos.')
  const supabase = await db()
  const { data: ev, error } = await supabase.from('academic_events').insert({
    group_subject_id: gs, kind, title, starts_at: starts, ends_at: ends,
    room: String(formData.get('room') ?? '').trim() || null, description: String(formData.get('description') ?? '').trim() || null,
    created_by: me.id,
  }).select('id').single()
  if (error) back(dbError(error.message))
  if (targets.length) {
    const { error: tErr } = await supabase.from('academic_event_targets').insert(targets.map((student_id) => ({ event_id: ev!.id, student_id })))
    if (tErr) {
      await supabase.from('academic_events').delete().eq('id', ev!.id) // sin destinatarios válidos no queda a medias
      back(dbError(tErr.message))
    }
  }
  await supabase.rpc('notify_event', { e: ev!.id })
  after(mailPendingNotifications) // si el aviso falla, el evento ya está creado y visible
  redirect('/profesor?ok=Evento creado y avisado.')
}

export default async function NuevoEvento({ searchParams }: PageProps<'/profesor/eventos/nuevo'>) {
  const me = await requireRole('profesor')
  const sp = await searchParams
  const classes = await myClasses({ teacherId: me.id })
  const gs = typeof sp.gs === 'string' && classes.some((c) => c.id === sp.gs) ? sp.gs : classes[0]?.id
  const { data: roster } = gs ? await (await db()).rpc('class_roster', { gs }) : { data: [] }
  return (
    <>
      <h1>Nuevo examen, entrega o recuperación</h1>
      <Flash e={sp.e} />
      {!classes.length ? <p className="muted">Todavía no tienes asignaturas asignadas.</p> : (
        <>
          <form method="get" className="row">
            <label className="field">Asignatura y grupo
              <select name="gs" defaultValue={gs}>{classes.map((c) => <option key={c.id} value={c.id}>{c.subject} · {c.group}</option>)}</select>
            </label>
            <button className="btn secondary" type="submit">Elegir</button>
          </form>
          <form action={createEvent} className="card">
            <input type="hidden" name="gs" value={gs} />
            <div className="grid">
              <label className="field">Tipo<select name="kind">{KINDS.map((k) => <option key={k} value={k}>{KIND[k]}</option>)}</select></label>
              <label className="field">Título<input name="title" required placeholder="Examen UT3" /></label>
              <label className="field">Día<input name="date" type="date" required /></label>
              <label className="field">Empieza<input name="start" type="time" defaultValue="08:00" /></label>
              <label className="field">Termina<input name="end" type="time" /></label>
              <label className="field">Aula<input name="room" /></label>
            </div>
            <label className="field">Descripción<textarea name="description" rows={3} /></label>
            <fieldset className="card" style={{ background: 'var(--bg)' }}>
              <legend><b>¿Para quién?</b></legend>
              <p className="muted small">Sin marcar a nadie, lo ve todo el grupo que cursa la asignatura. Para una recuperación, marca solo a quien la tiene.</p>
              <div className="grid">
                {((roster ?? []) as { student_id: string; full_name: string }[]).map((s) => (
                  <label key={s.student_id} className="row small"><input type="checkbox" name="target" value={s.student_id} style={{ minHeight: 0 }} />{s.full_name}</label>
                ))}
              </div>
            </fieldset>
            <div><button className="btn" type="submit">Crear evento</button></div>
          </form>
        </>
      )}
    </>
  )
}
