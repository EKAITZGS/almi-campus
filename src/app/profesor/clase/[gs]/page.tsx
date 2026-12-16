import { after } from 'next/server'
import { mailPendingNotifications } from '@/lib/notifyMail'
import { revalidatePath } from 'next/cache'
import { notFound, redirect } from 'next/navigation'
import { Flash } from '@/components/Flash'
import { requireRole } from '@/lib/auth'
import { myClasses } from '@/lib/classes'
import { dbError, fDate, fDateTime, madridToISO, todayISO } from '@/lib/format'
import { db } from '@/lib/supabase'

const STATUS = [['P', 'Presente'], ['A', 'Falta'], ['R', 'Retraso'], ['J', 'Justificada']] as const

async function saveAttendance(formData: FormData) {
  'use server'
  const me = await requireRole('profesor')
  const gs = String(formData.get('gs'))
  const date = String(formData.get('class_date'))
  const time = String(formData.get('starts_at'))
  const rows = [...formData.entries()].filter(([k]) => k.startsWith('st_')).map(([k, v]) => ({
    group_subject_id: gs, class_date: date, starts_at: time, student_id: k.slice(3), status: String(v), recorded_by: me.id,
    recorded_at: new Date().toISOString(),
  }))
  const { error } = await (await db()).from('attendance').upsert(rows, { onConflict: 'group_subject_id,class_date,starts_at,student_id' })
  redirect(`/profesor/clase/${gs}?d=${date}&t=${time}&${error ? `e=${encodeURIComponent(dbError(error.message))}` : 'ok=Lista guardada.'}#lista`)
}

async function addMaterial(formData: FormData) {
  'use server'
  const me = await requireRole('profesor')
  const gs = String(formData.get('gs'))
  const supabase = await db()
  const file = formData.get('file')
  const url = String(formData.get('url') ?? '').trim()
  let storage_path: string | null = null
  if (file instanceof File && file.size > 0) {
    if (file.size > 50 * 1024 * 1024) redirect(`/profesor/clase/${gs}?e=El archivo pasa de 50 MB.`)
    storage_path = `${gs}/${Date.now()}-${file.name.replace(/[^\w.-]/g, '_')}`
    const { error } = await supabase.storage.from('apuntes').upload(storage_path, file, { contentType: file.type })
    if (error) redirect(`/profesor/clase/${gs}?e=${encodeURIComponent(dbError(error.message))}`)
  } else if (!/^https:\/\//.test(url)) {
    redirect(`/profesor/clase/${gs}?e=Sube un archivo o pega un enlace https.`)
  }
  const { error } = await supabase.from('materials').insert({
    group_subject_id: gs, unit: String(formData.get('unit') ?? '').trim() || 'General', title: String(formData.get('title') ?? '').trim(),
    storage_path, url: storage_path ? null : url, created_by: me.id,
  })
  redirect(`/profesor/clase/${gs}?${error ? `e=${encodeURIComponent(dbError(error.message))}` : 'ok=Material publicado.'}`)
}

async function removeMaterial(formData: FormData) {
  'use server'
  await requireRole('profesor')
  const supabase = await db()
  const { data } = await supabase.from('materials').delete().eq('id', String(formData.get('id'))).select('storage_path').single()
  if (data?.storage_path) await supabase.storage.from('apuntes').remove([data.storage_path])
  revalidatePath(`/profesor/clase/${String(formData.get('gs'))}`)
}

async function addTask(formData: FormData) {
  'use server'
  const me = await requireRole('profesor')
  const gs = String(formData.get('gs'))
  const due = madridToISO(String(formData.get('due_at') ?? ''))
  if (!due) redirect(`/profesor/clase/${gs}?e=Pon la fecha límite.`)
  const { error } = await (await db()).from('tasks').insert({
    group_subject_id: gs, title: String(formData.get('title') ?? '').trim(), instructions: String(formData.get('instructions') ?? '').trim() || null,
    due_at: due, points: Number(formData.get('points')) || null, created_by: me.id,
  })
  redirect(`/profesor/clase/${gs}?${error ? `e=${encodeURIComponent(dbError(error.message))}` : 'ok=Tarea creada.'}`)
}

const TERMS = [['1', '1ª evaluación'], ['2', '2ª evaluación'], ['3', '3ª evaluación'], ['final', 'Final']] as const

async function saveGrades(formData: FormData) {
  'use server'
  const me = await requireRole('profesor')
  const gs = String(formData.get('gs'))
  const term = String(formData.get('term'))
  const published = formData.get('published') === 'on'
  const rows = [...formData.entries()].filter(([k, v]) => k.startsWith('g_') && String(v).trim() !== '').map(([k, v]) => ({
    group_subject_id: gs, student_id: k.slice(2), term, grade: Number(String(v).replace(',', '.')),
    comment: String(formData.get(`c_${k.slice(2)}`) ?? '').trim() || null, published, updated_by: me.id, updated_at: new Date().toISOString(),
  }))
  if (rows.some((r) => !(r.grade >= 0 && r.grade <= 10))) redirect(`/profesor/clase/${gs}?n=${term}&e=Las notas van de 0 a 10.#notas`)
  const { error } = await (await db()).from('term_grades').upsert(rows, { onConflict: 'group_subject_id,student_id,term' })
  if (published && !error) after(mailPendingNotifications)
  redirect(`/profesor/clase/${gs}?n=${term}&${error ? `e=${encodeURIComponent(dbError(error.message))}` : `ok=${published ? 'Notas publicadas.' : 'Notas guardadas sin publicar.'}`}#notas`)
}

