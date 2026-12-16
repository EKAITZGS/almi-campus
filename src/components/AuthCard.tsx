import type { ReactNode } from 'react'

/** Tarjeta centrada para login, activación y recuperación. */
export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 16 }}>
      <div className="card" style={{ width: '100%', maxWidth: 420, gap: 16 }}>
        <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--indigo)' }}>ALMI <span style={{ color: 'var(--cyan-text)' }}>CAMPUS</span></div>
        <h1 style={{ fontSize: 22 }}>{title}</h1>
        {children}
      </div>
    </main>
  )
}
