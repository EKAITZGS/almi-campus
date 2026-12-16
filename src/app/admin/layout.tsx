import { Shell } from '@/components/Shell'
import { requireRole } from '@/lib/auth'

export default async function AdminLayout({ children }: LayoutProps<'/admin'>) {
  const me = await requireRole('admin', 'secretaria')
  return <Shell me={me}>{children}</Shell>
}
