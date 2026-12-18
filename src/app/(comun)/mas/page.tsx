import Link from 'next/link'
import { Icon } from '@/components/Icon'
import { signOut, toggleLocale } from '@/components/Shell'
import { requireRole } from '@/lib/auth'
import { t } from '@/lib/i18n'
import { navFor } from '@/lib/nav'

/** «Más» en el móvil: todas las secciones del rol y la cuenta. */
export default async function Mas() {
  const me = await requireRole()
  const L = t(me.locale)
  return (
    <>
      <div className="page-head"><div><h1>{L.mas}</h1><p className="sub">Accede a todas las secciones de tu espacio.</p></div></div>
      {navFor(me.role, me.locale).map((g) => (
        <section key={g.label} className="card flush">
          <h2 className="card-head">{g.label}</h2>
          <ul className="list menu-list">{g.items.map((i) => (
            <li key={i.href}><Link href={i.href}><span className="tile-ico"><Icon name={i.icon} /></span><b>{i.label}</b><Icon name="chevron" size={18} /></Link></li>
          ))}</ul>
        </section>
      ))}
      <section className="card flush">
        <h2 className="card-head">Cuenta</h2>
        <ul className="list menu-list">
          <li><form action={toggleLocale}><input type="hidden" name="locale" value={me.locale === 'eu' ? 'es' : 'eu'} />
            <button type="submit"><span className="tile-ico"><Icon name="globe" /></span><b>{L.idioma}</b><Icon name="chevron" size={18} /></button></form></li>
          <li><form action={signOut}>
            <button type="submit"><span className="tile-ico"><Icon name="logout" /></span><b>{L.salir}</b><Icon name="chevron" size={18} /></button></form></li>
        </ul>
      </section>
    </>
  )
}
