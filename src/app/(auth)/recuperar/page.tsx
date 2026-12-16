import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { AuthCard } from '@/components/AuthCard'
import { db } from '@/lib/supabase'

async function requestReset(formData: FormData) {
  'use server'
  const origin = (await headers()).get('origin') ?? process.env.NEXT_PUBLIC_SITE_URL
  await (await db()).auth.resetPasswordForEmail(String(formData.get('email') ?? '').trim().toLowerCase(), {
    redirectTo: `${origin}/auth/callback?next=/auth/nueva-clave`,
  })
  redirect('/recuperar?sent=1') // siempre el mismo mensaje, exista o no la cuenta
}

export default async function Recuperar({ searchParams }: PageProps<'/recuperar'>) {
  const { sent } = await searchParams
  return (
    <AuthCard title="Recupera tu contraseña">
      {sent ? (
        <p className="success">Si el correo tiene cuenta en ALMI CAMPUS, te hemos enviado un enlace para elegir una contraseña nueva.</p>
      ) : (
        <form action={requestReset} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label className="field">Correo<input name="email" type="email" autoComplete="email" required /></label>
          <button className="btn" type="submit">Enviar enlace</button>
        </form>
      )}
      <a href="/login" className="small">Volver a iniciar sesión</a>
    </AuthCard>
  )
}
