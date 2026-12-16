import { requireRole } from '@/lib/auth'
import { agenda } from '@/lib/agenda'
import { myClasses } from '@/lib/classes'
import { fDate, fDateTime, KIND } from '@/lib/format'

export default async function Calendario({ searchParams }: PageProps<'/calendario'>) {
  const me = await requireRole()
  const sp = await searchParams
  const now = new Date()
  const month = typeof sp.m === 'string' && /^\d{4}-\d{2}$/.test(sp.m) ? sp.m : now.toISOString().slice(0, 7)
  const [y, m] = month.split('-').map(Number)
  const from = new Date(Date.UTC(y, m - 1, 1)).toISOString()
  const to = new Date(Date.UTC(y, m, 1)).toISOString()
  const shift = (n: number) => new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7)
  const classes = await myClasses(me.role === 'profesor' ? { teacherId: me.id } : undefined)
  const names = new Map(classes.map((c) => [c.id, me.role === 'alumno' ? c.subject : `${c.subject} · ${c.group}`]))
  const items = await agenda(from, to, names)
  const title = new Date(from).toLocaleDateString('es-ES', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ textTransform: 'capitalize' }}>{title}</h1>
        <div className="row">
          <a className="btn secondary" href={`/calendario?m=${shift(-1)}`} aria-label="Mes anterior">←</a>
          <a className="btn secondary" href="/calendario">Hoy</a>
          <a className="btn secondary" href={`/calendario?m=${shift(1)}`} aria-label="Mes siguiente">→</a>
        </div>
      </div>
      <section className="card">
        {items.length ? (
          <ul className="list">
            {items.map((i) => (
              <li key={`${i.chip}-${i.id}`}>
                <span className="muted small" style={{ width: 150 }}>{i.chip === 'centro' ? `${fDate(i.date)}${i.end && i.end !== i.date.slice(0, 10) ? ` – ${fDate(i.end)}` : ''}` : fDateTime(i.date)}</span>
                <span className={`chip ${i.chip}`}>{KIND[i.kind] ?? i.kind}</span>
                <span style={{ flex: 1 }}>{i.title}{i.detail && <span className="muted small"> · {i.detail}</span>}</span>
              </li>
            ))}
          </ul>
        ) : <p className="muted">Nada este mes.</p>}
      </section>
    </>
  )
}
