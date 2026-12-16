import { Shell } from '@/components/Shell'
import { requireRole } from '@/lib/auth'

export default async function ComunLayout({ children }: { children: React.ReactNode }) {
  const me = await requireRole()
  return <Shell me={me}>{children}</Shell>
}
