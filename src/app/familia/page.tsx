import { Flash } from '@/components/Flash'
import { StudentRecord } from '@/components/StudentRecord'
import { requireRole } from '@/lib/auth'
import { db } from '@/lib/supabase'

export default async function Familia({ searchParams }: PageProps<'/familia'>) {
  const me = await requireRole('familia')
  const sp = await searchParams
  const supabase = await db()
  const { data: links } = await supabase.from('guardians').select('student_id').eq('guardian_id', me.id)
  const ids = (links ?? []).map((l) => l.student_id)
  const { data: kids } = ids.length ? await supabase.from('profiles').select('id, full_name').in('id', ids).order('full_name') : { data: [] }
  return (
    <>
      <h1>Seguimiento</h1>
      <Flash ok={sp.ok} e={sp.e} />
      {kids?.length ? kids.map((k) => (
        <div key={k.id} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h2>{k.full_name}</h2>
          <StudentRecord studentId={k.id} back="/familia" />
        </div>
      )) : <p className="muted">Tu cuenta aún no está vinculada a ningún alumno. Pídelo en secretaría.</p>}
    </>
  )
}
