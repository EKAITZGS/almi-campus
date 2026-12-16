import { agenda } from '@/lib/agenda'
import { requireRole } from '@/lib/auth'
import { myClasses, publishedSlots } from '@/lib/classes'
import { fDateTime, hm, isoWeekday, KIND } from '@/lib/format'

export default async function Hoy() {
  const me = await requireRole('alumno')
  const classes = await myClasses()
  const byId = new Map(classes.map((c) => [c.id, c]))
  const today = (await publishedSlots(classes.map((c) => c.id))).filter((s) => s.weekday === isoWeekday())
  const now = new Date()
  const soon = await agenda(now.toISOString(), new Date(now.getTime() + 14 * 864e5).toISOString(), new Map(classes.map((c) => [c.id, c.subject])))
  return (
    <>
      <h1>Hola, {me.full_name.split(' ')[0]}</h1>
      <section className="card">
        <h2>Clases de hoy</h2>
        {today.length ? (
          <ul className="list">
            {today.map((s) => (
              <li key={s.id}>
                <b style={{ width: 110 }}>{hm(s.starts_at)}–{hm(s.ends_at)}</b>
                <a href={`/asignaturas/${s.group_subject_id}`} style={{ flex: 1 }}>{byId.get(s.group_subject_id)?.subject}</a>
                {s.room && <span className="muted">Aula {s.room}</span>}
              </li>
            ))}
          </ul>
        ) : <p className="muted">Hoy no tienes clases.</p>}
      </section>
      <section className="card">
        <h2>Próximas dos semanas</h2>
        {soon.length ? (
          <ul className="list">
            {soon.map((i) => (
              <li key={`${i.chip}-${i.id}`}>
                <span className={`chip ${i.chip}`}>{KIND[i.kind] ?? i.kind}</span>
                <span style={{ flex: 1 }}>{i.title}{i.detail && <span className="muted small"> · {i.detail}</span>}</span>
                <span className="muted small">{fDateTime(i.date)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="muted">Nada a la vista. 🎉</p>}
      </section>
    </>
  )
}
