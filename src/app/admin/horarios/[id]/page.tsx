import Link from 'next/link'
import { revalidatePath } from 'next/cache'
import { notFound, redirect } from 'next/navigation'
import { Flash } from '@/components/Flash'
import { requireRole } from '@/lib/auth'
import { DAYS, dbError, hm } from '@/lib/format'
import { db } from '@/lib/supabase'

async function saveSlot(formData: FormData) {
  'use server'
  await requireRole('admin', 'secretaria')
  const v = String(formData.get('version_id'))
  const gs = String(formData.get('group_subject_id') ?? '')
  const { error } = await (await db()).from('timetable_slots').update({
    group_subject_id: gs || null,
    room: String(formData.get('room') ?? '').trim() || null,
    starts_at: String(formData.get('starts_at')), ends_at: String(formData.get('ends_at')),
    weekday: Number(formData.get('weekday')),
    needs_review: !gs, // revisado por una persona: deja de estar dudoso si tiene asignatura
  }).eq('id', String(formData.get('id')))
  if (error) redirect(`/admin/horarios/${v}?e=${encodeURIComponent(dbError(error.message))}`)
  revalidatePath(`/admin/horarios/${v}`)
}

async function removeSlot(formData: FormData) {
  'use server'
  await requireRole('admin', 'secretaria')
  await (await db()).from('timetable_slots').delete().eq('id', String(formData.get('id')))
  revalidatePath(`/admin/horarios/${String(formData.get('version_id'))}`)
}

async function publish(formData: FormData) {
  'use server'
  await requireRole('admin', 'secretaria')
  const v = String(formData.get('version_id'))
  const { error } = await (await db()).rpc('publish_timetable', { v })
  redirect(`/admin/horarios/${v}?${error ? `e=${encodeURIComponent(dbError(error.message))}` : 'ok=Horario publicado. El alumnado y el profesorado ya lo ven.'}`)
}

export default async function RevisarHorario({ params, searchParams }: PageProps<'/admin/horarios/[id]'>) {
  const { id } = await params
  const sp = await searchParams
  const supabase = await db()
  const { data: version } = await supabase.from('timetable_versions').select('id, group_id, status, source_path, group:groups(name)').eq('id', id).single()
  if (!version) notFound()
  const [{ data: slots }, { data: gss }, { data: problems }] = await Promise.all([
    supabase.from('timetable_slots').select('id, weekday, starts_at, ends_at, group_subject_id, room, confidence, needs_review').eq('version_id', id).order('weekday').order('starts_at'),
    supabase.from('group_subjects').select('id, subject:subjects(code, name)').eq('group_id', version.group_id),
    supabase.rpc('timetable_problems', { v: id }),
  ])
  const problemBy = new Map(((problems ?? []) as { slot_id: string; problem: string }[]).map((p) => [p.slot_id, p.problem]))
  const label = (s: unknown) => { const x = s as { code: string; name: string }; return `${x.code} · ${x.name}` }
  const draft = version.status === 'borrador'
  let source: string | null = null
  if (version.source_path) source = (await supabase.storage.from('importaciones').createSignedUrl(version.source_path, 600)).data?.signedUrl ?? null
  return (
    <>
      <Link href="/admin/horarios" className="small">← Horarios</Link>
      <h1>Horario de {(version.group as unknown as { name: string }).name}</h1>
      <Flash ok={sp.ok} e={sp.e} />
      <div className="row">
        {draft ? <span className="chip warn">Borrador</span> : <span className="chip ok">Publicado</span>}
        <span className="muted">{slots?.length ?? 0} clases · {problemBy.size} por revisar</span>
        {source && <a href={source} target="_blank" rel="noreferrer">Ver el archivo original</a>}
      </div>
      {problemBy.size > 0 && <p className="note">Las filas en amarillo están por revisar: asignatura sin reconocer, lectura dudosa o profesor con otra clase a la misma hora. Corrígelas y pulsa «Guardar».</p>}
      <table className="t">
        <thead><tr><th>Día</th><th>Inicio</th><th>Fin</th><th>Asignatura</th><th>Aula</th><th></th></tr></thead>
        <tbody>
          {(slots ?? []).map((s) => {
            const p = problemBy.get(s.id)
            const f = `slot-${s.id}`
            return (
              <tr key={s.id} className={p ? 'review' : undefined}>
                <td><select form={f} name="weekday" defaultValue={s.weekday} disabled={!draft} aria-label="Día">{DAYS.slice(1).map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</select></td>
                <td><input form={f} name="starts_at" type="time" defaultValue={hm(s.starts_at)} disabled={!draft} aria-label="Inicio" /></td>
                <td><input form={f} name="ends_at" type="time" defaultValue={hm(s.ends_at)} disabled={!draft} aria-label="Fin" /></td>
                <td>
                  <select form={f} name="group_subject_id" defaultValue={s.group_subject_id ?? ''} disabled={!draft} aria-label="Asignatura">
                    <option value="">¿Cuál?</option>{(gss ?? []).map((g) => <option key={g.id} value={g.id}>{label(g.subject)}</option>)}
                  </select>
                  {p && <div className="small" style={{ color: 'var(--warn)' }}>{p === 'choque_profesor' ? 'El profesor tiene otra clase a esta hora' : 'Por revisar'}</div>}
                </td>
                <td><input form={f} name="room" defaultValue={s.room ?? ''} disabled={!draft} aria-label="Aula" style={{ width: 90 }} /></td>
                <td>{draft && (
                  <div className="row">
                    <form id={f} action={saveSlot}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="version_id" value={id} /><button className="btn secondary" type="submit">Guardar</button></form>
                    <form action={removeSlot}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="version_id" value={id} /><button className="btn danger" type="submit" aria-label="Quitar clase">Quitar</button></form>
                  </div>
                )}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {draft && (
        <form action={publish}>
          <input type="hidden" name="version_id" value={id} />
          <button className="btn" type="submit" disabled={problemBy.size > 0}>Publicar horario</button>
          {problemBy.size > 0 && <span className="muted small" style={{ marginLeft: 12 }}>Se podrá publicar cuando no quede nada por revisar.</span>}
        </form>
      )}
    </>
  )
}
