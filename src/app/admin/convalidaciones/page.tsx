import { redirect } from 'next/navigation'
import { Flash } from '@/components/Flash'
import { requireRole } from '@/lib/auth'
import { dbError, fDate } from '@/lib/format'
import { db } from '@/lib/supabase'

const back = (q: string) => redirect(`/admin/convalidaciones?${q}`)

async function create(formData: FormData) {
  'use server'
  await requireRole('admin', 'secretaria')
  const supabase = await db()
  const { data: year } = await supabase.from('academic_years').select('id').eq('is_current', true).maybeSingle()
  if (!year) back('e=No hay curso actual.')
  const { error } = await supabase.from('convalidations').insert({
    student_id: String(formData.get('student_id')), subject_id: String(formData.get('subject_id')), year_id: year!.id,
    status: 'pendiente', notes: String(formData.get('notes') ?? '').trim() || null,
  })
  back(error ? `e=${encodeURIComponent(error.code === '23505' ? 'Ya hay una solicitud para ese alumno y asignatura este curso.' : dbError(error.message))}` : 'ok=Solicitud registrada.')
}

async function resolve(formData: FormData) {
  'use server'
  const me = await requireRole('admin', 'secretaria')
  const status = formData.get('status') === 'aprobada' ? 'aprobada' : 'denegada'
  const { error } = await (await db()).from('convalidations')
    .update({ status, resolved_by: me.id, resolved_at: new Date().toISOString() }).eq('id', String(formData.get('id')))
  back(error ? `e=${encodeURIComponent(dbError(error.message))}` : `ok=Convalidación ${status}.`)
}

export default async function Convalidaciones({ searchParams }: PageProps<'/admin/convalidaciones'>) {
  const sp = await searchParams
  const supabase = await db()
  const [{ data: rows }, { data: students }, { data: subjects }] = await Promise.all([
    supabase.from('convalidations').select('id, status, notes, created_at, document_path, student:profiles!convalidations_student_id_fkey(full_name), subject:subjects(code, name)').order('created_at', { ascending: false }),
    supabase.from('profiles').select('id, full_name').eq('role', 'alumno').eq('active', true).order('full_name'),
    supabase.from('subjects').select('id, code, name').order('code'),
  ])
  const docs = new Map<string, string>()
  for (const r of rows ?? []) {
    if (r.document_path) {
      const { data } = await supabase.storage.from('convalidaciones').createSignedUrl(r.document_path, 600)
      if (data) docs.set(r.id, data.signedUrl)
    }
  }
  return (
    <>
      <h1>Convalidaciones</h1>
      <p className="muted">Una asignatura convalidada desaparece del horario, el calendario, las tareas y las listas de ese alumno.</p>
      <Flash ok={sp.ok} e={sp.e} />
      <form action={create} className="card">
        <h2>Registrar una solicitud</h2>
        <div className="grid">
          <label className="field">Alumno/a<select name="student_id" required>{(students ?? []).map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}</select></label>
          <label className="field">Asignatura<select name="subject_id" required>{(subjects ?? []).map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}</select></label>
          <label className="field">Notas<input name="notes" /></label>
        </div>
        <div><button className="btn" type="submit">Registrar</button></div>
      </form>
      <table className="t">
        <thead><tr><th>Alumno/a</th><th>Asignatura</th><th>Fecha</th><th>Estado</th><th></th></tr></thead>
        <tbody>
          {(rows ?? []).map((r) => {
            const subject = r.subject as unknown as { code: string; name: string }
            return (
              <tr key={r.id}>
                <td>{(r.student as unknown as { full_name: string })?.full_name}{r.notes && <div className="muted small">{r.notes}</div>}</td>
                <td>{subject.code} · {subject.name}</td>
                <td>{fDate(r.created_at)}{docs.has(r.id) && <><br /><a href={docs.get(r.id)} target="_blank" rel="noreferrer">Documento</a></>}</td>
                <td><span className={`chip ${r.status === 'aprobada' ? 'ok' : r.status === 'denegada' ? 'err' : 'warn'}`}>{r.status}</span></td>
                <td>{r.status === 'pendiente' && (
                  <form action={resolve} className="row">
                    <input type="hidden" name="id" value={r.id} />
                    <button className="btn" name="status" value="aprobada" type="submit">Aprobar</button>
                    <button className="btn danger" name="status" value="denegada" type="submit">Denegar</button>
                  </form>
                )}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </>
  )
}
