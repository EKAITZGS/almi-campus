import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { Flash } from '@/components/Flash'
import { requireRole } from '@/lib/auth'
import { invitationMail, sendMail } from '@/lib/email'
import { dbError, fDate } from '@/lib/format'
import { db } from '@/lib/supabase'
import { INVITATION_DAYS, newInvitationToken } from '@/lib/tokens'

const Invite = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email(),
  role: z.enum(['admin', 'secretaria', 'profesor', 'alumno', 'familia']),
  group_id: z.string().uuid().nullable(),
  student_id: z.string().uuid().nullable(),
})

const back = (q: string) => redirect(`/admin/invitaciones?${q}`)

async function issue(inv: { full_name: string; email: string }, token: string, expires: Date) {
  const origin = (await headers()).get('origin') ?? process.env.NEXT_PUBLIC_SITE_URL
  await sendMail({ to: inv.email, ...invitationMail(inv.full_name, `${origin}/activar/${token}`, expires) })
}

async function invite(formData: FormData) {
  'use server'
  const me = await requireRole('admin', 'secretaria')
  const parsed = Invite.safeParse({
    full_name: formData.get('full_name'), email: formData.get('email'), role: formData.get('role'),
    group_id: formData.get('role') === 'alumno' ? formData.get('group_id') || null : null,
    student_id: formData.get('role') === 'familia' ? formData.get('student_id') || null : null,
  })
  if (!parsed.success) back('e=Revisa el nombre, el correo y el rol.')
  const inv = parsed.data!
  if (inv.role === 'alumno' && !inv.group_id) back('e=Elige el grupo del alumno.')
  if (inv.role === 'familia' && !inv.student_id) back('e=Elige a qué alumno sigue la familia.')
  if (inv.role === 'admin' && me.role !== 'admin') back('e=Solo administración puede invitar a otra persona administradora.')
  const { token, hash } = newInvitationToken()
  const expires = new Date(Date.now() + INVITATION_DAYS * 864e5)
  const { error } = await (await db()).from('invitations').insert({ ...inv, token_hash: hash, expires_at: expires.toISOString(), created_by: me.id })
  if (error) back(`e=${encodeURIComponent(error.code === '23505' ? 'Ya hay una invitación abierta para ese correo. Anúlala o reenvíala.' : dbError(error.message))}`)
  try { await issue(inv, token, expires) } catch { back('e=La invitación se creó pero el correo no salió. Usa «Reenviar».') }
  back(`ok=${encodeURIComponent(`Invitación enviada a ${inv.email}.`)}`)
}

// Una familia que ya tiene cuenta y otro hijo/a en el centro: se vincula sin nueva invitación.
async function linkGuardian(formData: FormData) {
  'use server'
  await requireRole('admin', 'secretaria')
  const { error } = await (await db()).from('guardians').insert({ guardian_id: String(formData.get('guardian_id')), student_id: String(formData.get('student_id')) })
  back(error ? `e=${encodeURIComponent(error.code === '23505' ? 'Ya estaban vinculados.' : dbError(error.message))}` : 'ok=Familia vinculada.')
}

async function revoke(formData: FormData) {
  'use server'
  await requireRole('admin', 'secretaria')
  const { error } = await (await db()).from('invitations').update({ revoked_at: new Date().toISOString() }).eq('id', String(formData.get('id')))
  back(error ? `e=${encodeURIComponent(dbError(error.message))}` : 'ok=Invitación anulada.')
}

/** Reenviar = nuevo enlace; el anterior deja de servir porque cambia el hash. */
async function resend(formData: FormData) {
  'use server'
  await requireRole('admin', 'secretaria')
  const supabase = await db()
  const { data: inv } = await supabase.from('invitations').select('id, email, full_name').eq('id', String(formData.get('id'))).is('accepted_at', null).is('revoked_at', null).single()
  if (!inv) back('e=Esa invitación ya no se puede reenviar.')
  const { token, hash } = newInvitationToken()
  const expires = new Date(Date.now() + INVITATION_DAYS * 864e5)
  const { error } = await supabase.from('invitations').update({ token_hash: hash, expires_at: expires.toISOString() }).eq('id', inv!.id)
  if (error) back(`e=${encodeURIComponent(dbError(error.message))}`)
  try { await issue(inv!, token, expires) } catch { back('e=No se pudo enviar el correo. Inténtalo de nuevo.') }
  back(`ok=${encodeURIComponent(`Nuevo enlace enviado a ${inv!.email}.`)}`)
}