async function reviewJustification(formData: FormData) {
  'use server'
  const me = await requireRole('profesor')
  const gs = String(formData.get('gs'))
  const status = formData.get('status') === 'aceptada' ? 'aceptada' : 'rechazada'
  const { error } = await (await db()).from('absence_justifications').update({ status, reviewed_by: me.id }).eq('id', String(formData.get('id')))
  if (!error) after(mailPendingNotifications)
  redirect(`/profesor/clase/${gs}?${error ? `e=${encodeURIComponent(dbError(error.message))}` : `ok=Justificación ${status}.`}#justificaciones`)
}

export default async function Clase({ params, searchParams }: PageProps<'/profesor/clase/[gs]'>) {
  const me = await requireRole('profesor')
  const { gs } = await params
  const sp = await searchParams
  const cls = (await myClasses({ teacherId: me.id })).find((c) => c.id === gs)
  if (!cls) notFound()
  const supabase = await db()
  const date = typeof sp.d === 'string' ? sp.d : todayISO()
  const time = typeof sp.t === 'string' ? sp.t : '08:00'
  const [{ data: roster }, { data: marks }, { data: materials }, { data: tasks }] = await Promise.all([
    supabase.rpc('class_roster', { gs }),
    supabase.from('attendance').select('student_id, status').eq('group_subject_id', gs).eq('class_date', date).eq('starts_at', time),
    supabase.from('materials').select('id, unit, title, storage_path, url, created_at').eq('group_subject_id', gs).order('unit').order('created_at'),
    supabase.from('tasks').select('id, title, due_at').eq('group_subject_id', gs).order('due_at', { ascending: false }),
  ])
  const term = typeof sp.n === 'string' && TERMS.some(([v]) => v === sp.n) ? sp.n : '1'
  const [{ data: grades }, { data: pending }] = await Promise.all([
    supabase.from('term_grades').select('student_id, grade, comment, published').eq('group_subject_id', gs).eq('term', term),
    supabase.from('absence_justifications').select('id, reason, student_id, document_path, att:attendance!inner(class_date, starts_at, status, group_subject_id)')
      .eq('status', 'pendiente').eq('att.group_subject_id', gs),
  ])
  const docs = new Map(await Promise.all((pending ?? []).filter((j) => j.document_path).map(async (j) =>
    [j.id, (await supabase.storage.from('justificantes').createSignedUrl(j.document_path!, 600)).data?.signedUrl] as const)))
  const grade = new Map((grades ?? []).map((g) => [g.student_id, g]))
  const mark = new Map((marks ?? []).map((m) => [m.student_id, m.status]))
  const students = (roster ?? []) as { student_id: string; full_name: string }[]
  return (
    <>
      <a href="/profesor" className="small">← Inicio</a>
      <h1>{cls.subject} · {cls.group}</h1>
      <Flash ok={sp.ok} e={sp.e} />

      <section className="card" id="lista">
        <h2>Pasar lista</h2>
        <form className="row" method="get">
          <label className="field">Día<input type="date" name="d" defaultValue={date} /></label>
          <label className="field">Hora de inicio<input type="time" name="t" defaultValue={time} /></label>
          <button className="btn secondary" type="submit">Cambiar</button>
        </form>
        {students.length ? (
          <form action={saveAttendance} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input type="hidden" name="gs" value={gs} /><input type="hidden" name="class_date" value={date} /><input type="hidden" name="starts_at" value={time} />
            <ul className="list">
              {students.map((s) => (
                <li key={s.student_id}>
                  <span style={{ flex: 1, minWidth: 160 }}>{s.full_name}</span>
                  <fieldset className="row" style={{ border: 0, padding: 0, margin: 0, gap: 4 }}>
                    <legend className="sr">{s.full_name}</legend>
                    {STATUS.map(([v, l]) => (
                      <label key={v} className="chip centro" style={{ minHeight: 36, display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
                        <input type="radio" name={`st_${s.student_id}`} value={v} defaultChecked={(mark.get(s.student_id) ?? 'P') === v} style={{ minHeight: 0 }} />{l}
                      </label>
                    ))}
                  </fieldset>
                </li>
              ))}
            </ul>
            <div><button className="btn" type="submit">Guardar lista</button></div>
            <p className="muted small">Solo aparecen quienes cursan la asignatura: el alumnado con ella convalidada no sale.</p>
          </form>
        ) : <p className="muted">No hay alumnado matriculado que curse esta asignatura.</p>}
      </section>

      <section className="card" id="justificaciones">
        <h2>Justificaciones pendientes</h2>
        {pending?.length ? (
          <ul className="list">{pending.map((j) => {
            // shortcut: el tipo del join no se genera (sin tipos de Supabase); si se generan, quitar el cast.
            const a = j.att as unknown as { class_date: string; starts_at: string }
            return (
              <li key={j.id} style={{ flexWrap: 'wrap' }}>
                <span style={{ flex: 1 }}><strong>{students.find((s) => s.student_id === j.student_id)?.full_name ?? 'Alumno'}</strong> · {fDate(a.class_date)} {a.starts_at.slice(0, 5)} · {j.reason}
                  {docs.get(j.id) && <> · <a href={docs.get(j.id)!} target="_blank" rel="noreferrer">Ver justificante</a></>}</span>
                <form action={reviewJustification} className="row">
                  <input type="hidden" name="id" value={j.id} /><input type="hidden" name="gs" value={gs} />
                  <button className="btn" name="status" value="aceptada" type="submit">Aceptar</button>
                  <button className="btn danger" name="status" value="rechazada" type="submit">Rechazar</button>
                </form>
              </li>
            )
          })}</ul>
        ) : <p className="muted">Ninguna.</p>}
      </section>

      <section className="card" id="notas">
        <h2>Notas por evaluación</h2>
        <form className="row" method="get">
          <label className="field">Evaluación
            <select name="n" defaultValue={term}>{TERMS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </label>
          <button className="btn secondary" type="submit">Cambiar</button>
        </form>
        {students.length ? (
          <form action={saveGrades} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input type="hidden" name="gs" value={gs} /><input type="hidden" name="term" value={term} />
            <ul className="list">{students.map((s) => (
              <li key={s.student_id} style={{ flexWrap: 'wrap' }}>
                <span style={{ flex: 1, minWidth: 160 }}>{s.full_name}</span>
                <label className="field" style={{ width: 90 }}><span className="sr">Nota de {s.full_name}</span>
                  <input name={`g_${s.student_id}`} inputMode="decimal" pattern="(10([.,]0+)?|[0-9]([.,][0-9]{1,2})?)" defaultValue={grade.get(s.student_id)?.grade ?? ''} placeholder="0–10" /></label>
                <label className="field" style={{ flex: 2, minWidth: 160 }}><span className="sr">Comentario para {s.full_name}</span>
                  <input name={`c_${s.student_id}`} defaultValue={grade.get(s.student_id)?.comment ?? ''} placeholder="Comentario (opcional)" /></label>
              </li>
            ))}</ul>
            <label className="row" style={{ gap: 8 }}>
              <input type="checkbox" name="published" defaultChecked={(grades ?? []).some((g) => g.published)} style={{ minHeight: 0 }} />
              Publicar (el alumnado y sus familias las verán y recibirán un aviso)
            </label>
            <div><button className="btn" type="submit">Guardar notas</button></div>
          </form>
        ) : <p className="muted">No hay alumnado que curse esta asignatura.</p>}
      </section>

      <section className="card">
        <h2>Apuntes y materiales</h2>
        <ul className="list">
          {(materials ?? []).map((m) => (
            <li key={m.id}>
              <span className="muted small" style={{ width: 120 }}>{m.unit}</span>
              <span style={{ flex: 1 }}>{m.title}</span>
              <span className="muted small">{fDate(m.created_at)}</span>
              <form action={removeMaterial}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="gs" value={gs} /><button className="btn danger" type="submit">Quitar</button></form>
            </li>
          ))}
        </ul>
        <form action={addMaterial} className="grid">
          <input type="hidden" name="gs" value={gs} />
          <label className="field">Unidad<input name="unit" placeholder="UT3 · Bucles" /></label>
          <label className="field">Título<input name="title" required /></label>
          <label className="field">Archivo<input name="file" type="file" /></label>
          <label className="field">o enlace<input name="url" type="url" placeholder="https://" /></label>
          <div style={{ alignSelf: 'end' }}><button className="btn" type="submit">Publicar</button></div>
        </form>
      </section>

      <section className="card">
        <h2>Tareas</h2>
        <ul className="list">
          {(tasks ?? []).map((t) => (
            <li key={t.id}><a href={`/profesor/tarea/${t.id}`} style={{ flex: 1 }}>{t.title}</a><span className="muted small">Límite {fDateTime(t.due_at)}</span></li>
          ))}
        </ul>
        <form action={addTask} className="grid">
          <input type="hidden" name="gs" value={gs} />
          <label className="field">Título<input name="title" required /></label>
          <label className="field">Fecha límite<input name="due_at" type="datetime-local" required /></label>
          <label className="field">Puntos<input name="points" type="number" min="0" step="0.5" /></label>
          <label className="field" style={{ gridColumn: '1 / -1' }}>Instrucciones<textarea name="instructions" rows={3} /></label>
          <div><button className="btn" type="submit">Crear tarea</button></div>
        </form>
      </section>
    </>
  )
}
