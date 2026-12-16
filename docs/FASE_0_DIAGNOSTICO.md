# ALMI CAMPUS — Fase 0: diagnóstico y plan

Fecha: 15/12/2026 · Punto de partida: proyecto nuevo, sin repositorio previo.

---

## 1. Qué existe y qué falta

**Existe**
- La especificación del kit: `MASTER_PROMPT`, `DESIGN_BRIEF`, el checklist y 3 imágenes de referencia.
- La web pública https://almi.eus/ (WordPress), analizada el 15/12/2026.
- Un tenant de **Microsoft 365** en `almi.eus`: la cabecera de la web enlaza a `login.microsoftonline.com/?whr=almi.eus`.

**No existe**: código, base de datos, infraestructura, dominio del campus, cuentas de servicio ni datos. Todo está por construir.

### Datos del centro verificados en almi.eus

| Dato | Valor | Fuente |
|---|---|---|
| Nombre | Centro de Estudios Almi (ALMI BILBAO S.A.L.) | portada, /contacto/ |
| Tipo | Privado, concertado y homologado por el Dpto. de Educación (Gobierno Vasco) | portada |
| Sede | Avda. Lehendakari Aguirre 29-1º, 48014 Bilbao (Deusto) | /contacto/ |
| Idiomas de la web | es / eu / en | selector de idioma |
| Ramas | Administrativa, informática y sanitaria | portada |

### Oferta formativa publicada en la web

| Nivel | Ciclo | Notas |
|---|---|---|
| Grado Básico | Servicios Administrativos (Administración y Gestión) | Alumnado de **15–17 años**, 2 cursos, Dual General |
| Grado Medio | Sistemas Microinformáticos y Redes (SMR) | |
| Grado Medio | Gestión Administrativa (GA) | |
| Grado Medio | Cuidados Auxiliares de Enfermería (CAE) | |
| Especialización | CAE en Salud Mental | |
| Grado Superior | Desarrollo de Aplicaciones Multiplataforma (DAM) | |
| Grado Superior | Administración y Finanzas (AF) | |
| Grado Superior | Administración de Sistemas Informáticos en Red (ASIR) | |
| ¿Grado Superior? | Dietética | Aparece en la oferta pero no en /grado-superior/. **Sin confirmar** |
| ¿Especialización? | "ICloud Native" | Aparece en la oferta sin página propia. **Sin confirmar** |
| Empleo | Formación para el empleo (Lanbide / Hobetuz) | ¿Entra en el campus? **Sin confirmar** |

Términos que usa el centro: *ciclos formativos, Grado Básico/Medio/Superior, Programa de Especialización, alumnado, FCT / Formación en Empresa (Dual)*. En euskera: *heziketa zikloak, ikasleria, ikastetxea*. La web no usa la palabra "módulo", pero es el término legal de FP para las asignaturas. La interfaz dirá "módulo" si el centro lo confirma.

**Pendiente para la Fase 1**: no he podido leer el CSS de la web, así que todavía no tengo los colores ni las tipografías oficiales. El logo público es un JPG de 2018 (`/wp-content/uploads/2018/06/logo-Almi.jpg`) y hará falta una versión vectorial.

---

## 2. Problemas y riesgos

