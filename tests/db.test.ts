// Pruebas de permisos de la base de datos: cargan las migraciones reales en un
// Postgres en memoria (PGlite) y actúan como cada tipo de usuario.
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { sha256 } from '../src/lib/tokens'

// Imitación mínima de lo que Supabase ya trae: roles, auth y storage.
const SUPABASE_STUB = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
-- Como en Supabase: pgcrypto vive en el esquema extensions, no en public.
create schema extensions;
create extension pgcrypto with schema extensions;
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to authenticated, service_role;
grant execute on function auth.uid() to authenticated, service_role;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;
grant all on storage.objects to authenticated;
`

const U = {
  admin: '00000000-0000-0000-0000-0000000000a1',
  iker: '00000000-0000-0000-0000-0000000000b1', // Programación en 1º DAM A
  jon: '00000000-0000-0000-0000-0000000000b2', // Bases de datos en 1º DAM A
  ane: '00000000-0000-0000-0000-0000000000c1', // 1º DAM A, Inglés convalidado
  mikel: '00000000-0000-0000-0000-0000000000c2', // 1º DAM A, Programación convalidada
  nerea: '00000000-0000-0000-0000-0000000000c3', // 1º DAM A
  unai: '00000000-0000-0000-0000-0000000000c4', // 1º DAM B
}
const G = { a: '10000000-0000-0000-0000-00000000000a', b: '10000000-0000-0000-0000-00000000000b' }
const GS = {
  proA: '20000000-0000-0000-0000-000000000001',
  bdA: '20000000-0000-0000-0000-000000000002',
  ingA: '20000000-0000-0000-0000-000000000003',
  proB: '20000000-0000-0000-0000-000000000004',
}
const TASK_OPEN = '30000000-0000-0000-0000-000000000001'
const TASK_CLOSED = '30000000-0000-0000-0000-000000000002'

const SEED = `
insert into auth.users (id) values ${Object.values(U).map((id) => `('${id}')`).join(',')};
insert into profiles (id, full_name, email, role) values
  ('${U.admin}', 'Amaia L.', 'amaia@almi.eus', 'secretaria'),
  ('${U.iker}', 'Iker Sanz', 'iker@almi.eus', 'profesor'),
  ('${U.jon}', 'Jon Arrieta', 'jon@almi.eus', 'profesor'),
  ('${U.ane}', 'Ane Etxeberria', 'ane@ejemplo.com', 'alumno'),
  ('${U.mikel}', 'Mikel Garmendia', 'mikel@ejemplo.com', 'alumno'),
  ('${U.nerea}', 'Nerea Ruiz', 'nerea@ejemplo.com', 'alumno'),
  ('${U.unai}', 'Unai Ibarra', 'unai@ejemplo.com', 'alumno');
insert into academic_years (id, name, starts_on, ends_on, is_current)
  values ('40000000-0000-0000-0000-000000000001', '2026-27', '2026-09-08', '2027-06-18', true);
