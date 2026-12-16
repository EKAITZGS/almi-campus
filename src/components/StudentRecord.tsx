import { redirect } from 'next/navigation'
import { requireRole } from '@/lib/auth'
import { dbError, fDate } from '@/lib/format'
import { db } from '@/lib/supabase'

const LABEL = { A: 'Falta', R: 'Retraso', J: 'Justificada' } as const
const TERM: Record<string, string> = { '1': '1ª evaluación', '2': '2ª evaluación', '3': '3ª evaluación', final: 'Final' }

async function requestJustification(formData: FormData) {
  'use server'
  await requireRole('alumno', 'familia')
  const back = String(formData.get('back'))
  const to = back.startsWith('/') && !back.startsWith('//') ? back : '/' // nada de redirecciones a otros sitios
  const { error } = await (await db()).from('absence_justifications').insert({
    attendance_id: String(formData.get('attendance_id')), student_id: String(formData.get('student_id')),
    reason: String(formData.get('reason') ?? '').trim(),
  })
  redirect(`${to}?${error ? `e=${encodeURIComponent(dbError(error.message))}` : 'ok=Justificación enviada al profesor.'}`)
}

/** Faltas (con petición de justificación) y notas publicadas de un alumno. La base de datos decide quién lo ve. */
export async function StudentRecord({ studentId, gs, back }: { studentId: string; gs?: string; back: string }) {
  const supabase = await db()
  let att = supabase.from('attendance').select('id, class_date, starts_at, status, gs:group_subjects(subject:subjects(name))')
    .eq('student_id', studentId).neq('status', 'P').order('class_date', { ascending: false })
  let grades = supabase.from('term_grades').select('id, term, grade, comment, gs:group_subjects(subject:subjects(name))')
    .eq('student_id', studentId).order('term')
  if (gs) { att = att.eq('group_subject_id', gs); grades = grades.eq('group_subject_id', gs) }
  const [{ data: absences }, { data: notes }, { data: requests }] = await Promise.all([
    att, grades, supabase.from('absence_justifications').select('attendance_id, status').eq('student_id', studentId),
  ])
  const req = new Map((requests ?? []).map((r) => [r.attendance_id, r.status]))
  // shortcut: el tipo del join no se genera (sin tipos de Supabase); si se generan, quitar el cast.
  const subject = (r: { gs: unknown }) => (r.gs as { subject: { name: string } } | null)?.subject.name ?? ''
  return (
    <>
      <section className="card">
        <h2>Notas</h2>
        {notes?.length ? (
          <ul className="list">{notes.map((n) => (
            <li key={n.id}>
              {!gs && <span style={{ flex: 1 }}>{subject(n)}</span>}
              <span style={{ flex: gs ? 1 : undefined }}>{TERM[n.term]}</span>
              <strong>{n.grade ?? '—'}</strong>
              {n.comment && <span className="muted small">{n.comment}</span>}
            </li>
          ))}</ul>
        ) : <p className="muted">Todavía no hay notas publicadas.</p>}
      </section>
      <section className="card">
        <h2>Faltas y retrasos</h2>
        {absences?.length ? (
          <ul className="list">{absences.map((a) => {
            const st = req.get(a.id)
            return (
              <li key={a.id} style={{ flexWrap: 'wrap' }}>
                <span style={{ flex: 1 }}>{!gs && <>{subject(a)} · </>}{fDate(a.class_date)} · {a.starts_at.slice(0, 5)}</span>
                <span className={`chip ${a.status === 'A' ? 'err' : a.status === 'J' ? 'ok' : 'warn'}`}>{LABEL[a.status as keyof typeof LABEL]}</span>
                {a.status !== 'J' && (st ? <span className="muted small">Justificación {st}</span> : (
                  <form action={requestJustification} className="row" style={{ width: '100%' }}>
                    <input type="hidden" name="attendance_id" value={a.id} />
                    <input type="hidden" name="student_id" value={studentId} />
                    <input type="hidden" name="back" value={back} />
                    <label className="field" style={{ flex: 1 }}>Motivo<input name="reason" required maxLength={500} placeholder="Cita médica, transporte…" /></label>
                    <button className="btn secondary" type="submit" style={{ alignSelf: 'end' }}>Pedir justificación</button>
                  </form>
                ))}
              </li>
            )
          })}</ul>
        ) : <p className="muted">Ninguna.</p>}
      </section>
    </>
  )
}
