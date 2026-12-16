import { Shell } from '@/components/Shell'
import { requireRole } from '@/lib/auth'

export default async function AlumnoLayout({ children }: { children: React.ReactNode }) {
  const me = await requireRole('alumno')
  return <Shell me={me}>{children}</Shell>
}
