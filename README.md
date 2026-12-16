# ALMI CAMPUS

Plataforma privada del Centro de Estudios Almi (Bilbao) para alumnado, profesorado y administración. Sustituye a Esemtia.

- **Sin registro público.** Solo se entra con una invitación personal: va ligada a un correo, caduca en 7 días, sirve una sola vez y se puede anular. Cada persona elige su contraseña; no hay contraseña compartida.
- **Los permisos los aplica la base de datos** (Row Level Security de Postgres), no solo la interfaz. Un alumno no puede leer datos de otro aunque manipule las peticiones.
- **Convalidaciones de verdad.** Una asignatura convalidada desaparece del horario, el calendario, las tareas, los apuntes y las listas de ese alumno.

## Qué hace

| Rol | Pantallas |
|---|---|
| Alumnado | Hoy (clases y próximas dos semanas), Horario semanal, Calendario, Asignaturas (exámenes, tareas, apuntes, notas, faltas y petición de justificación con justificante), Entrega de tareas, Solicitud de convalidación con documento, Avisos |
| Profesorado | Inicio (clases de hoy, grupos, próximos eventos), Pasar lista, Justificaciones pendientes, Notas por evaluación (borrador o publicadas), Apuntes, Tareas y corrección, Nuevo examen / entrega / recuperación (con alumnos concretos, con aviso), Calendario, Avisos |
| Familias | Seguimiento de cada hijo/a vinculado: notas publicadas, faltas y petición de justificación; Avisos |
| Administración y secretaría | Resumen, Usuarios e invitaciones (también familias, ligadas a un alumno), Cuentas (desactivar y reactivar sin borrar datos), Ciclos → grupos → asignaturas y profesorado, Horarios (Excel o foto/PDF → borrador → revisión → publicar), Calendario del centro (PDF → borrador → revisión → publicar), Convalidaciones, Auditoría |

Los avisos (examen nuevo, tarea corregida, nota publicada, justificación revisada) aparecen dentro de la plataforma, en el menú «Avisos», y también llegan por correo (solo el aviso y el enlace: ni notas ni motivos viajan por correo). La web se puede instalar en el móvil o el ordenador como una app; sin conexión muestra un aviso y, por privacidad, no guarda datos en el dispositivo.

Interfaz en castellano y euskera (botón en el menú). El euskera está pendiente de revisar por una persona nativa del centro.

## Tecnología

Next.js 16 (App Router, Server Actions) · Supabase (Postgres con RLS, Auth, Storage privado) · Resend para correo · Claude (`claude-opus-5-5`) para leer horarios y calendarios desde foto o PDF · Vitest + PGlite para probar los permisos.

```
supabase/migrations/   esquema, RLS, funciones y buckets privados
src/proxy.ts           sesión y redirección a /login
src/lib/               auth, supabase, invitaciones, correo, importación de horarios, fechas
src/app/(auth)/        login, recuperar contraseña, activar invitación
src/app/(alumno)/      hoy, horario, asignaturas, tareas
src/app/profesor/      panel, clase, eventos, corrección
src/app/admin/         administración
tests/                 permisos (38), importación de Excel, fechas y contraseñas
```

## Puesta en marcha

1. **Supabase**: crea un proyecto en una región de la UE. En *Authentication → Sign In / Providers* desactiva «Allow new users to sign up». En *URL Configuration* pon la URL del sitio y añade `https://TU-DOMINIO/auth/callback` a las redirecciones.
2. **Base de datos**: aplica las migraciones en orden (`supabase db push`, o pega cada archivo de `supabase/migrations/` en el editor SQL).
3. **Variables**: copia `.env.example` a `.env.local` y rellénalo. La clave `SUPABASE_SERVICE_ROLE_KEY` es solo de servidor: no la pongas nunca en variables `NEXT_PUBLIC_`.
4. **Primera persona administradora** (como no hay registro, se crea a mano una sola vez): en Supabase, *Authentication → Users → Add user*, con su correo y una contraseña temporal que cambiará después. Luego, en el editor SQL:
   ```sql
   insert into profiles (id, full_name, email, role)
   select id, 'Nombre Apellido', email, 'admin' from auth.users where email = 'correo@almi.eus';
   ```
   A partir de ahí, todo el mundo entra por invitación desde *Usuarios e invitaciones*.
5. **Correo**: en Resend verifica el dominio (registros DNS de `almi.eus`) y pon `RESEND_API_KEY` y `MAIL_FROM`. Sin clave, en desarrollo el enlace de invitación sale en la consola.
6. **Lectura de horarios y calendarios**: pon `ANTHROPIC_API_KEY`. Sin ella, la importación por Excel funciona igual.
7. `npm install`, `npm run dev`. Para producción, despliega en Vercel (región `fra1` o `cdg1`) con las mismas variables.

## Comprobaciones

```bash
npm test            # 44 pruebas: permisos en Postgres real (PGlite), importación, fechas, contraseñas
npm run typecheck
npm run lint
npm run build
```

Las pruebas de permisos cargan las migraciones reales y comprueban, entre otras cosas, que:
- un alumno no ve grupos ni compañeros ajenos, ni nada de una asignatura convalidada;
- un profesor solo crea exámenes en asignaturas que imparte, y una recuperación solo llega a los alumnos marcados;
- nadie entrega fuera de plazo ni se pone nota, ni lee el archivo entregado por otro;
- las invitaciones solo las crea administración, sirven una vez, caducan y su token no queda en la auditoría;
- no se publica un horario con celdas dudosas ni con un profesor en dos clases a la vez;
- una familia solo ve a su hijo/a; las notas no se ven hasta publicarlas; solo se pide justificar una falta propia y solo el profesor de esa asignatura la acepta;
- los avisos de una recuperación llegan solo a sus destinatarios y nadie lee avisos ajenos;
- un justificante solo lo leen su alumno, su familia, administración y el profesor de esa asignatura;
- el alumno pide una convalidación pendiente, pero no se la puede aprobar.

## Pendiente (necesita al centro)

- Crear las cuentas de Supabase, Vercel, Resend y Anthropic, el dominio y el DNS (los datos de facturación son del centro).
- Revisión de protección de datos (RGPD/LOPDGDD) con la persona delegada: registro de actividades, contratos de encargo con Supabase, Vercel, Resend y Anthropic, y texto informativo para las familias y el alumnado.
- **No meter datos reales de alumnos** hasta haber probado en el entorno real los permisos, las copias de seguridad y su restauración (Supabase: plan con PITR o copias programadas).
- Revisar el euskera.
- Probar la lectura automática con horarios y calendarios reales del centro.

## Pendiente (desarrollo)

No está hecho todavía: notificaciones push del móvil (hacen falta claves propias del centro), consulta de datos sin conexión (descartada a propósito por privacidad) y pruebas de extremo a extremo en navegador, que necesitan el proyecto de Supabase real.
