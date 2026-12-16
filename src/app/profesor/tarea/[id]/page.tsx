import { after } from 'next/server'
import { mailPendingNotifications } from '@/lib/notifyMail'
import { notFound, redirect } from 'next/navigation'
import { Flash } from '@/components/Flash'
import { requireRole } from '@/lib/auth'
import { dbError, fDateTime } from '@/lib/format'
import { db } from '@/lib/supabase'

async function grade(formData: FormData) {
  'use server'
  await requireRole('profesor')
  const task = String(formData.get('task'))
  const raw = String(formData.get('grade') ?? '').replace(',', '.')
  const { error } = await (await db()).from('submissions').update({
    grade: raw === '' ? null : Number(raw), feedback: String(formData.get('feedback') ?? '').trim() || null, updated_at: new Date().toISOString(),
  }).eq('id', String(formData.get('id')))
  if (!error) after(mailPendingNotifications)
  redirect(`/profesor/tarea/${task}?${error ? `e=${encodeURIComponent(dbError(error.message))}` : 'ok=Nota guardada.'}`)
}

export default async function Entregas({ params, searchParams }: PageProps<'/profesor/tarea/[id]'>) {
  await requireRole('profesor')
  const { id } = await params
  const sp = await searchParams
  const supabase = await db()
  const { data: task } = await supabase.from('tasks').select('id, title, due_at, points, group_subject_id').eq('id', id).single()
  if (!task) notFound()
  const [{ data: roster }, { data: subs }] = await Promise.all([
    supabase.rpc('class_roster', { gs: task.group_subject_id }),
    supabase.from('submissions').select('id, student_id, status, comment, storage_path, submitted_at, grade, feedback').eq('task_id', id),
  ])
  const byStudent = new Map((subs ?? []).map((s) => [s.student_id, s]))
  const files = new Map<string, string>()
  for (const s of subs ?? []) {
    if (s.storage_path) {
      const { data } = await supabase.storage.from('entregas').createSignedUrl(s.storage_path, 600)
      if (data) files.set(s.id, data.signedUrl)
    }
  }
  return (
    <>
      <a href={`/profesor/clase/${task.group_subject_id}`} className="small">← Volver a la clase</a>
      <h1>{task.title}</h1>
      <p className="muted">Límite {fDateTime(task.due_at)}{task.points ? ` · ${task.points} puntos` : ''}</p>
      <Flash ok={sp.ok} e={sp.e} />
      <table className="t">
        <thead><tr><th>Alumno/a</th><th>Entrega</th><th>Nota y comentario</th></tr></thead>
        <tbody>
          {((roster ?? []) as { student_id: string; full_name: string }[]).map((r) => {
            const s = byStudent.get(r.student_id)
            return (
              <tr key={r.student_id}>
                <td>{r.full_name}</td>
                <td>
                  {s?.status === 'entregada' ? <span className="chip ok">Entregada {s.submitted_at ? fDateTime(s.submitted_at) : ''}</span> : <span className="chip centro">Sin entregar</span>}
                  {s?.comment && <div className="small">{s.comment}</div>}
                  {s && files.has(s.id) && <div><a href={files.get(s.id)} target="_blank" rel="noreferrer">Descargar</a></div>}
                </td>
                <td>{s?.status === 'entregada' ? (
                  <form action={grade} className="row">
                    <input type="hidden" name="id" value={s.id} /><input type="hidden" name="task" value={id} />
                    <input name="grade" inputMode="decimal" defaultValue={s.grade ?? ''} aria-label="Nota" style={{ width: 80 }} />
                    <input name="feedback" defaultValue={s.feedback ?? ''} aria-label="Comentario" placeholder="Comentario" />
                    <button className="btn secondary" type="submit">Guardar</button>
                  </form>
                ) : '—'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </>
  )
}
