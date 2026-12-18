import { agenda } from '@/lib/agenda'
import { requireRole } from '@/lib/auth'
import { myClasses, publishedSlots } from '@/lib/classes'
import { fDateTime, fLong, greeting, hm, isoWeekday, KIND, nowHm } from '@/lib/format'

export default async function Hoy() {
  const me = await requireRole('alumno')
  const classes = await myClasses()
  const byId = new Map(classes.map((c) => [c.id, c]))
  const today = (await publishedSlots(classes.map((c) => c.id))).filter((s) => s.weekday === isoWeekday())
  const now = new Date()
  const t = nowHm()
  const next = today.find((s) => hm(s.ends_at) > t)
  const soon = await agenda(now.toISOString(), new Date(now.getTime() + 14 * 864e5).toISOString(), new Map(classes.map((c) => [c.id, c.subject])))
  return (
    <>
      <div className="page-head">
        <div><h1>{greeting()}, {me.full_name.split(' ')[0]}</h1><p className="sub">{fLong()}</p></div>
        <a className="btn secondary" href="/horario">Ver horario</a>
      </div>
      {next && (
        <section className="hero">
          <div><p className="hero-k">{hm(next.starts_at) <= t ? 'Ahora en clase' : 'Tu próxima clase'}</p>
            <p className="hero-t">{byId.get(next.group_subject_id)?.subject}</p>
            {next.room && <p>Aula {next.room}</p>}</div>
          <div className="hero-time"><b>{hm(next.starts_at)}</b><span>{hm(next.starts_at) <= t ? `hasta las ${hm(next.ends_at)}` : 'Próxima clase'}</span></div>
        </section>
      )}
      <section className="card">
        <h2>Horario de hoy</h2>
        {today.length ? (
          <ul className="list">
            {today.map((s) => (
              <li key={s.id}>
                <span className="slot-time"><b>{hm(s.starts_at)}</b><small>{hm(s.ends_at)}</small></span>
                <span className="slot-body"><a href={`/asignaturas/${s.group_subject_id}`}>{byId.get(s.group_subject_id)?.subject}</a>
                  {s.room && <small className="muted">Aula {s.room}</small>}</span>
                {hm(s.ends_at) <= t ? <span className="chip ok">Finalizada</span> : hm(s.starts_at) <= t ? <span className="chip practica">En curso</span> : null}
              </li>
            ))}
          </ul>
        ) : <p className="muted">Hoy no tienes clases.</p>}
      </section>
      <section className="card">
        <h2>Próximas fechas</h2>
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
