import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { Flash } from '@/components/Flash'
import { requireRole } from '@/lib/auth'
import { dbError, fDate, KIND } from '@/lib/format'
import { readCalendarWithAI } from '@/lib/imports'
import { db } from '@/lib/supabase'

const KINDS = ['lectivo', 'festivo', 'no_lectivo', 'vacaciones', 'evaluacion', 'aviso'] as const
const back = (q: string) => redirect(`/admin/calendario?${q}`)

async function currentYear() {
  const { data } = await (await db()).from('academic_years').select('id, name').eq('is_current', true).maybeSingle()
  return data
}

async function importCalendar(formData: FormData) {
  'use server'
  const me = await requireRole('admin', 'secretaria')
  const year = await currentYear()
  if (!year) back('e=Marca primero un curso como actual en «Ciclos, grupos y asignaturas».')
  const file = formData.get('file')
  if (!(file instanceof File) || file.size === 0 || file.size > 15 * 1024 * 1024) back('e=Sube un PDF o una imagen de hasta 15 MB.')
  const f = file as File
  let events
  try {
    events = await readCalendarWithAI({ data: Buffer.from(await f.arrayBuffer()).toString('base64'), mediaType: f.type }, year!.name)
  } catch (err) {
    back(`e=${encodeURIComponent(err instanceof Error ? err.message : 'No se pudo leer el archivo.')}`)
  }
  const { error } = await (await db()).from('institutional_events').insert(events!.map((e) => ({
    year_id: year!.id, starts_on: e.starts_on, ends_on: e.ends_on, title: e.title, kind: e.kind,
    status: 'borrador', confidence: e.confidence, needs_review: e.needs_review, created_by: me.id,
  })))
  back(error ? `e=${encodeURIComponent(dbError(error.message))}` : `ok=${events!.length} fechas leídas como borrador. Revísalas y publica.`)
}

async function addEvent(formData: FormData) {
  'use server'
  const me = await requireRole('admin', 'secretaria')
  const year = await currentYear()
  if (!year) back('e=Marca primero un curso como actual.')
  const starts = String(formData.get('starts_on') ?? '')
  const { error } = await (await db()).from('institutional_events').insert({
    year_id: year!.id, starts_on: starts, ends_on: String(formData.get('ends_on') || starts),
    title: String(formData.get('title') ?? '').trim(), kind: String(formData.get('kind')),
    status: 'borrador', needs_review: false, created_by: me.id,
  })
  back(error ? `e=${encodeURIComponent(dbError(error.message))}` : 'ok=Fecha añadida como borrador.')
}

async function updateEvent(formData: FormData) {
  'use server'
  await requireRole('admin', 'secretaria')
  const supabase = await db()
  const id = String(formData.get('id'))
  if (formData.get('action') === 'delete') {
    await supabase.from('institutional_events').delete().eq('id', id)
  } else {
    const starts = String(formData.get('starts_on'))
    const { error } = await supabase.from('institutional_events').update({
      starts_on: starts, ends_on: String(formData.get('ends_on') || starts),
      title: String(formData.get('title') ?? '').trim(), kind: String(formData.get('kind')), needs_review: false,
    }).eq('id', id)
    if (error) back(`e=${encodeURIComponent(dbError(error.message))}`)
  }
  revalidatePath('/admin/calendario')
}

async function publish() {
  'use server'
  await requireRole('admin', 'secretaria')
  const year = await currentYear()
  if (!year) back('e=No hay curso actual.')
  const { data, error } = await (await db()).rpc('publish_institutional', { year: year!.id })
  back(error ? `e=${encodeURIComponent(dbError(error.message))}` : `ok=${data} fechas publicadas.`)
}

export default async function CalendarioCentro({ searchParams }: PageProps<'/admin/calendario'>) {
  const sp = await searchParams
  const year = await currentYear()
  const { data: events } = year
    ? await (await db()).from('institutional_events').select('id, starts_on, ends_on, title, kind, status, needs_review, confidence').eq('year_id', year.id).order('starts_on')
    : { data: [] }
  const drafts = (events ?? []).filter((e) => e.status === 'borrador')
  const doubtful = drafts.filter((e) => e.needs_review).length
  return (
    <>
      <h1>Calendario del centro {year ? year.name : ''}</h1>
      <Flash ok={sp.ok} e={sp.e} />
      {!year && <p className="alert">No hay un curso marcado como actual.</p>}
      <div className="grid">
        <form action={importCalendar} className="card">
          <h2>Leer el calendario escolar</h2>
          <p className="muted small">Sube el PDF o una foto del calendario oficial. Las fechas entran como borrador; las dudosas, marcadas.</p>
          <input name="file" type="file" accept="application/pdf,image/png,image/jpeg,image/webp" required aria-label="Archivo del calendario" />
          <button className="btn" type="submit">Leer fechas</button>
        </form>
        <form action={addEvent} className="card">
          <h2>Añadir una fecha</h2>
          <label className="field">Título<input name="title" required /></label>
          <div className="row">
            <label className="field">Desde<input name="starts_on" type="date" required /></label>
            <label className="field">Hasta<input name="ends_on" type="date" /></label>
          </div>
          <label className="field">Tipo<select name="kind">{KINDS.map((k) => <option key={k} value={k}>{KIND[k]}</option>)}</select></label>
          <button className="btn" type="submit">Añadir</button>
        </form>
      </div>
      {drafts.length > 0 && (
        <form action={publish} className="row">
          <button className="btn" type="submit" disabled={doubtful > 0}>Publicar {drafts.length} fechas en borrador</button>
          {doubtful > 0 && <span className="muted small">Quedan {doubtful} dudosas: revísalas y pulsa «Guardar» en cada una.</span>}
        </form>
      )}
      <table className="t">
        <thead><tr><th>Desde</th><th>Hasta</th><th>Título</th><th>Tipo</th><th>Estado</th><th></th></tr></thead>
        <tbody>
          {(events ?? []).map((e) => {
            const f = `ev-${e.id}`
            return (
              <tr key={e.id} className={e.needs_review ? 'review' : undefined}>
                <td><input form={f} name="starts_on" type="date" defaultValue={e.starts_on} aria-label="Desde" /></td>
                <td><input form={f} name="ends_on" type="date" defaultValue={e.ends_on} aria-label="Hasta" /></td>
                <td><input form={f} name="title" defaultValue={e.title} aria-label="Título" /></td>
                <td><select form={f} name="kind" defaultValue={e.kind} aria-label="Tipo">{KINDS.map((k) => <option key={k} value={k}>{KIND[k]}</option>)}</select></td>
                <td>{e.status === 'publicado' ? <span className="chip ok">Publicada</span> : e.needs_review ? <span className="chip warn">Dudosa</span> : <span className="chip centro">Borrador</span>}</td>
                <td>
                  <form id={f} action={updateEvent} className="row">
                    <input type="hidden" name="id" value={e.id} />
                    <button className="btn secondary" type="submit" name="action" value="save">Guardar</button>
                    <button className="btn danger" type="submit" name="action" value="delete">Quitar</button>
                  </form>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="muted small">Fechas publicadas: {(events ?? []).filter((e) => e.status === 'publicado').length}. Próxima: {(() => { const n = (events ?? []).find((e) => e.status === 'publicado' && e.ends_on >= new Date().toISOString().slice(0, 10)); return n ? `${n.title}, ${fDate(n.starts_on)}` : '—' })()}</p>
    </>
  )
}
