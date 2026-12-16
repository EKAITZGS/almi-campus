import { notFound, redirect } from 'next/navigation'
import { Flash } from '@/components/Flash'
import { requireRole } from '@/lib/auth'
import { dbError, fDateTime } from '@/lib/format'
import { db } from '@/lib/supabase'

async function submit(formData: FormData) {
  'use server'
  const me = await requireRole('alumno')
  const task = String(formData.get('task'))
  const back = (q: string) => redirect(`/tareas/${task}?${q}`)
  const supabase = await db()
  const file = formData.get('file')
  let storage_path: string | undefined
  if (file instanceof File && file.size > 0) {
    if (file.size > 25 * 1024 * 1024) back('e=El archivo pasa de 25 MB.')
    storage_path = `${task}/${me.id}/${Date.now()}-${file.name.replace(/[^\w.-]/g, '_')}`
    // La base de datos rechaza subir fuera de plazo o a una tarea que no te toca.
    const { error } = await supabase.storage.from('entregas').upload(storage_path, file, { contentType: file.type })
    if (error) back(`e=${encodeURIComponent(dbError(error.message))}`)
  }
  const { error } = await supabase.from('submissions').upsert({
    task_id: task, student_id: me.id, status: 'entregada', comment: String(formData.get('comment') ?? '').trim() || null,
    submitted_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...(storage_path ? { storage_path } : {}),
  }, { onConflict: 'task_id,student_id' })
  back(error ? `e=${encodeURIComponent(dbError(error.message))}` : 'ok=Entrega enviada.')
}

export default async function Tarea({ params, searchParams }: PageProps<'/tareas/[id]'>) {
  const me = await requireRole('alumno')
  const { id } = await params
  const sp = await searchParams
  const supabase = await db()
  const { data: task } = await supabase.from('tasks').select('id, title, instructions, due_at, points, group_subject_id').eq('id', id).single()
  if (!task) notFound()
  const { data: sub } = await supabase.from('submissions').select('status, comment, storage_path, submitted_at, grade, feedback').eq('task_id', id).eq('student_id', me.id).maybeSingle()
  const open = new Date(task.due_at) > new Date()
  const file = sub?.storage_path ? (await supabase.storage.from('entregas').createSignedUrl(sub.storage_path, 600)).data?.signedUrl : null
  return (
    <>
      <a href={`/asignaturas/${task.group_subject_id}`} className="small">← Volver a la asignatura</a>
      <h1>{task.title}</h1>
      <p className="muted">Fecha límite: {fDateTime(task.due_at)}{task.points ? ` · ${task.points} puntos` : ''}</p>
      <Flash ok={sp.ok} e={sp.e} />
      {task.instructions && <section className="card"><h2>Instrucciones</h2><p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{task.instructions}</p></section>}
      {sub?.grade != null && (
        <section className="card"><h2>Nota: {sub.grade}{task.points ? ` / ${task.points}` : ''}</h2>{sub.feedback && <p style={{ margin: 0 }}>{sub.feedback}</p>}</section>
      )}
      <section className="card">
        <h2>Tu entrega</h2>
        {sub?.status === 'entregada' && <p className="success">Entregada el {fDateTime(sub.submitted_at!)}{file && <> · <a href={file} target="_blank" rel="noreferrer">ver archivo</a></>}</p>}
        {open ? (
          <form action={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input type="hidden" name="task" value={id} />
            <label className="field">Archivo<input name="file" type="file" /></label>
            <label className="field">Comentario<textarea name="comment" rows={3} defaultValue={sub?.comment ?? ''} /></label>
            <div><button className="btn" type="submit">{sub?.status === 'entregada' ? 'Volver a entregar' : 'Entregar'}</button></div>
            <p className="muted small">Puedes cambiar tu entrega hasta la fecha límite.</p>
          </form>
        ) : !sub && <p className="alert">El plazo terminó y no hay entrega.</p>}
      </section>
    </>
  )
}