insert into cycles (id, code, name, level) values ('50000000-0000-0000-0000-000000000001', 'DAM', 'Desarrollo de Aplicaciones Multiplataforma', 'GS');
insert into groups (id, cycle_id, year_id, name) values
  ('${G.a}', '50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '1º DAM A'),
  ('${G.b}', '50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '1º DAM B');
insert into subjects (id, cycle_id, code, name) values
  ('60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 'PRO', 'Programación'),
  ('60000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000001', 'BD', 'Bases de datos'),
  ('60000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000001', 'ING', 'Inglés profesional');
insert into group_subjects (id, group_id, subject_id, teacher_id) values
  ('${GS.proA}', '${G.a}', '60000000-0000-0000-0000-000000000001', '${U.iker}'),
  ('${GS.bdA}', '${G.a}', '60000000-0000-0000-0000-000000000002', '${U.jon}'),
  ('${GS.ingA}', '${G.a}', '60000000-0000-0000-0000-000000000003', null),
  ('${GS.proB}', '${G.b}', '60000000-0000-0000-0000-000000000001', '${U.iker}');
insert into enrollments values ('${U.ane}', '${G.a}'), ('${U.mikel}', '${G.a}'), ('${U.nerea}', '${G.a}'), ('${U.unai}', '${G.b}');
insert into convalidations (student_id, subject_id, year_id, status) values
  ('${U.ane}', '60000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000001', 'aprobada'),
  ('${U.mikel}', '60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'aprobada');
insert into tasks (id, group_subject_id, title, due_at, created_by) values
  ('${TASK_OPEN}', '${GS.proA}', 'Abierta', now() + interval '3 days', '${U.iker}'),
  ('${TASK_CLOSED}', '${GS.proA}', 'Cerrada', now() - interval '1 day', '${U.iker}');
`

let db: PGlite

/** Ejecuta SQL como un usuario con sesión (rol authenticated + su uid). */
async function as<T = Record<string, unknown>>(uid: string, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid])
    await tx.exec('set local role authenticated')
    return (await tx.query<T>(sql, params)).rows
  })
}
async function asService<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.exec('set local role service_role')
    return (await tx.query<T>(sql, params)).rows
  })
}

beforeAll(async () => {
  db = await PGlite.create({ extensions: { pgcrypto } })
  await db.exec(SUPABASE_STUB)
  const dir = join(__dirname, '..', 'supabase', 'migrations')
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(join(dir, f), 'utf8'))
  // Lo que Supabase concede por defecto: RLS es la barrera real.
  await db.exec(`
    grant usage on schema public to authenticated, service_role;
    grant all on all tables in schema public to authenticated, service_role;
    grant all on all sequences in schema public to authenticated, service_role;
    grant execute on function accept_invitation(text, uuid), invitation_preview(text) to service_role;
  `)
  await db.exec(SEED)
}, 60_000)

describe('grupos y asignaturas', () => {
  it('el alumno solo ve su grupo', async () => {
    const rows = await as<{ name: string }>(U.ane, 'select name from groups')
    expect(rows.map((r) => r.name)).toEqual(['1º DAM A'])
  })
  it('la asignatura convalidada desaparece para ese alumno', async () => {
    const ane = await as<{ id: string }>(U.ane, 'select id from group_subjects')
    expect(ane.map((r) => r.id).sort()).toEqual([GS.proA, GS.bdA].sort())
    const mikel = await as<{ id: string }>(U.mikel, 'select id from group_subjects')
    expect(mikel.map((r) => r.id).sort()).toEqual([GS.bdA, GS.ingA].sort())
  })
})

describe('eventos académicos', () => {
  it('el profesor crea exámenes solo en sus asignaturas', async () => {
    await as(U.iker, `insert into academic_events (group_subject_id, kind, title, starts_at, created_by)
      values ($1, 'examen', 'Programación U4', '2026-12-17 08:00+01', $2)`, [GS.proA, U.iker])
    await expect(as(U.iker, `insert into academic_events (group_subject_id, kind, title, starts_at, created_by)
      values ($1, 'examen', 'BD', '2026-12-17 12:10+01', $2)`, [GS.bdA, U.iker])).rejects.toThrow(/row-level security/)
  })
  it('el alumno no puede crear eventos', async () => {
    await expect(as(U.ane, `insert into academic_events (group_subject_id, kind, title, starts_at, created_by)
      values ($1, 'examen', 'falso', now(), $2)`, [GS.proA, U.ane])).rejects.toThrow(/row-level security/)
  })
  it('el examen lo ve quien cursa la asignatura, no quien la tiene convalidada', async () => {
    expect(await as(U.ane, `select 1 from academic_events where title = 'Programación U4'`)).toHaveLength(1)
    expect(await as(U.mikel, `select 1 from academic_events where title = 'Programación U4'`)).toHaveLength(0)
    expect(await as(U.unai, `select 1 from academic_events where title = 'Programación U4'`)).toHaveLength(0)
  })
  it('una recuperación con destinatarios solo la ven ellos', async () => {
    const [ev] = await as<{ id: string }>(U.iker, `insert into academic_events (group_subject_id, kind, title, starts_at, created_by)
      values ($1, 'recuperacion', 'Recuperación U2', '2026-12-21 10:45+01', $2) returning id`, [GS.proA, U.iker])
    await as(U.iker, 'insert into academic_event_targets values ($1, $2)', [ev.id, U.nerea])
    expect(await as(U.nerea, 'select 1 from academic_events where id = $1', [ev.id])).toHaveLength(1)
    expect(await as(U.ane, 'select 1 from academic_events where id = $1', [ev.id])).toHaveLength(0)
    // No se puede apuntar a quien tiene la asignatura convalidada.
    await expect(as(U.iker, 'insert into academic_event_targets values ($1, $2)', [ev.id, U.mikel])).rejects.toThrow(/row-level security/)
  })
})

describe('asistencia', () => {
  it('la lista de clase excluye a quien tiene la asignatura convalidada', async () => {
    const rows = await as<{ full_name: string }>(U.iker, 'select full_name from class_roster($1)', [GS.proA])
    expect(rows.map((r) => r.full_name)).toEqual(['Ane Etxeberria', 'Nerea Ruiz'])
  })
  it('otro profesor no obtiene la lista', async () => {
    expect(await as(U.jon, 'select * from class_roster($1)', [GS.proA])).toHaveLength(0)
  })
  it('no se puede poner falta a un alumno convalidado', async () => {
    await as(U.iker, `insert into attendance (group_subject_id, class_date, starts_at, student_id, status, recorded_by)
      values ($1, '2026-12-15', '09:50', $2, 'P', $3)`, [GS.proA, U.ane, U.iker])
    await expect(as(U.iker, `insert into attendance (group_subject_id, class_date, starts_at, student_id, status, recorded_by)
      values ($1, '2026-12-15', '09:50', $2, 'A', $3)`, [GS.proA, U.mikel, U.iker])).rejects.toThrow(/row-level security/)
  })
  it('el alumno ve solo su asistencia', async () => {
    expect(await as(U.ane, 'select 1 from attendance')).toHaveLength(1)
    expect(await as(U.nerea, 'select 1 from attendance')).toHaveLength(0)
  })
})

describe('entregas', () => {
  it('se puede entregar antes de la fecha límite', async () => {
    await as(U.ane, `insert into submissions (task_id, student_id, status) values ($1, $2, 'entregada')`, [TASK_OPEN, U.ane])
  })
  it('no se puede entregar fuera de plazo', async () => {
    await expect(as(U.ane, `insert into submissions (task_id, student_id) values ($1, $2)`, [TASK_CLOSED, U.ane]))
      .rejects.toThrow(/row-level security/)
  })
  it('el alumno no puede ponerse nota', async () => {
    await expect(as(U.ane, `update submissions set grade = 10 where task_id = $1`, [TASK_OPEN])).rejects.toThrow(/row-level security/)
  })
  it('un compañero no ve la entrega ni su archivo', async () => {
    expect(await as(U.nerea, 'select 1 from submissions')).toHaveLength(0)
    await as(U.ane, `insert into storage.objects (bucket_id, name) values ('entregas', $1)`, [`${TASK_OPEN}/${U.ane}/practica.zip`])
    expect(await as(U.nerea, `select 1 from storage.objects where bucket_id = 'entregas'`)).toHaveLength(0)
    expect(await as(U.iker, `select 1 from storage.objects where bucket_id = 'entregas'`)).toHaveLength(1)
  })
  it('nadie sube un archivo a nombre de otro', async () => {
    await expect(as(U.nerea, `insert into storage.objects (bucket_id, name) values ('entregas', $1)`, [`${TASK_OPEN}/${U.ane}/x.zip`]))
      .rejects.toThrow(/row-level security/)
  })
})

describe('invitaciones', () => {
  const TOKEN = 'token-de-prueba-largo-y-aleatorio'
  const NEW_USER = '00000000-0000-0000-0000-0000000000d1'

  it('solo administración invita', async () => {
    const insert = `insert into invitations (email, full_name, role, group_id, token_hash, expires_at, created_by)
      values ($1, 'Jon Agirre', 'alumno', $2, $3, now() + interval '7 days', $4)`
    await expect(as(U.iker, insert, ['jon.agirre@ejemplo.com', G.a, sha256('x'), U.iker])).rejects.toThrow(/row-level security/)
    await as(U.admin, insert, ['jon.agirre@ejemplo.com', G.a, sha256(TOKEN), U.admin])
  })
  it('un usuario con sesión no puede aceptar invitaciones directamente', async () => {
    await expect(as(U.ane, 'select accept_invitation($1, $2)', [TOKEN, U.ane])).rejects.toThrow(/permission denied/)
  })
  it('la invitación se acepta una sola vez y matricula en su grupo', async () => {
    const [preview] = await asService<{ state: string; group_name: string }>('select * from invitation_preview($1)', [TOKEN])
    expect(preview).toMatchObject({ state: 'valida', group_name: '1º DAM A' })
    await db.query(`insert into auth.users (id) values ($1)`, [NEW_USER])
    await asService('select accept_invitation($1, $2)', [TOKEN, NEW_USER])
    expect(await as(NEW_USER, 'select name from groups')).toEqual([{ name: '1º DAM A' }])
    await expect(asService('select accept_invitation($1, $2)', [TOKEN, NEW_USER])).rejects.toThrow(/invitacion_usada/)
  })
  it('una invitación caducada no sirve', async () => {
    await as(U.admin, `insert into invitations (email, full_name, role, group_id, token_hash, expires_at, created_by)
      values ('tarde@ejemplo.com', 'Tarde', 'alumno', $1, $3, now() - interval '1 hour', $2)`, [G.a, U.admin, sha256('caducado')])
    await expect(asService('select accept_invitation($1, $2)', ['caducado', U.unai])).rejects.toThrow(/invitacion_caducada/)
  })
  it('el token en claro no queda en la auditoría', async () => {
    const rows = await as<{ data: Record<string, unknown> }>(U.admin, `select data from audit_log where entity = 'invitations'`)
    expect(rows.length).toBeGreaterThan(0)
    for (const r of rows) expect(r.data).not.toHaveProperty('token_hash')
  })
})

describe('horarios y calendario', () => {
  it('no se publica un horario con celdas por revisar', async () => {
    const [v] = await as<{ id: string }>(U.admin, `insert into timetable_versions (group_id, source) values ($1, 'ocr') returning id`, [G.a])
    await as(U.admin, `insert into timetable_slots (version_id, weekday, starts_at, ends_at, group_subject_id, room, needs_review)
      values ($1, 3, '08:55', '09:50', $2, '2.4', true)`, [v.id, GS.bdA])
    await expect(as(U.admin, 'select publish_timetable($1)', [v.id])).rejects.toThrow(/horario_con_problemas/)
    expect(await as(U.ane, 'select 1 from timetable_versions')).toHaveLength(0)
    await as(U.admin, 'update timetable_slots set needs_review = false where version_id = $1', [v.id])
    await as(U.admin, 'select publish_timetable($1)', [v.id])
    expect(await as(U.ane, 'select 1 from timetable_slots')).toHaveLength(1)
  })
  it('detecta un profesor en dos grupos a la vez', async () => {
    const [b] = await as<{ id: string }>(U.admin, `insert into timetable_versions (group_id) values ($1) returning id`, [G.b])
    await as(U.admin, `insert into timetable_slots (version_id, weekday, starts_at, ends_at, group_subject_id)
      values ($1, 3, '08:55', '09:50', $2)`, [b.id, GS.proB])
    expect(await as(U.admin, 'select * from timetable_problems($1)', [b.id])).toHaveLength(0)
    // Iker pasa a dar Programación en DAM A a esa hora: ahora sí hay choque.
    await as(U.admin, `update group_subjects set teacher_id = $1 where id = $2`, [U.iker, GS.bdA])
    expect(await as(U.admin, 'select problem from timetable_problems($1)', [b.id])).toEqual([{ problem: 'choque_profesor' }])
    await as(U.admin, `update group_subjects set teacher_id = $1 where id = $2`, [U.jon, GS.bdA])
  })
  it('el profesor no publica horarios', async () => {
    await expect(as(U.iker, `insert into timetable_versions (group_id) values ($1)`, [G.a])).rejects.toThrow(/row-level security/)
  })
  it('el calendario del centro solo se ve publicado', async () => {
    await as(U.admin, `insert into institutional_events (year_id, starts_on, ends_on, title, kind)
      select id, '2026-12-17', '2026-12-17', 'Fin de la 1ª evaluación', 'evaluacion' from academic_years`)
    expect(await as(U.ane, 'select 1 from institutional_events')).toHaveLength(0)
    await as(U.admin, 'select publish_institutional(id) from academic_years')
    expect(await as(U.ane, 'select 1 from institutional_events')).toHaveLength(1)
  })
})

describe('perfiles', () => {
  it('nadie se cambia el rol a sí mismo', async () => {
    await expect(as(U.ane, `update profiles set role = 'admin' where id = $1`, [U.ane])).rejects.toThrow(/solo_administracion/)
  })
  it('sí puede cambiar su idioma', async () => {
    await as(U.ane, `update profiles set locale = 'eu' where id = $1`, [U.ane])
  })
  it('un alumno no ve los datos de sus compañeros', async () => {
    const rows = await as<{ role: string }>(U.ane, 'select role from profiles')
    expect(rows.filter((r) => r.role === 'alumno')).toHaveLength(1)
  })
})

describe('familias, notas, justificaciones y avisos', () => {
  const FAM = '00000000-0000-0000-0000-0000000000f1' // familia de Nerea
  let faltaNerea: string, faltaUnai: string
  beforeAll(async () => {
    await db.exec(`insert into auth.users (id) values ('${FAM}');
      insert into profiles (id, full_name, email, role) values ('${FAM}', 'Familia Ruiz', 'ruiz@ejemplo.com', 'familia');
      insert into guardians values ('${FAM}', '${U.nerea}')`)
    const ins = `insert into attendance (group_subject_id, class_date, starts_at, student_id, status, recorded_by)
      values ($1, '2026-12-10', '08:00', $2, 'A', $3) returning id`
    faltaNerea = (await as<{ id: string }>(U.jon, ins, [GS.bdA, U.nerea, U.jon]))[0].id
    faltaUnai = (await as<{ id: string }>(U.iker, ins, [GS.proB, U.unai, U.iker]))[0].id
  })

  it('la familia ve solo a su hijo/a', async () => {
    const att = await as<{ student_id: string }>(FAM, 'select student_id from attendance')
    expect(new Set(att.map((r) => r.student_id))).toEqual(new Set([U.nerea]))
    const names = await as<{ full_name: string }>(FAM, `select full_name from profiles where role = 'alumno'`)
    expect(names.map((r) => r.full_name)).toEqual(['Nerea Ruiz'])
  })
  it('la nota de evaluación no se ve hasta publicarla', async () => {
    await as(U.jon, `insert into term_grades (group_subject_id, student_id, term, grade, updated_by) values ($1, $2, '1', 7.5, $3)`,
      [GS.bdA, U.nerea, U.jon])
    expect(await as(U.nerea, 'select 1 from term_grades')).toHaveLength(0)
    expect(await as(FAM, 'select 1 from term_grades')).toHaveLength(0)
    await as(U.jon, `update term_grades set published = true, updated_by = $1 where student_id = $2`, [U.jon, U.nerea])
    expect(await as(U.nerea, 'select grade from term_grades')).toEqual([{ grade: '7.50' }])
    expect(await as(FAM, 'select 1 from term_grades')).toHaveLength(1)
    expect(await as<{ title: string }>(U.nerea, 'select title from notifications')).toContainEqual({ title: 'Nota publicada' })
  })
  it('un profesor no pone notas en asignaturas ajenas ni a convalidados', async () => {
    const q = `insert into term_grades (group_subject_id, student_id, term, grade, updated_by) values ($1, $2, '1', 5, $3)`
    await expect(as(U.iker, q, [GS.bdA, U.ane, U.iker])).rejects.toThrow(/row-level security/)
    await expect(as(U.iker, q, [GS.proA, U.mikel, U.iker])).rejects.toThrow(/row-level security/)
  })
  it('solo se pide justificar una falta propia (o del hijo/a)', async () => {
    const q = `insert into absence_justifications (attendance_id, student_id, reason) values ($1, $2, 'Médico')`
    await expect(as(U.nerea, q, [faltaUnai, U.unai])).rejects.toThrow(/row-level security/)
    await expect(as(U.nerea, q, [faltaUnai, U.nerea])).rejects.toThrow(/row-level security/)
    await as(FAM, q, [faltaNerea, U.nerea])
  })
  it('el alumno no se acepta la justificación; el profesor sí y la falta queda justificada', async () => {
    await as(U.nerea, `update absence_justifications set status = 'aceptada', reviewed_by = $1`, [U.nerea])
    expect(await as(U.nerea, `select status from absence_justifications`)).toEqual([{ status: 'pendiente' }])
    await expect(as(U.iker, `update absence_justifications set status = 'aceptada', reviewed_by = $1 returning 1`, [U.iker]))
      .resolves.toHaveLength(0)
    await as(U.jon, `update absence_justifications set status = 'aceptada', reviewed_by = $1`, [U.jon])
    expect(await as(U.nerea, 'select status from attendance where id = $1', [faltaNerea])).toEqual([{ status: 'J' }])
    expect(await as<{ title: string }>(FAM, 'select title from notifications')).toContainEqual({ title: 'Justificación aceptada' })
  })
  it('el aviso de una recuperación llega solo a sus destinatarios', async () => {
    const [ev] = await as<{ id: string }>(U.jon, `insert into academic_events (group_subject_id, kind, title, starts_at, created_by)
      values ($1, 'recuperacion', 'Recu BD', now() + interval '7 days', $2) returning id`, [GS.bdA, U.jon])
    await as(U.jon, 'insert into academic_event_targets values ($1, $2)', [ev.id, U.ane])
    await expect(as(U.iker, 'select notify_event($1)', [ev.id])).rejects.toThrow(/sin_permiso/)
    expect(await as(U.jon, 'select notify_event($1) n', [ev.id])).toEqual([{ n: 1 }])
    expect(await as(U.ane, `select 1 from notifications where title = 'Nuevo: Recu BD'`)).toHaveLength(1)
    expect(await as(U.nerea, `select 1 from notifications where title = 'Nuevo: Recu BD'`)).toHaveLength(0)
  })
  it('nadie se crea avisos ni lee los ajenos', async () => {
    await expect(as(U.ane, `insert into notifications (user_id, title) values ($1, 'x')`, [U.ane])).rejects.toThrow(/row-level security/)
    expect(await as(U.unai, 'select 1 from notifications')).toHaveLength(0)
  })
  it('la invitación de familia la vincula al alumno', async () => {
    const NEW = '00000000-0000-0000-0000-0000000000f2'
    await as(U.admin, `insert into invitations (email, full_name, role, student_id, token_hash, expires_at, created_by)
      values ('padre@ejemplo.com', 'Padre Ibarra', 'familia', $1, $3, now() + interval '1 day', $2)`,
      [U.unai, U.admin, sha256('fam-token')])
    await db.exec(`insert into auth.users (id) values ('${NEW}')`)
    await asService('select accept_invitation($1, $2)', ['fam-token', NEW])
    expect(await as(NEW, 'select student_id from guardians')).toEqual([{ student_id: U.unai }])
  })
})

describe('justificantes y solicitudes de convalidación', () => {
  const upload = (uid: string, path: string) =>
    as(uid, `insert into storage.objects (bucket_id, name, owner) values ('justificantes', $1, $2)`, [path, uid])
  it('cada uno sube justificantes solo en su carpeta (o la de su hijo/a)', async () => {
    await upload(U.nerea, `${U.nerea}/medico.pdf`)
    await upload('00000000-0000-0000-0000-0000000000f1', `${U.nerea}/familia.pdf`)
    await expect(upload(U.nerea, `${U.unai}/x.pdf`)).rejects.toThrow(/row-level security/)
  })
  it('el justificante lo lee su profesor, no otro', async () => {
    await as(U.admin, `update absence_justifications set document_path = $1, reviewed_by = $2`, [`${U.nerea}/medico.pdf`, U.admin])
    const read = (uid: string) => as(uid, `select 1 from storage.objects where bucket_id = 'justificantes' and name = $1`, [`${U.nerea}/medico.pdf`])
    expect(await read(U.jon)).toHaveLength(1)
    expect(await read(U.iker)).toHaveLength(0)
    expect(await read(U.unai)).toHaveLength(0)
  })
  it('el alumno pide una convalidación pendiente, pero no se la aprueba', async () => {
    const q = `insert into convalidations (student_id, subject_id, year_id, status)
      select $1, '60000000-0000-0000-0000-000000000002', id, $2 from academic_years`
    await expect(as(U.nerea, q, [U.nerea, 'aprobada'])).rejects.toThrow(/row-level security/)
    await expect(as(U.nerea, q, [U.unai, 'pendiente'])).rejects.toThrow(/row-level security/)
    await as(U.nerea, q, [U.nerea, 'pendiente'])
    await expect(as(U.iker, q, [U.iker, 'pendiente'])).rejects.toThrow(/row-level security/)
  })
})