| # | Riesgo | Impacto | Mitigación propuesta |
|---|---|---|---|
| R1 | **Datos de menores** (Grado Básico, 15–17 años) y datos sensibles: asistencia, justificantes médicos, notas | Alto (RGPD, LOPDGDD) | Hacer la evaluación de impacto (EIPD) con la persona delegada de protección de datos **antes** de cargar datos reales. Minimizar datos, permisos por campo y registro de quién consulta los justificantes. |
| R2 | Transferencias internacionales: hosting, correo y OCR con proveedores de EE. UU. | Alto | Datos en región UE (Frankfurt o Irlanda), contratos de encargado del tratamiento (DPA) y cláusulas contractuales tipo. Al OCR solo se envían horarios y calendarios, nunca documentos del alumnado. |
| R3 | **Alcance**: 61 pantallas y 16 fases. Riesgo de muchos módulos a medias | Alto | Entregar por cortes verticales completos (ver §5). Un módulo no se cierra hasta que tenga backend, permisos y pruebas. |
| R4 | **Duplicar sistemas existentes**: las capturas de referencia son de Esemtia, lo que sugiere que se usa hoy. Si notas y asistencia oficiales siguen en Esemtia, el profesorado registraría todo dos veces | Alto | Decidir qué sistema es la fuente oficial de cada dato (ver §6). |
| R5 | Fiabilidad del OCR con fotos de horarios | Medio | La revisión humana ya es obligatoria en la especificación. Excel/CSV se leen directamente, sin OCR. Cada campo lleva su nivel de confianza. |
| R6 | Push en iPhone | Medio | Solo funciona con la PWA instalada (iOS 16.4+). Correo y avisos internos como respaldo. |
| R7 | Entregabilidad del correo de invitación | Medio | Enviar desde un subdominio de `almi.eus` con SPF/DKIM/DMARC. Necesita acceso al DNS. |
| R8 | Sincronización offline de operaciones oficiales | Medio | V1: offline solo en lectura (horario, materiales descargados). La cola de escritura offline (asistencia) va en una fase posterior. |
| R9 | Calidad del euskera | Medio | Todos los textos de interfaz centralizados en archivos de traducción, con revisión nativa antes de producción. |
| R10 | Operación tras el lanzamiento: copias, incidencias, alta de usuarios cada curso | Medio | Documentar la operación y probar restauraciones. Hay que nombrar a una persona responsable en el centro. |
| R11 | Microsoft 365 ya existe | Oportunidad | Se podría ofrecer "Entrar con Microsoft" como opción, solo para cuentas ya invitadas. Ver §6. |

---

## 3. Arquitectura recomendada

Un único proyecto TypeScript, sencillo de mantener por un equipo pequeño:

| Capa | Elección | Por qué |
|---|---|---|
| Frontend + servidor | **Next.js (App Router) + TypeScript** | Renderizado en servidor, rutas por rol y acciones de servidor. Es PWA-compatible. |
| Base de datos | **PostgreSQL en Supabase (región UE)** | La especificación pide RLS. Migraciones versionadas en `supabase/migrations`. |
| Autenticación | **Supabase Auth con el registro público desactivado** | Las cuentas solo las crea el servidor al aceptar una invitación. Incluye recuperación de contraseña, gestión de sesiones y límite de intentos. |
| Archivos | **Supabase Storage, buckets privados** | Descargas con URL firmada de corta duración. |
| Correo | Resend o Amazon SES (UE), desde un subdominio de `almi.eus` | Correo transaccional con DKIM. |
| OCR / extracción | Modelo con visión (Claude API) → JSON estructurado con confianza por campo. Excel/CSV con un parser directo | Entiende tablas de horario mejor que un OCR clásico. Alternativa si el centro prefiere Microsoft: Azure Document Intelligence (UE). |
| Trabajos en segundo plano | Cola en Postgres (pg_cron / Supabase Queues) | Notificaciones con clave de deduplicación única. |
| Idiomas | next-intl (es, eu) | |
| Pruebas | Vitest (lógica), **pgTAP (políticas RLS)**, Playwright (flujos e2e, móvil y escritorio) | |
| Hosting | Vercel (funciones en `fra1`) o contenedor Docker propio | Se decide según presupuesto y política del centro. |
| Entornos | Desarrollo local, *staging* y producción, cada uno con su propio proyecto Supabase | Los datos reales solo están en producción. |

**Dos barreras de permisos**: (1) la capa de servidor comprueba el rol y el ámbito en cada acción; (2) las políticas RLS de Postgres lo vuelven a comprobar. Si falla una, la otra sigue protegiendo. Ninguna tabla se expone al navegador sin RLS. La clave de servicio solo existe en el servidor.

### Diseño de invitaciones y acceso
- Tabla `invitations`: email, rol, ámbito, `token_hash` (SHA-256), `expires_at`, `used_at`, `revoked_at` y `created_by`. El token (32 bytes aleatorios) solo viaja en el enlace y nunca se guarda en claro.
- Aceptar una invitación es **una sola transacción**: validar el token (no usado, no revocado, no caducado), crear el usuario con la contraseña que elige la persona, asignar rol y ámbito, marcar la invitación como usada y escribir en la auditoría.
- Las respuestas públicas son genéricas y no revelan si un correo existe. Hay límite de intentos por IP y por correo.
- No hay contraseña compartida. Si el centro exige una contraseña temporal, será individual, aleatoria, caducará y habrá que cambiarla en el primer acceso.

---

## 4. Propuesta de base de datos y permisos

### Entidades principales

