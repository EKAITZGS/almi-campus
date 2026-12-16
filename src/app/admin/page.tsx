import { db } from '@/lib/supabase'

export default async function AdminHome() {
  const supabase = await db()
  const now = new Date().toISOString()
  const [inv, drafts, conv, cal] = await Promise.all([
    supabase.from('invitations').select('id', { count: 'exact', head: true }).is('accepted_at', null).is('revoked_at', null).gt('expires_at', now),
    supabase.from('timetable_versions').select('id', { count: 'exact', head: true }).eq('status', 'borrador'),
    supabase.from('convalidations').select('id', { count: 'exact', head: true }).eq('status', 'pendiente'),
    supabase.from('institutional_events').select('id', { count: 'exact', head: true }).eq('needs_review', true),
  ])
  const tiles: [string, number, string][] = [
    ['Invitaciones sin activar', inv.count ?? 0, '/admin/invitaciones'],
    ['Horarios en borrador', drafts.count ?? 0, '/admin/horarios'],
    ['Convalidaciones pendientes', conv.count ?? 0, '/admin/convalidaciones'],
    ['Fechas del calendario por revisar', cal.count ?? 0, '/admin/calendario'],
  ]
  return (
    <>
      <h1>Administración</h1>
      <div className="grid">
        {tiles.map(([label, n, href]) => (
          <a key={href} href={href} className="card" style={{ textDecoration: 'none', color: 'inherit' }}>
            <span className="muted small">{label}</span>
            <span style={{ fontSize: 32, fontWeight: 700, color: n ? 'var(--indigo)' : 'var(--text2)' }}>{n}</span>
          </a>
        ))}
      </div>
    </>
  )
}
