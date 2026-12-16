/** Mensaje tras una acción, leído de ?ok= o ?e= en la URL. */
export function Flash({ ok, e }: { ok?: string | string[]; e?: string | string[] }) {
  if (e) return <p className="alert" role="alert">{String(e)}</p>
  if (ok) return <p className="success" role="status">{String(ok)}</p>
  return null
}
