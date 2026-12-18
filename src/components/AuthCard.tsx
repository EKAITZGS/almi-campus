import type { ReactNode } from 'react'
import { Brand } from '@/components/Brand'
import { Icon } from '@/components/Icon'

/** Pantallas de acceso (login, activación, recuperación): panel de marca a la izquierda y formulario a la derecha. */
export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="auth">
      <aside className="auth-hero" aria-hidden="true">
        <div><p className="auth-claim">Tu formación, en un solo lugar.</p>
          <p>Accede a tus clases, materiales y comunicaciones del Centro de Estudios ALMI.</p></div>
      </aside>
      <main className="auth-form">
        <div className="auth-box">
          <Brand />
          <h1>{title}</h1>
          {children}
          <p className="small muted auth-note"><Icon name="lock" size={16} />Acceso exclusivo para la comunidad educativa de ALMI.</p>
        </div>
      </main>
    </div>
  )
}