**Identidad y auditoría**
- `profiles` (datos de la persona y estado: invitada, activa, suspendida o baja)
- `role_assignments` (usuario, rol y ámbito, con vigencia desde/hasta). Solo administración escribe aquí, mediante una función de servidor.
- `invitations`
- `audit_log` (solo se puede añadir, nunca editar ni borrar)

**Estructura académica**
- `academic_years`
- `programs`: el ciclo, con nivel (básico, medio, superior, especialización o empleo) y familia
- `program_courses` (1º, 2º)
- `groups`: curso de un ciclo en un año académico
- `subjects`: módulos del curso
- `group_subjects`: un módulo impartido a un grupo
- `teaching_assignments`: profesor ↔ `group_subject`, con vigencia
- `enrollments`: alumno ↔ grupo, con vigencia (permite cambios de grupo)
- `tutorships`

**Horarios**
- `schedule_imports` (archivo, estado y resultado extraído con confianzas)
- `schedule_versions` (grupo, número de versión, borrador o publicada, quién publicó)
- `schedule_slots` (día, hora inicio y fin, `group_subject`, aula, profesor)

**Convalidaciones**
- `validations` (alumno, módulo, año académico, estado, autorizado por, documentos y observaciones) y `validation_history`
- Una función de base de datos, `student_requires(alumno, group_subject, fecha)`, es la **única fuente de verdad**. La usan el horario, el calendario, las tareas, la asistencia, las notificaciones y las políticas RLS. El horario del grupo nunca se toca.

**Calendario** (en tablas separadas, como pide la especificación)
- `institutional_events`: solo administración. Es el calendario del centro, del ciclo o del grupo, según su ámbito.
- `academic_events`: exámenes, recuperaciones, entregas, etc. Su propietario es un profesor y siempre están ligados a un `group_subject` que imparte. Tienen estado e historial (`academic_event_history`).
- La vista del alumno es una consulta que une ambas fuentes y filtra con matrícula + `student_requires`.

**Contenidos, tareas y notas**
- `material_folders`, `materials`, `material_versions` (la ruta del archivo apunta a un bucket privado)
- `assignments`, `submissions`, `submission_files`, `submission_feedback`
- `assessments`, `grades`. El alumno solo ve una nota si `published_at` tiene valor.

**Asistencia**
- `attendance_sessions` (fecha + franja + `group_subject`)
- `attendance_records` (presente, ausente, retraso o salida anticipada; con quién y cuándo)
- `justifications` (con documentos privados)

**Comunicaciones**
- `announcements` (ámbito: centro, ciclo, grupo, módulo o persona)
- `notifications` (con `dedupe_key` única)
- `notification_preferences`

### Matriz de permisos (resumen)

| Recurso | Admin. / Secretaría | Dirección | Profesor | Tutor | Alumno |
|---|---|---|---|---|---|
| Usuarios e invitaciones | Gestiona | Consulta | Invita alumnos de sus grupos *solo si admin. lo habilita* | — | — |
| Estructura académica | Gestiona | Consulta | Consulta lo suyo | Consulta su grupo | — |
| Horario oficial | Importa y publica | Consulta | Consulta lo suyo | Consulta su grupo | Ve el suyo (filtrado por convalidaciones) |
| Convalidaciones | Gestiona | Consulta | Ve el efecto en sus listas | Consulta su grupo | Ve las suyas |
| Calendario institucional | Gestiona | Consulta | Consulta | Consulta | Consulta lo que le afecta |
| Eventos académicos | Consulta y corrige | Consulta | CRUD en sus `group_subjects` | Consulta su grupo | Ve los que le afectan |
| Materiales y tareas | Consulta | Consulta | CRUD en sus `group_subjects` | Consulta | Ve y entrega lo suyo |
| Asistencia | Gestiona y corrige con auditoría | Consulta | Registra en sus sesiones | Consulta su grupo y resuelve justificaciones | Ve la suya y pide justificación |
| Calificaciones | Consulta | Consulta | Introduce y publica las suyas | Consulta su grupo | Ve las publicadas |
| Auditoría | Consulta | Consulta | — | — | — |

Superadministrador: configuración técnica y gestión de roles de administración. Nadie puede modificar sus propias filas en `role_assignments`.

---

## 5. Plan de fases y complejidad

Complejidad relativa: S (pequeña), M, L, XL. Los ◆ son puntos de aprobación tuyos.

