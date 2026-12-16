import 'server-only'

type Mail = { to: string; subject: string; html: string; text: string }

/**
 * Envía con Resend. Sin RESEND_API_KEY (desarrollo) escribe el correo en la consola
 * para poder copiar el enlace; en producción la clave es obligatoria.
 */
export async function sendMail(mail: Mail) {
  const key = process.env.RESEND_API_KEY
  if (!key) {
    if (process.env.NODE_ENV === 'production') throw new Error('Falta RESEND_API_KEY')
    console.info(`[correo de desarrollo] Para: ${mail.to}\n${mail.subject}\n${mail.text}`)
    return
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.MAIL_FROM ?? 'ALMI CAMPUS <campus@almi.eus>', ...mail }),
  })
  if (!res.ok) throw new Error(`No se pudo enviar el correo (${res.status})`)
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

export function invitationMail(name: string, link: string, expires: Date): Omit<Mail, 'to'> {
  const date = expires.toLocaleDateString('es-ES', { timeZone: 'Europe/Madrid' })
  const text = `Hola, ${name}:\n\nEl Centro de Estudios Almi te ha invitado a ALMI CAMPUS.\nActiva tu cuenta y elige tu contraseña aquí:\n${link}\n\nEl enlace es personal, sirve una sola vez y caduca el ${date}.\nSi no esperabas este correo, ignóralo.`
  const html = `<p>Hola, ${esc(name)}:</p><p>El Centro de Estudios Almi te ha invitado a <b>ALMI CAMPUS</b>.</p>
<p><a href="${esc(link)}" style="display:inline-block;padding:12px 20px;background:#32217E;color:#fff;border-radius:8px;text-decoration:none">Activar mi cuenta</a></p>
<p>El enlace es personal, sirve una sola vez y caduca el ${date}.</p><p style="color:#5B5670">Si no esperabas este correo, ignóralo.</p>`
  return { subject: 'Activa tu cuenta de ALMI CAMPUS', text, html }
}
