import { redirect } from 'next/navigation'
import { AuthCard } from '@/components/AuthCard'
import { passwordProblem } from '@/lib/password'
import { db } from '@/lib/supabase'

async function setPassword(formData: FormData) {
  'use server'
  const password = String(formData.get('password') ?? '')
  const problem = passwordProblem(password, String(formData.get('confirm') ?? ''))
  if (problem) redirect(`/auth/nueva-clave?e=${encodeURIComponent(problem)}`)
  const supabase = await db()
  const { error } = await supabase.auth.updateUser({ password })
  if (error) redirect('/auth/nueva-clave?e=No%20se%20pudo%20cambiar.%20Pide%20otro%20enlace.')
  await supabase.auth.signOut()
  redirect('/login?ok=1')
}

export default async function NuevaClave({ searchParams }: PageProps<'/auth/nueva-clave'>) {
  const { e } = await searchParams
  return (
    <AuthCard title="Elige una contraseña nueva">
      {e && <p className="alert" role="alert">{e}</p>}
      <form action={setPassword} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label className="field">Contraseña nueva<input name="password" type="password" autoComplete="new-password" minLength={10} required /></label>
        <label className="field">Repite la contraseña<input name="confirm" type="password" autoComplete="new-password" required /></label>
        <p className="muted small">Mínimo 10 caracteres. Mejor una frase que una palabra.</p>
        <button className="btn" type="submit">Guardar</button>
      </form>
    </AuthCard>
  )
}
