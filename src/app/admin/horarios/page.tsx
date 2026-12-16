import { redirect } from 'next/navigation'
import { Flash } from '@/components/Flash'
import { requireRole } from '@/lib/auth'
import { dbError, fDate } from '@/lib/format'
import { parseTimetableExcel, readTimetableWithAI, type DraftSlot } from '@/lib/imports'
import { db } from '@/lib/supabase'

const MAX = 15 * 1024 * 1024

/** Importa un horario como borrador. Nada se publica sin revisión. */
async function importTimetable(formData: FormData) {
  'use server'
  const me = await requireRole('admin', 'secretaria')
  const groupId = String(formData.get('group_id') ?? '')
  const file = formData.get('file')
  if (!groupId || !(file instanceof File) || file.size === 0) redirect('/admin/horarios?e=Elige el grupo y el archivo.')
  if (file.size > MAX) redirect('/admin/horarios?e=El archivo pasa de 15 MB.')
  const supabase = await db()
  const { data: gss } = await supabase.from('group_subjects').select('id, subject:subjects(id, code, name)').eq('group_id', groupId)
  const subjects = (gss ?? []).map((g) => g.subject as unknown as { id: string; code: string; name: string })
  if (!subjects.length) redirect('/admin/horarios?e=Ese grupo no tiene asignaturas. Añádelas en «Ciclos, grupos y asignaturas».')

  const buf = await file.arrayBuffer()
  const isExcel = /\.xlsx$/i.test(file.name)
  let slots: DraftSlot[]
  try {
    slots = isExcel
      ? await parseTimetableExcel(buf, subjects)
      : await readTimetableWithAI({ data: Buffer.from(buf).toString('base64'), mediaType: file.type }, subjects)
  } catch (err) {
    redirect(`/admin/horarios?e=${encodeURIComponent(err instanceof Error ? err.message : 'No se pudo leer el archivo.')}`)
  }
  if (!slots.length) redirect('/admin/horarios?e=No he encontrado clases en el archivo.')

  const path = `${groupId}/${Date.now()}-${file.name.replace(/[^\w.-]/g, '_')}`
  await supabase.storage.from('importaciones').upload(path, buf, { contentType: file.type })
  const { data: version, error } = await supabase.from('timetable_versions')
    .insert({ group_id: groupId, status: 'borrador', source: isExcel ? 'excel' : 'ocr', source_path: path, created_by: me.id })
    .select('id').single()
  if (error) redirect(`/admin/horarios?e=${encodeURIComponent(dbError(error.message))}`)
  const gsBySubject = new Map((gss ?? []).map((g) => [(g.subject as unknown as { id: string }).id, g.id]))
  const { error: slotError } = await supabase.from('timetable_slots').insert(slots.map((s) => ({
    version_id: version!.id, weekday: s.weekday, starts_at: s.starts_at, ends_at: s.ends_at, room: s.room,
    group_subject_id: s.subject_id ? gsBySubject.get(s.subject_id) ?? null : null,
    confidence: s.confidence, needs_review: s.needs_review,
  })))
  if (slotError) redirect(`/admin/horarios?e=${encodeURIComponent(dbError(slotError.message))}`)
  redirect(`/admin/horarios/${version!.id}`)
}

export default async function Horarios({ searchParams }: PageProps<'/admin/horarios'>) {
  const sp = await searchParams
  const supabase = await db()
  const [{ data: groups }, { data: versions }] = await Promise.all([
    supabase.from('groups').select('id, name').order('name'),
    supabase.from('timetable_versions').select('id, group_id, status, source, created_at, published_at').order('created_at', { ascending: false }).limit(100),
  ])
  const gname = new Map((groups ?? []).map((g) => [g.id, g.name]))
  return (
    <>
      <h1>Horarios</h1>
      <Flash ok={sp.ok} e={sp.e} />
      <form action={importTimetable} className="card">
        <h2>Importar un horario</h2>
        <p className="muted small">
          Excel (.xlsx) con la plantilla: primera fila «Hora | L | M | X | J | V», horas como «08:00-08:55» y celdas como «PRO 2.4».
          También vale una foto o un PDF del horario: se lee automáticamente y lo dudoso queda marcado para revisar.
        </p>
        <div className="grid">
          <label className="field">Grupo<select name="group_id" required>{(groups ?? []).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
          <label className="field">Archivo<input name="file" type="file" accept=".xlsx,application/pdf,image/png,image/jpeg,image/webp" required /></label>
        </div>
        <div><button className="btn" type="submit">Importar como borrador</button></div>
      </form>
      <table className="t">
        <thead><tr><th>Grupo</th><th>Origen</th><th>Estado</th><th>Creado</th><th></th></tr></thead>
        <tbody>
          {(versions ?? []).map((v) => (
            <tr key={v.id}>
              <td>{gname.get(v.group_id)}</td>
              <td>{v.source === 'excel' ? 'Excel' : v.source === 'ocr' ? 'Foto o PDF' : v.source}</td>
              <td>{v.status === 'publicado' ? <span className="chip ok">Publicado</span> : <span className="chip warn">Borrador</span>}</td>
              <td>{fDate(v.created_at)}</td>
              <td><a className="btn secondary" href={`/admin/horarios/${v.id}`}>{v.status === 'publicado' ? 'Ver' : 'Revisar'}</a></td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
