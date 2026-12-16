import 'server-only'
import { sendMail } from './email'
import { serviceDb } from './supabase'

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/**
 * Manda por correo los avisos que aún no han salido. Se llama con after() tras una acción que crea avisos.
 * Primero los marca (así dos llamadas a la vez no duplican correos) y luego envía.
 * El correo solo dice qué ha pasado y enlaza a la plataforma: ni notas ni motivos viajan por correo.
 */
export async function mailPendingNotifications() {
  const admin = serviceDb()
  const { data: claimed } = await admin.from('notifications').update({ emailed_at: new Date().toISOString() })
    .is('emailed_at', null).select('title, link, user_id')
  if (!claimed?.length) return
  const { data: people } = await admin.from('profiles').select('id, email, full_name').eq('active', true)
    .in('id', [...new Set(claimed.map((n) => n.user_id))])
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? ''
  for (const p of people ?? []) {
    const mine = claimed.filter((n) => n.user_id === p.id)
    const items = mine.map((n) => `${n.title}: ${site}${n.link ?? '/avisos'}`)
    try {
      await sendMail({
        to: p.email,
        subject: mine.length === 1 ? `ALMI CAMPUS · ${mine[0].title}` : `ALMI CAMPUS · ${mine.length} avisos nuevos`,
        text: `Hola, ${p.full_name}:\n\n${items.join('\n')}\n\nEntra en ALMI CAMPUS para verlo.`,
        html: `<p>Hola, ${esc(p.full_name)}:</p><ul>${mine.map((n) =>
          `<li><a href="${esc(site + (n.link ?? '/avisos'))}">${esc(n.title)}</a></li>`).join('')}</ul><p>Entra en ALMI CAMPUS para verlo.</p>`,
      })
    } catch (e) {
      console.error('Aviso por correo no enviado', e) // el aviso sigue visible dentro de la plataforma
    }
  }
}
