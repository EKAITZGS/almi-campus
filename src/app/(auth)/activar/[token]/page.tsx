import { redirect } from 'next/navigation'
import { AuthCard } from '@/components/AuthCard'
import { passwordProblem } from '@/lib/password'
import { db, serviceDb } from '@/lib/supabase'

type Preview = { email: string; full_name: string; role: string; group_name: string | null; expires_at: string; state: string }

async function preview(token: string): Promise<Preview | null> {
  const { data } = await serviceDb().rpc('invitation_preview', { raw_token: token })
  return (data as Preview[] | null)?.[0] ?? null
}

async function activate(formData: FormData) {
  'use server'
  const token = String(formData.get('token') ?? '')
  const back = (msg: string) => redirect(`/activar/${encodeURIComponent(token)}?e=${encodeURIComponent(msg)}`)
  const password = String(formData.get('password') ?? '')
  const problem = passwordProblem(password, String(formData.get('confirm') ?? ''))
  if (problem) back(problem)

  const inv = await preview(token)
  if (!inv || inv.state !== 'valida') redirect(`/activar/${encodeURIComponent(token)}`)

  const admin = serviceDb()
  const { data: created, error } = await admin.auth.admin.createUser({ email: inv!.email, password, email_confirm: true })
  if (error || !created.user) back('No se pudo crear la cuenta. Puede que ese correo ya tenga una: prueba a iniciar sesión.')
  const { error: acceptError } = await admin.rpc('accept_invitation', { raw_token: token, new_user: created.user!.id })
  if (acceptError) {
    await admin.auth.admin.deleteUser(created.user!.id) // sin invitación válida no queda cuenta a medias
    back('La invitación ya no es válida. Pide una nueva en secretaría.')
  }
  await (await db()).auth.signInWithPassword({ email: inv!.email, password })
  redirect('/')
}

const ROLE: Record<string, string> = { admin: 'Administración', secretaria: 'Secretaría', profesor: 'Profesorado', alumno: 'Alumnado', familia: 'Familia' }
const STATE: Record<string, string> = {
  usada: 'Esta invitación ya se usó. Si es tuya, inicia sesión.',
  caducada: 'Esta invitación ha caducado. Pide una nueva en secretaría.',
  revocada: 'Esta invitación se anuló. Pide una nueva en secretaría.',
}

export default async function Activar({ params, searchParams }: PageProps<'/activar/[token]'>) {
  const { token } = await params
  const { e } = await searchParams
  const inv = await preview(token)
  if (!inv || inv.state !== 'valida') {
    return (
      <AuthCard title="Invitación no disponible">
        <p className="alert" role="alert">{inv ? STATE[inv.state] : 'El enlace no es válido. Comprueba que lo has copiado entero.'}</p>
        <a className="btn secondary" href="/login">Ir a iniciar sesión</a>
      </AuthCard>
    )
  }
  return (
    <AuthCard title="Activa tu cuenta">
      <div className="note">
        <b>{inv.full_name}</b><br />{inv.email}<br />{ROLE[inv.role]}{inv.group_name ? ` · ${inv.group_name}` : ''}
      </div>
      {e && <p className="alert" role="alert">{e}</p>}
      <form action={activate} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <input type="hidden" name="token" value={token} />
        <label className="field">Elige tu contraseña<input name="password" type="password" autoComplete="new-password" minLength={10} required /></label>
        <label className="field">Repite la contraseña<input name="confirm" type="password" autoComplete="new-password" required /></label>
        <p className="muted small">Mínimo 10 caracteres. Solo tú la conocerás: el centro no puede verla.</p>
        <button className="btn" type="submit">Activar cuenta</button>
      </form>
      <p className="muted small">El enlace caduca el {new Date(inv.expires_at).toLocaleDateString('es-ES', { timeZone: 'Europe/Madrid' })} y sirve una sola vez.</p>
    </AuthCard>
  )
}
