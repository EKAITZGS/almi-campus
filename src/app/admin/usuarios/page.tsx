import { redirect } from 'next/navigation'
import { Flash } from '@/components/Flash'
import { requireRole } from '@/lib/auth'
import { dbError } from '@/lib/format'
import { db, serviceDb } from '@/lib/supabase'

const ROLE: Record<string, string> = { admin: 'Administración', secretaria: 'Secretaría', profesor: 'Profesor/a', alumno: 'Alumno/a', familia: 'Familia' }

async function setActive(formData: FormData) {
  'use server'
  const me = await requireRole('admin', 'secretaria')
  const back = (q: string) => redirect(`/admin/usuarios?${q}`)
  const id = String(formData.get('id'))
  const active = formData.get('active') === 'true'
  if (id === me.id) back('e=No puedes desactivar tu propia cuenta.')
  const supabase = await db()
  const { data: target } = await supabase.from('profiles').select('role').eq('id', id).single()
  if (target?.role === 'admin' && me.role !== 'admin') back('e=Solo administración puede desactivar a otra persona administradora.')
  const { error } = await supabase.from('profiles').update({ active }).eq('id', id)
  if (error) back(`e=${encodeURIComponent(dbError(error.message))}`)
  // Además de perder permisos en la base de datos, no puede volver a iniciar sesión.
  const ban = await serviceDb().auth.admin.updateUserById(id, { ban_duration: active ? 'none' : '876000h' })
  back(ban.error ? 'e=Cuenta desactivada en la plataforma, pero no se pudo bloquear el inicio de sesión. Reinténtalo.'
    : `ok=${active ? 'Cuenta reactivada.' : 'Cuenta desactivada.'}`)
}

export default async function Usuarios({ searchParams }: PageProps<'/admin/usuarios'>) {
  const sp = await searchParams
  const q = typeof sp.q === 'string' ? sp.q.trim() : ''
  let query = (await db()).from('profiles').select('id, full_name, email, role, active').order('full_name').limit(300)
  if (q) query = query.or(`full_name.ilike.%${q.replace(/[%,()]/g, '')}%,email.ilike.%${q.replace(/[%,()]/g, '')}%`)
  const { data: people } = await query
  return (
    <>
      <h1>Cuentas</h1>
      <Flash ok={sp.ok} e={sp.e} />
      <form className="row" method="get">
        <label className="field" style={{ flex: 1 }}>Buscar por nombre o correo<input name="q" defaultValue={q} /></label>
        <button className="btn secondary" type="submit" style={{ alignSelf: 'end' }}>Buscar</button>
      </form>
      <table className="t">
        <thead><tr><th>Persona</th><th>Rol</th><th>Estado</th><th></th></tr></thead>
        <tbody>{(people ?? []).map((p) => (
          <tr key={p.id}>
            <td>{p.full_name}<br /><span className="muted small">{p.email}</span></td>
            <td>{ROLE[p.role]}</td>
            <td><span className={`chip ${p.active ? 'ok' : 'err'}`}>{p.active ? 'Activa' : 'Desactivada'}</span></td>
            <td><form action={setActive}>
              <input type="hidden" name="id" value={p.id} /><input type="hidden" name="active" value={String(!p.active)} />
              <button className={`btn ${p.active ? 'danger' : 'secondary'}`} type="submit">{p.active ? 'Desactivar' : 'Reactivar'}</button>
            </form></td>
          </tr>
        ))}</tbody>
      </table>
      <p className="muted small">Desactivar no borra nada: notas, faltas y entregas se conservan y la cuenta se puede reactivar.</p>
    </>
  )
}
