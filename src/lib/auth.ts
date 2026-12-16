import 'server-only'
import { redirect } from 'next/navigation'
import { cache } from 'react'
import { db } from './supabase'

export type Role = 'admin' | 'secretaria' | 'profesor' | 'alumno' | 'familia'
export type Profile = { id: string; full_name: string; email: string; role: Role; locale: 'es' | 'eu' }

/** Usuario actual con su perfil, o null. Una sola consulta por petición. */
export const getMe = cache(async (): Promise<Profile | null> => {
  const supabase = await db()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data } = await supabase.from('profiles').select('id, full_name, email, role, locale').eq('id', user.id).eq('active', true).single()
  return (data as Profile) ?? null
})

/** Exige sesión y uno de los roles; si no, redirige. La base de datos vuelve a comprobarlo (RLS). */
export async function requireRole(...roles: Role[]): Promise<Profile> {
  const me = await getMe()
  if (!me) redirect('/login')
  if (roles.length && !roles.includes(me.role)) redirect(homeFor(me.role))
  return me
}

export const isStaff = (r: Role) => r === 'admin' || r === 'secretaria'

export function homeFor(role: Role) {
  return role === 'alumno' ? '/hoy' : role === 'profesor' ? '/profesor' : role === 'familia' ? '/familia' : '/admin'
}
