import type { IconName } from '@/components/Icon'
import type { Role } from './auth'
import { t, type Locale } from './i18n'

export type NavItem = { href: string; label: string; icon: IconName }
export type NavGroup = { label: string; items: NavItem[] }

/** Menú de cada rol, por secciones, como en los diseños. Solo enlaza pantallas que existen. */
export function navFor(role: Role, locale: Locale): NavGroup[] {
  const L = t(locale)
  const comm: NavItem = { href: '/avisos', label: L.avisos, icon: 'bell' }
  switch (role) {
    case 'alumno': return [
      { label: L.secCampus, items: [
        { href: '/hoy', label: L.inicio, icon: 'home' }, { href: '/horario', label: L.horario, icon: 'clock' },
        { href: '/calendario', label: L.calendario, icon: 'calendar' }, { href: '/asignaturas', label: L.asignaturas, icon: 'book' },
        { href: '/convalidaciones', label: L.convalidaciones, icon: 'file' }] },
      { label: L.secComunicacion, items: [comm] },
    ]
    case 'profesor': return [
      { label: L.secCampus, items: [
        { href: '/profesor', label: L.inicio, icon: 'home' }, { href: '/profesor/eventos/nuevo', label: L.nuevoEvento, icon: 'plus' },
        { href: '/calendario', label: L.calendario, icon: 'calendar' }] },
      { label: L.secComunicacion, items: [comm] },
    ]
    case 'familia': return [
      { label: L.secCampus, items: [
        { href: '/familia', label: L.familia, icon: 'heart' }, { href: '/calendario', label: L.calendario, icon: 'calendar' }] },
      { label: L.secComunicacion, items: [comm] },
    ]
    default: return [
      { label: L.secCampus, items: [
        { href: '/admin', label: L.inicio, icon: 'home' }, { href: '/admin/invitaciones', label: L.usuarios, icon: 'users' },
        { href: '/admin/estructura', label: L.estructura, icon: 'layers' }, { href: '/admin/horarios', label: L.horarios, icon: 'clock' },
        { href: '/admin/calendario', label: L.calCentro, icon: 'calendar' }, { href: '/admin/convalidaciones', label: L.convalidaciones, icon: 'file' }] },
      { label: L.secComunicacion, items: [comm] },
      { label: L.secGestion, items: [
        { href: '/admin/usuarios', label: L.cuentas, icon: 'user' }, { href: '/admin/auditoria', label: L.auditoria, icon: 'shield' }] },
    ]
  }
}

/** Página actual: el enlace del menú cuyo destino encaja mejor con la ruta. */
export function currentItem(groups: NavGroup[], path: string) {
  return groups.flatMap((g) => g.items)
    .filter((i) => path === i.href || path.startsWith(i.href + '/'))
    .sort((a, b) => b.href.length - a.href.length)[0]
}
