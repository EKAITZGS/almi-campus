import { redirect } from 'next/navigation'
import { AuthCard } from '@/components/AuthCard'
import { db } from '@/lib/supabase'

async function login(formData: FormData) {
  'use server'
  const supabase = await db()
  const { error } = await supabase.auth.signInWithPassword({
    email: String(formData.get('email') ?? '').trim().toLowerCase(),
    password: String(formData.get('password') ?? ''),
  })
  // Mismo mensaje para correo inexistente y contraseña errónea: no revela quién tiene cuenta.
  redirect(error ? '/login?e=1' : '/')
}

export default async function Login({ searchParams }: PageProps<'/login'>) {
  const { e, ok } = await searchParams
  return (
    <AuthCard title="Inicia sesión">
      {e && <p className="alert" role="alert">Correo o contraseña incorrectos.</p>}
      {ok && <p className="success">Contraseña cambiada. Ya puedes entrar.</p>}
      <form action={login} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label className="field">Correo<input name="email" type="email" autoComplete="email" required /></label>
        <label className="field">Contraseña<input name="password" type="password" autoComplete="current-password" required /></label>
        <button className="btn" type="submit">Entrar</button>
      </form>
      <a href="/recuperar" className="small">He olvidado mi contraseña</a>
      <p className="note">No hay registro abierto. Si eres del centro y no tienes acceso, pide una invitación en secretaría.</p>
    </AuthCard>
  )
}
