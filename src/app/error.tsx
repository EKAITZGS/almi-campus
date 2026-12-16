'use client'

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="main" style={{ margin: '0 auto' }}>
      <h1>Algo ha fallado</h1>
      <p className="muted">No se ha perdido nada de lo que ya estaba guardado. Prueba otra vez; si sigue pasando, avisa en secretaría.</p>
      <div><button className="btn" onClick={reset}>Reintentar</button></div>
    </main>
  )
}