| Fase | Contenido | Complejidad |
|---|---|---|
| 0 | Diagnóstico y plan (este documento) ◆ | S |
| 1 | Identidad (desde almi.eus y tu material de marca), Design System y prototipos navegables de las 14 pantallas prioritarias, en móvil y escritorio ◆ | L |
| 2 | Proyecto base, entornos, esquema y migraciones, RLS y pruebas pgTAP | L |
| 3 | Login, invitaciones, activación, recuperación de contraseña, sesiones y auditoría | L |
| 4 | Administración: usuarios, importación CSV y estructura académica | L |
| 5 | Horario oficial: alta manual y desde Excel, versiones y publicación | M |
| 6 | Importación OCR de fotos y PDF con revisión | L |
| 7 | Convalidaciones y `student_requires` aplicado en todos los módulos | M |
| 8 | Calendarios institucional y académico, y vista personal | L |
| 9 | Dashboard "Mi día" del alumno y panel del profesor ◆ (**MVP usable**) | M |
| 10 | Módulos, materiales y documentos | M |
| 11 | Tareas, entregas y corrección | L |
| 12 | Asistencia y justificaciones | L |
| 13 | Calificaciones | M |
| 14 | Notificaciones internas, correo y push | L |
| 15 | PWA, euskera completo, pruebas de restauración, endurecimiento de seguridad y documentación de despliegue ◆ | L |

He reordenado ligeramente las fases del kit. Los dashboards van después de horarios, convalidaciones y calendario, porque sin esos datos solo podrían mostrar contenido vacío o ficticio, algo que la especificación prohíbe. El horario desde Excel va antes que el OCR para tener valor pronto con menos riesgo. Cada fase termina con pruebas en verde, documentación actualizada y una comprobación de que no rompe las anteriores.

**Tamaño global**: es un producto del tamaño de un sistema de gestión escolar completo. Con el ritmo de trabajo de estas sesiones, cuenta con **varias semanas de trabajo efectivo** para llegar al MVP de la fase 9, y con bastante más para llegar a la fase 15 con pruebas de verdad. El piloto con un solo grupo real puede empezar tras la fase 9.

---

## 6. Decisiones tomadas (15/12/2026)

1. **Esemtia → se sustituye.** ALMI CAMPUS será la fuente oficial de notas y asistencia. Consecuencias: (a) copias de seguridad, conservación y exportaciones pasan a ser críticas desde el primer día con datos reales; (b) habrá que planificar la migración de datos históricos de Esemtia si se quieren conservar; (c) hay que comprobar qué informes oficiales se generaban desde Esemtia (actas, boletines) para cubrirlos.
2. **Cuentas: invitación al correo que dé cada persona.** Solo el profesorado y parte del alumnado tienen cuenta `@almi.eus`. Administración (o el profesor, si se le habilita) da de alta a cada persona con el correo que ella facilite, sea personal o de ALMI. La invitación llega a ese correo y la persona pone su propia contraseña. "Entrar con Microsoft" queda como mejora opcional para el profesorado, no forma parte del alcance inicial.
3. **Terminología: ciclo → asignaturas.** Dentro de cada ciclo (p. ej. DAM) están sus asignaturas (p. ej. Programación). En la interfaz se dirá **Ciclo** y **Asignatura**. En el modelo, `subjects` = asignaturas. La oferta no se codifica: administración da de alta ciclos y asignaturas, así que Dietética, Cloud Native o la formación para el empleo pueden añadirse cuando se confirmen.

## 7. Qué necesito de ti para continuar

**Decisiones**
1–3. Resueltas (ver §6).
4. **Hosting**: Vercel + Supabase (gestionado, UE) o servidor propio. ¿Hay presupuesto mensual orientativo?

**Accesos y material** (no los necesito para la Fase 1, sí para la Fase 2 en adelante)
5. Manual de marca o logo vectorial (SVG), colores y tipografías oficiales, si existen.
6. Persona con acceso al DNS de `almi.eus` (subdominio `campus.almi.eus` y registros de correo).
7. Contacto de la persona delegada de protección de datos del centro, para la EIPD.
8. Un par de horarios y un calendario escolar reales de ejemplo (foto o PDF) para probar el OCR. Pueden estar anonimizados.
9. Un repositorio (por ejemplo, en GitHub) y una carpeta definitiva para el proyecto.
10. Quién revisará los textos en euskera.

Con las respuestas a 1–3, y 5 si existe, puedo empezar la Fase 1.
