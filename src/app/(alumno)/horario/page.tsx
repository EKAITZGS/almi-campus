import { requireRole } from '@/lib/auth'
import { myClasses, publishedSlots } from '@/lib/classes'
import { DAYS, hm, isoWeekday } from '@/lib/format'

export default async function Horario() {
  await requireRole('alumno')
  const classes = await myClasses()
  const byId = new Map(classes.map((c) => [c.id, c]))
  const slots = await publishedSlots(classes.map((c) => c.id))
  const times = [...new Set(slots.map((s) => `${hm(s.starts_at)}–${hm(s.ends_at)}`))].sort()
  const today = isoWeekday()
  if (!slots.length) return (<><h1>Horario</h1><p className="muted">Tu grupo todavía no tiene un horario publicado.</p></>)
  return (
    <>
      <h1>Horario</h1>
      <p className="muted small">Sin las asignaturas que tienes convalidadas.</p>
      <div style={{ overflowX: 'auto' }}>
        <table className="t" style={{ minWidth: 640 }}>
          <thead><tr><th>Hora</th>{DAYS.slice(1).map((d, i) => <th key={d} style={i + 1 === today ? { color: 'var(--indigo)' } : undefined}>{d}</th>)}</tr></thead>
          <tbody>
            {times.map((t) => (
              <tr key={t}>
                <td className="muted">{t}</td>
                {[1, 2, 3, 4, 5].map((d) => {
                  const s = slots.find((x) => x.weekday === d && `${hm(x.starts_at)}–${hm(x.ends_at)}` === t)
                  const c = s && byId.get(s.group_subject_id)
                  return (
                    <td key={d} style={d === today ? { background: '#F7F6FC' } : undefined}>
                      {c && <a href={`/asignaturas/${c.id}`}><b>{c.code}</b></a>}
                      {s?.room && <div className="muted small">{s.room}</div>}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
