import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="main" style={{ margin: '0 auto' }}>
      <h1>No encontrado</h1>
      <p className="muted">Esta página no existe o no tienes acceso a ella.</p>
      <div><Link className="btn" href="/">Ir al inicio</Link></div>
    </main>
  )
}
