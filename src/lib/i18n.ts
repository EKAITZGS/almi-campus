// Textos de la interfaz en castellano y euskera.
// El euskera está pendiente de revisión por una persona nativa del centro.
const es = {
  hoy: 'Hoy', horario: 'Horario', calendario: 'Calendario', asignaturas: 'Asignaturas', salir: 'Salir',
  inicio: 'Inicio', grupos: 'Mis grupos', nuevoEvento: 'Nuevo evento', usuarios: 'Usuarios e invitaciones',
  estructura: 'Ciclos, grupos y asignaturas', horarios: 'Horarios', calCentro: 'Calendario del centro',
  convalidaciones: 'Convalidaciones', auditoria: 'Auditoría', idioma: 'Euskaraz', avisos: 'Avisos', familia: 'Seguimiento', cuentas: 'Cuentas',
  secCampus: 'Campus', secComunicacion: 'Comunicación', secGestion: 'Gestión', mas: 'Más',
  rol: { admin: 'Administración', secretaria: 'Secretaría', profesor: 'Profesorado', alumno: 'Alumnado', familia: 'Familia' },
}
const eu: typeof es = {
  hoy: 'Gaur', horario: 'Ordutegia', calendario: 'Egutegia', asignaturas: 'Irakasgaiak', salir: 'Irten',
  inicio: 'Hasiera', grupos: 'Nire taldeak', nuevoEvento: 'Gertaera berria', usuarios: 'Erabiltzaileak eta gonbidapenak',
  estructura: 'Zikloak, taldeak eta irakasgaiak', horarios: 'Ordutegiak', calCentro: 'Ikastetxeko egutegia',
  convalidaciones: 'Baliozkotzeak', auditoria: 'Auditoria', idioma: 'En castellano', avisos: 'Oharrak', familia: 'Jarraipena', cuentas: 'Kontuak',
  secCampus: 'Campusa', secComunicacion: 'Komunikazioa', secGestion: 'Kudeaketa', mas: 'Gehiago',
  rol: { admin: 'Administrazioa', secretaria: 'Idazkaritza', profesor: 'Irakasleak', alumno: 'Ikasleak', familia: 'Familia' },
}
export type Locale = 'es' | 'eu'
export const t = (locale: Locale) => (locale === 'eu' ? eu : es)
