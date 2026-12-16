import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { Flash } from '@/components/Flash'
import { requireRole } from '@/lib/auth'
import { dbError } from '@/lib/format'
import { db } from '@/lib/supabase'

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim()

/** Crea una fila en una tabla de estructura. RLS solo deja a administración. */
async function create(formData: FormData) {
  'use server'
  await requireRole('admin', 'secretaria')
  const kind = str(formData, 'kind')
  const rows: Record<string, Record<string, unknown>> = {
    year: { name: str(formData, 'name'), starts_on: str(formData, 'starts_on'), ends_on: str(formData, 'ends_on'), is_current: formData.get('is_current') === 'on' },
    cycle: { code: str(formData, 'code').toUpperCase(), name: str(formData, 'name'), level: str(formData, 'level') },
    group: { name: str(formData, 'name'), cycle_id: str(formData, 'cycle_id'), year_id: str(formData, 'year_id') },
    subject: { code: str(formData, 'code').toUpperCase(), name: str(formData, 'name'), cycle_id: str(formData, 'cycle_id') },
    gs: { group_id: str(formData, 'group_id'), subject_id: str(formData, 'subject_id'), teacher_id: str(formData, 'teacher_id') || null },
  }
  const table = { year: 'academic_years', cycle: 'cycles', group: 'groups', subject: 'subjects', gs: 'group_subjects' }[kind]
  if (!table || Object.values(rows[kind]).some((v) => v === '')) redirect('/admin/estructura?e=Rellena todos los campos.')
  const supabase = await db()
  if (kind === 'year' && rows.year.is_current) await supabase.from('academic_years').update({ is_current: false }).eq('is_current', true)
  const { error } = await supabase.from(table!).insert(rows[kind])
  if (error) redirect(`/admin/estructura?e=${encodeURIComponent(error.code === '23505' ? 'Ya existe.' : dbError(error.message))}`)
  revalidatePath('/admin/estructura')
  redirect('/admin/estructura?ok=Guardado.')
}

async function setTeacher(formData: FormData) {
  'use server'
  await requireRole('admin', 'secretaria')
  const { error } = await (await db()).from('group_subjects').update({ teacher_id: str(formData, 'teacher_id') || null }).eq('id', str(formData, 'id'))
  redirect(error ? `/admin/estructura?e=${encodeURIComponent(dbError(error.message))}` : '/admin/estructura?ok=Profesor asignado.')
}

export default async function Estructura({ searchParams }: PageProps<'/admin/estructura'>) {
  const sp = await searchParams
  const supabase = await db()
  const [{ data: years }, { data: cycles }, { data: groups }, { data: subjects }, { data: gss }, { data: teachers }] = await Promise.all([
    supabase.from('academic_years').select('id, name, is_current').order('starts_on', { ascending: false }),
    supabase.from('cycles').select('id, code, name, level').order('code'),
    supabase.from('groups').select('id, name, cycle_id, year_id').order('name'),
    supabase.from('subjects').select('id, code, name, cycle_id').order('code'),
    supabase.from('group_subjects').select('id, group_id, subject_id, teacher_id'),
    supabase.from('profiles').select('id, full_name').eq('role', 'profesor').eq('active', true).order('full_name'),
  ])
  const opt = (rows: { id: string; name: string }[] | null) => (rows ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)
  const cycleOpts = (cycles ?? []).map((c) => ({ id: c.id, name: `${c.code} · ${c.name}` }))
  const subjName = new Map((subjects ?? []).map((s) => [s.id, `${s.code} · ${s.name}`]))
  return (
    <>
      <h1>Ciclos, grupos y asignaturas</h1>
      <Flash ok={sp.ok} e={sp.e} />
      <div className="grid">
        <form action={create} className="card">
          <h2>Curso escolar</h2><input type="hidden" name="kind" value="year" />
          <label className="field">Nombre<input name="name" placeholder="2026-2027" required /></label>
          <label className="field">Empieza<input name="starts_on" type="date" required /></label>
          <label className="field">Termina<input name="ends_on" type="date" required /></label>
          <label className="row small"><input type="checkbox" name="is_current" style={{ minHeight: 0 }} /> Curso actual</label>
          <button className="btn" type="submit">Añadir curso</button>
        </form>
        <form action={create} className="card">
          <h2>Ciclo</h2><input type="hidden" name="kind" value="cycle" />
          <label className="field">Código<input name="code" placeholder="DAM" required /></label>
          <label className="field">Nombre<input name="name" placeholder="Desarrollo de Aplicaciones Multiplataforma" required /></label>
          <label className="field">Nivel<select name="level"><option value="GS">Grado Superior</option><option value="GM">Grado Medio</option><option value="FPB">FP Básica</option><option value="Especialización">Especialización</option></select></label>
          <button className="btn" type="submit">Añadir ciclo</button>
        </form>
        <form action={create} className="card">
          <h2>Grupo</h2><input type="hidden" name="kind" value="group" />
          <label className="field">Nombre<input name="name" placeholder="1º DAM A" required /></label>
          <label className="field">Ciclo<select name="cycle_id" required>{opt(cycleOpts)}</select></label>
          <label className="field">Curso<select name="year_id" required>{opt(years)}</select></label>
          <button className="btn" type="submit">Añadir grupo</button>
        </form>
        <form action={create} className="card">
          <h2>Asignatura</h2><input type="hidden" name="kind" value="subject" />
          <label className="field">Código<input name="code" placeholder="PRO" required /></label>
          <label className="field">Nombre<input name="name" placeholder="Programación" required /></label>
          <label className="field">Ciclo<select name="cycle_id" required>{opt(cycleOpts)}</select></label>
          <button className="btn" type="submit">Añadir asignatura</button>
        </form>
        <form action={create} className="card">
          <h2>Asignatura en un grupo</h2><input type="hidden" name="kind" value="gs" />
          <label className="field">Grupo<select name="group_id" required>{opt(groups)}</select></label>
          <label className="field">Asignatura<select name="subject_id" required>{(subjects ?? []).map((s) => <option key={s.id} value={s.id}>{subjName.get(s.id)}</option>)}</select></label>
          <label className="field">Profesor/a<select name="teacher_id"><option value="">Sin asignar</option>{opt((teachers ?? []).map((t) => ({ id: t.id, name: t.full_name })))}</select></label>
          <button className="btn" type="submit">Añadir</button>
        </form>
      </div>
      {(groups ?? []).map((g) => (
        <section key={g.id} className="card">
          <h2>{g.name}</h2>
          <ul className="list">
            {(gss ?? []).filter((x) => x.group_id === g.id).map((x) => (
              <li key={x.id}>
                <span style={{ flex: 1 }}>{subjName.get(x.subject_id)}</span>
                <form action={setTeacher} className="row">
                  <input type="hidden" name="id" value={x.id} />
                  <select name="teacher_id" defaultValue={x.teacher_id ?? ''} aria-label="Profesor/a"><option value="">Sin asignar</option>{opt((teachers ?? []).map((t) => ({ id: t.id, name: t.full_name })))}</select>
                  <button className="btn secondary" type="submit">Guardar</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}
