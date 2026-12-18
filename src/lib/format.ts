export const DAYS = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes']
const TZ = 'Europe/Madrid'
export const hm = (t: string) => t.slice(0, 5)
export const fDate = (d: string | Date) => new Date(d).toLocaleDateString('es-ES', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' })
export const fDateTime = (d: string | Date) => new Date(d).toLocaleString('es-ES', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
/** Fecha de hoy en Bilbao, AAAA-MM-DD. */
export const todayISO = () => new Date().toLocaleDateString('sv-SE', { timeZone: TZ })
/** 1 = lunes … 7 = domingo, en Bilbao. */
export const isoWeekday = (d = new Date()) => ((new Date(d.toLocaleString('en-US', { timeZone: TZ })).getDay() + 6) % 7) + 1
export const KIND: Record<string, string> = {
  examen: 'Examen', recuperacion: 'Recuperación', parcial: 'Parcial', entrega: 'Entrega', practica: 'Práctica',
  lectivo: 'Lectivo', festivo: 'Festivo', no_lectivo: 'No lectivo', vacaciones: 'Vacaciones', evaluacion: 'Evaluación', aviso: 'Aviso',
}
/** Texto del error de la base de datos para personas. */
export function dbError(message: string) {
  const known: Record<string, string> = {
    horario_con_problemas: 'El horario tiene celdas por revisar o un profesor en dos clases a la vez.',
    calendario_con_dudas: 'Quedan fechas marcadas como dudosas. Revísalas antes de publicar.',
    solo_administracion: 'Solo administración puede cambiar ese dato.',
  }
  const key = Object.keys(known).find((k) => message.includes(k))
  return key ? known[key] : message.includes('row-level security') ? 'No tienes permiso para hacer eso.' : 'No se pudo guardar. Revisa los datos.'
}
/** "2026-12-20T23:59" (hora de Bilbao, como lo da un datetime-local) → ISO en UTC. El servidor puede estar en UTC. */
export function madridToISO(local: string): string | null {
  const guess = new Date(`${local}Z`)
  if (Number.isNaN(guess.getTime())) return null
  const asMadrid = new Date(guess.toLocaleString('en-US', { timeZone: TZ }))
  const asUtc = new Date(guess.toLocaleString('en-US', { timeZone: 'UTC' }))
  return new Date(guess.getTime() - (asMadrid.getTime() - asUtc.getTime())).toISOString()
}
/** Hora actual en Bilbao, "HH:MM" (comparable con hm() de las franjas). */
export const nowHm = () => new Date().toLocaleTimeString('es-ES', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false })
/** "Miércoles, 16 de diciembre de 2026" en Bilbao. */
export const fLong = (d = new Date()) => { const s = d.toLocaleDateString('es-ES', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); return s[0].toUpperCase() + s.slice(1) }
/** Saludo según la hora de Bilbao. */
export const greeting = () => { const h = Number(nowHm().slice(0, 2)); return h < 14 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches' }
