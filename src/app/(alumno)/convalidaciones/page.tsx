import { redirect } from 'next/navigation'
import { Flash } from '@/components/Flash'
import { requireRole } from '@/lib/auth'
import { dbError, fDate } from '@/lib/format'
import { db } from '@/lib/supabase'

const STATUS = { pendiente: ['Pendiente', 'warn'], aprobada: ['Aprobada', 'ok'], denegada: ['Denegada', 'err'] } as const

async function request(formData: FormData) {
  'use server'
  const me = await requireRole('alumno')
  const back = (q: string) => redirect(`/convalidaciones?${q}`)
  const supabase = await db()
  const { data: year } = await supabase.from('academic_years').select('id').eq('is_current', true).maybeSingle()
  if (!year) back('e=No hay curso activo. Avisa en secretaría.')
  const file = formData.get('file')
  if (!(file instanceof File) || file.size === 0) back('e=Adjunta el certificado o documento.')
  const f = file as File
  if (f.size > 10 * 1024 * 1024) back('e=El documento pasa de 10 MB.')
  const document_path = `${me.id}/${Date.now()}-${f.name.replace(/[^\w.-]/g, '_')}`
  const up = await supabase.storage.from('convalidaciones').upload(document_path, f, { contentType: f.type })
  if (up.error) back(`e=${encodeURIComponent(dbError(up.error.message))}`)
  const { error } = await supabase.from('convalidations').insert({
    student_id: me.id, subject_id: String(formData.get('subject_id')), year_id: year!.id, document_path,
    notes: String(formData.get('notes') ?? '').trim() || null,
  })
  if (error) await supabase.storage.from('convalidaciones').remove([document_path])
  back(error ? `e=${encodeURIComponent(error.code === '23505' ? 'Ya la has pedido este curso.' : dbError(error.message))}` : 'ok=Solicitud enviada a secretaría.')
}

export default async function Convalidaciones({ searchParams }: PageProps<'/convalidaciones'>) {
  const me = await requireRole('alumno')
  const sp = await searchParams
  const supabase = await db()
  const [{ data: mine }, { data: gss }] = await Promise.all([
    supabase.from('convalidations').select('id, status, created_at, subject:subjects(name)').eq('student_id', me.id).order('created_at', { ascending: false }),
    supabase.from('group_subjects').select('subject_id, subject:subjects(name)'),
  ])
  // shortcut: el tipo del join no se genera (sin tipos de Supabase); si se generan, quitar el cast.
  const name = (r: { subject: unknown }) => (r.subject as { name: string } | null)?.name ?? ''
  return (
    <>
      <h1>Convalidaciones</h1>
      <Flash ok={sp.ok} e={sp.e} />
      <section className="card">
        <h2>Mis solicitudes</h2>
        {mine?.length ? (
          <ul className="list">{mine.map((c) => (
            <li key={c.id}><span style={{ flex: 1 }}>{name(c)}</span><span className="muted small">{fDate(c.created_at)}</span>
              <span className={`chip ${STATUS[c.status as keyof typeof STATUS][1]}`}>{STATUS[c.status as keyof typeof STATUS][0]}</span></li>
          ))}</ul>
        ) : <p className="muted">No has pedido ninguna.</p>}
      </section>
      <form action={request} className="card">
        <h2>Pedir una convalidación</h2>
        <div className="grid">
          <label className="field">Asignatura
            <select name="subject_id" required>{(gss ?? []).map((g) => <option key={g.subject_id} value={g.subject_id}>{name(g)}</option>)}</select>
          </label>
          <label className="field">Documento (certificado, título…)<input name="file" type="file" accept="image/*,application/pdf" required /></label>
          <label className="field" style={{ gridColumn: '1 / -1' }}>Comentario<textarea name="notes" rows={2} maxLength={500} /></label>
        </div>
        <div><button className="btn" type="submit">Enviar solicitud</button></div>
        <p className="muted small">Secretaría la revisa. Mientras esté pendiente, sigues viendo la asignatura con normalidad.</p>
      </form>
    </>
  )
}