const ROLE: Record<string, string> = { admin: 'Administración', secretaria: 'Secretaría', profesor: 'Profesor/a', alumno: 'Alumno/a', familia: 'Familia' }

function state(i: { accepted_at: string | null; revoked_at: string | null; expires_at: string }) {
  if (i.accepted_at) return <span className="chip ok">Activada</span>
  if (i.revoked_at) return <span className="chip centro">Anulada</span>
  if (new Date(i.expires_at) < new Date()) return <span className="chip err">Caducada</span>
  return <span className="chip warn">Pendiente</span>
}

export default async function Invitaciones({ searchParams }: PageProps<'/admin/invitaciones'>) {
  const sp = await searchParams
  const supabase = await db()
  const [{ data: groups }, { data: invs }, { data: people }] = await Promise.all([
    supabase.from('groups').select('id, name').order('name'),
    supabase.from('invitations').select('id, email, full_name, role, group_id, expires_at, accepted_at, revoked_at, created_at').order('created_at', { ascending: false }).limit(300),
    supabase.from('profiles').select('id, full_name, role').in('role', ['alumno', 'familia']).order('full_name'),
  ])
  const studs = (people ?? []).filter((p) => p.role === 'alumno')
  const fams = (people ?? []).filter((p) => p.role === 'familia')
  const studentOptions = studs.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)
  const gname = new Map((groups ?? []).map((g) => [g.id, g.name]))
  return (
    <>
      <h1>Usuarios e invitaciones</h1>
      <Flash ok={sp.ok} e={sp.e} />
      <form action={invite} className="card">
        <h2>Invitar a una persona</h2>
        <p className="muted small">Recibe un enlace personal que caduca en {INVITATION_DAYS} días y sirve una sola vez. Ella elige su contraseña.</p>
        <div className="grid">
          <label className="field">Nombre y apellidos<input name="full_name" required /></label>
          <label className="field">Correo<input name="email" type="email" required /></label>
          <label className="field">Rol
            <select name="role" defaultValue="alumno">{Object.entries(ROLE).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </label>
          <label className="field">Grupo (solo alumnado)
            <select name="group_id" defaultValue=""><option value="">—</option>{(groups ?? []).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
          </label>
          <label className="field">Alumno (solo familias)
            <select name="student_id" defaultValue=""><option value="">—</option>{studentOptions}</select>
          </label>
        </div>
        <div><button className="btn" type="submit">Enviar invitación</button></div>
      </form>
      {fams.length > 0 && (
        <form action={linkGuardian} className="card">
          <h2>Vincular una familia con otro alumno</h2>
          <div className="grid">
            <label className="field">Familia<select name="guardian_id" required>{fams.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select></label>
            <label className="field">Alumno<select name="student_id" required>{studentOptions}</select></label>
          </div>
          <div><button className="btn secondary" type="submit">Vincular</button></div>
        </form>
      )}
      <table className="t">
        <thead><tr><th>Persona</th><th>Rol</th><th>Estado</th><th>Caduca</th><th></th></tr></thead>
        <tbody>
          {(invs ?? []).map((i) => {
            const open = !i.accepted_at && !i.revoked_at
            return (
              <tr key={i.id}>
                <td>{i.full_name}<br /><span className="muted small">{i.email}</span></td>
                <td>{ROLE[i.role]}{i.group_id ? ` · ${gname.get(i.group_id) ?? ''}` : ''}</td>
                <td>{state(i)}</td>
                <td>{open ? fDate(i.expires_at) : '—'}</td>
                <td>{open && (
                  <div className="row">
                    <form action={resend}><input type="hidden" name="id" value={i.id} /><button className="btn secondary" type="submit">Reenviar</button></form>
                    <form action={revoke}><input type="hidden" name="id" value={i.id} /><button className="btn danger" type="submit">Anular</button></form>
                  </div>
                )}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </>
  )
}
