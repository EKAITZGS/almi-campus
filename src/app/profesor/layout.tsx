import { Shell } from '@/components/Shell'
import { requireRole } from '@/lib/auth'

export default async function ProfesorLayout({ children }: LayoutProps<'/profesor'>) {
  const me = await requireRole('profesor')
  return <Shell me={me}>{children}</Shell>
}
