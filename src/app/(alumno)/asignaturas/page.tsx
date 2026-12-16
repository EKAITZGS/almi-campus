import { requireRole } from '@/lib/auth'
import { myClasses } from '@/lib/classes'

export default async function Asignaturas() {
  await requireRole('alumno')
  const classes = await myClasses()
  return (
    <>
      <h1>Asignaturas</h1>
      {classes.length ? (
        <div className="grid">
          {classes.map((c) => (
            <a key={c.id} href={`/asignaturas/${c.id}`} className="card" style={{ textDecoration: 'none', color: 'inherit' }}>
              <span className="chip practica" style={{ alignSelf: 'flex-start' }}>{c.code}</span>
              <h2>{c.subject}</h2>
              <span className="muted small">{c.group}</span>
            </a>
          ))}
        </div>
      ) : <p className="muted">Todavía no tienes asignaturas.</p>}
    </>
  )
}
