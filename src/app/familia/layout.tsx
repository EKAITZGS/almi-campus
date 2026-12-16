import { Shell } from '@/components/Shell'
import { requireRole } from '@/lib/auth'

export default async function FamiliaLayout({ children }: { children: React.ReactNode }) {
  const me = await requireRole('familia')
  return <Shell me={me}>{children}</Shell>
}
