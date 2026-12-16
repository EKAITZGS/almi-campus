import { fDateTime } from '@/lib/format'
import { db } from '@/lib/supabase'

export default async function Auditoria() {
  const supabase = await db()
  const { data } = await supabase.from('audit_log').select('id, actor, action, entity, entity_id, at').order('at', { ascending: false }).limit(200)
  const actors = [...new Set((data ?? []).map((r) => r.actor).filter(Boolean))]
  const { data: people } = actors.length ? await supabase.from('profiles').select('id, full_name').in('id', actors) : { data: [] }
  const name = new Map((people ?? []).map((p) => [p.id, p.full_name]))
  return (
    <>
      <h1>Auditoría</h1>
      <p className="muted">Últimos 200 cambios en invitaciones, perfiles, convalidaciones, horarios, calendario, eventos y asistencia. Solo administración lo ve.</p>
      <table className="t">
        <thead><tr><th>Cuándo</th><th>Quién</th><th>Qué</th><th>Dónde</th></tr></thead>
        <tbody>
          {(data ?? []).map((r) => (
            <tr key={r.id}><td>{fDateTime(r.at)}</td><td>{name.get(r.actor) ?? 'Sistema'}</td><td>{r.action}</td><td>{r.entity}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
