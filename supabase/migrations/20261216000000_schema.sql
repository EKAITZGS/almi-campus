-- ALMI CAMPUS — esquema inicial.
-- Los permisos viven aquí (RLS), no solo en la interfaz.

create extension if not exists pgcrypto;

-- ───────────── Tipos ─────────────
create type app_role as enum ('admin', 'secretaria', 'profesor', 'alumno');
create type publish_status as enum ('borrador', 'publicado');
create type academic_kind as enum ('examen', 'recuperacion', 'parcial', 'entrega', 'practica');
create type institutional_kind as enum ('lectivo', 'festivo', 'no_lectivo', 'vacaciones', 'evaluacion', 'aviso');
create type attendance_status as enum ('P', 'A', 'R', 'J');
create type submission_status as enum ('borrador', 'entregada');
create type convalidation_status as enum ('pendiente', 'aprobada', 'denegada');

-- ───────────── Personas ─────────────
create table profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  email text not null,
  role app_role not null,
  locale text not null default 'es' check (locale in ('es', 'eu')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ───────────── Estructura académica ─────────────
create table academic_years (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,               -- '2026-27'
  starts_on date not null,
  ends_on date not null,
  is_current boolean not null default false,
  check (ends_on > starts_on)
);
create unique index one_current_year on academic_years (is_current) where is_current;

create table cycles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,               -- 'DAM'
  name text not null,
  level text not null                      -- 'FPB' | 'GM' | 'GS' | 'Especialización'
);

create table groups (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references cycles (id),
  year_id uuid not null references academic_years (id),
  name text not null,                      -- '1º DAM A'
  unique (year_id, name)
);

create table subjects (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references cycles (id),
  code text not null,                      -- 'PRO'
  name text not null,
  unique (cycle_id, code)
);

-- Una asignatura impartida a un grupo por un profesor.
create table group_subjects (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups (id) on delete cascade,
  subject_id uuid not null references subjects (id),
  teacher_id uuid references profiles (id),
  unique (group_id, subject_id)
);

create table enrollments (
  student_id uuid not null references profiles (id) on delete cascade,
  group_id uuid not null references groups (id) on delete cascade,
  primary key (student_id, group_id)
);

create table convalidations (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references profiles (id) on delete cascade,
  subject_id uuid not null references subjects (id),
  year_id uuid not null references academic_years (id),
  status convalidation_status not null default 'pendiente',
  document_path text,
  notes text,
  resolved_by uuid references profiles (id),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (student_id, subject_id, year_id)
);

-- ───────────── Invitaciones ─────────────
create table invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  full_name text not null,
  role app_role not null,
  group_id uuid references groups (id),
  token_hash text not null unique,         -- sha256 en hex; el token en claro nunca se guarda
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_user uuid references profiles (id),
  revoked_at timestamptz,
  created_by uuid not null references profiles (id),
  created_at timestamptz not null default now(),
  check (role <> 'alumno' or group_id is not null)
);
create unique index one_open_invitation_per_email on invitations (lower(email))
  where accepted_at is null and revoked_at is null;

-- ───────────── Horarios ─────────────
create table timetable_versions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups (id) on delete cascade,
  status publish_status not null default 'borrador',
  source text not null default 'manual',   -- 'manual' | 'excel' | 'ocr'
  source_path text,
  created_by uuid references profiles (id),
  created_at timestamptz not null default now(),
  published_at timestamptz
);
create unique index one_published_timetable on timetable_versions (group_id) where status = 'publicado';

create table timetable_slots (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references timetable_versions (id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 5),
  starts_at time not null,
  ends_at time not null,
  group_subject_id uuid references group_subjects (id) on delete cascade,
  room text,
  confidence numeric(4, 3),                -- lectura automática, 0..1
  needs_review boolean not null default false,
  check (ends_at > starts_at)
);

-- ───────────── Calendarios ─────────────
-- Calendario del centro: lo gestiona administración.
create table institutional_events (
  id uuid primary key default gen_random_uuid(),
  year_id uuid not null references academic_years (id),
  starts_on date not null,
  ends_on date not null,
  title text not null,
  kind institutional_kind not null,
  status publish_status not null default 'borrador',
  confidence numeric(4, 3),
  needs_review boolean not null default false,
  created_by uuid references profiles (id),
  check (ends_on >= starts_on)
);

-- Eventos del profesorado: no tocan el calendario del centro.
create table academic_events (
  id uuid primary key default gen_random_uuid(),
  group_subject_id uuid not null references group_subjects (id) on delete cascade,
  kind academic_kind not null,
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  room text,
  description text,
  created_by uuid not null references profiles (id),
  created_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);

-- Si un evento tiene destinatarios, solo ellos lo ven (p. ej. una recuperación).
create table academic_event_targets (
  event_id uuid not null references academic_events (id) on delete cascade,
  student_id uuid not null references profiles (id) on delete cascade,
  primary key (event_id, student_id)
);

-- ───────────── Materiales, tareas y entregas ─────────────
create table materials (
  id uuid primary key default gen_random_uuid(),
  group_subject_id uuid not null references group_subjects (id) on delete cascade,
  unit text not null,
  title text not null,
  storage_path text,
  url text,
  created_by uuid not null references profiles (id),
  created_at timestamptz not null default now(),
  check ((storage_path is null) <> (url is null))
);

create table tasks (
  id uuid primary key default gen_random_uuid(),
  group_subject_id uuid not null references group_subjects (id) on delete cascade,
  title text not null,
  instructions text,
  due_at timestamptz not null,
  points numeric(5, 2),
  created_by uuid not null references profiles (id),
  created_at timestamptz not null default now()
);

create table submissions (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references tasks (id) on delete cascade,
  student_id uuid not null references profiles (id) on delete cascade,
  status submission_status not null default 'borrador',
  comment text,
  storage_path text,
  submitted_at timestamptz,
  grade numeric(5, 2),
  feedback text,
  updated_at timestamptz not null default now(),
  unique (task_id, student_id)
);

-- ───────────── Asistencia ─────────────
create table attendance (
  id uuid primary key default gen_random_uuid(),
  group_subject_id uuid not null references group_subjects (id) on delete cascade,
  class_date date not null,
  starts_at time not null,
  student_id uuid not null references profiles (id) on delete cascade,
  status attendance_status not null,
  justification text,
  recorded_by uuid not null references profiles (id),
  recorded_at timestamptz not null default now(),
  unique (group_subject_id, class_date, starts_at, student_id)
);

-- ───────────── Auditoría ─────────────
create table audit_log (
  id bigint generated always as identity primary key,
  actor uuid,
  action text not null,
  entity text not null,
  entity_id text,
  data jsonb,
  at timestamptz not null default now()
);

-- ───────────── Funciones de permisos ─────────────
-- security definer + search_path fijo: leen profiles sin recursión de RLS.
create function my_role() returns app_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid() and active
$$;

create function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(my_role() in ('admin', 'secretaria'), false)
$$;

create function teaches(gs uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_subjects where id = gs and teacher_id = auth.uid())
    and my_role() = 'profesor'
$$;

create function teaches_group(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_subjects where group_id = g and teacher_id = auth.uid())
    and my_role() = 'profesor'
$$;

create function in_group(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from enrollments where group_id = g and student_id = auth.uid())
$$;

-- Fuente única de verdad: ¿tiene este alumno que cursar esta asignatura?
-- Una convalidación aprobada en el curso del grupo la quita de su agenda.
create function student_requires(student uuid, gs uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from group_subjects x
    join groups g on g.id = x.group_id
    join enrollments e on e.group_id = g.id and e.student_id = student
    where x.id = gs
      and not exists (
        select 1 from convalidations c
        where c.student_id = student and c.subject_id = x.subject_id
          and c.year_id = g.year_id and c.status = 'aprobada'
      )
  )
$$;

create function can_see_gs(gs uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_staff() or teaches(gs) or student_requires(auth.uid(), gs)
$$;

-- ───────────── RLS ─────────────
alter table profiles enable row level security;
alter table academic_years enable row level security;
alter table cycles enable row level security;
alter table groups enable row level security;
alter table subjects enable row level security;
alter table group_subjects enable row level security;
alter table enrollments enable row level security;
alter table convalidations enable row level security;
alter table invitations enable row level security;
alter table timetable_versions enable row level security;
alter table timetable_slots enable row level security;
alter table institutional_events enable row level security;
alter table academic_events enable row level security;
alter table academic_event_targets enable row level security;
alter table materials enable row level security;
alter table tasks enable row level security;
alter table submissions enable row level security;
alter table attendance enable row level security;
alter table audit_log enable row level security;

-- Perfiles: uno mismo, administración, el profesorado ve a su alumnado y el alumnado a sus profesores.
create policy profiles_read on profiles for select to authenticated using (
  id = auth.uid() or is_staff()
  or (my_role() = 'profesor' and exists (
        select 1 from enrollments e where e.student_id = profiles.id and teaches_group(e.group_id)))
  or (role = 'profesor')
);
create policy profiles_staff_write on profiles for update to authenticated using (is_staff()) with check (is_staff());
create policy profiles_self_locale on profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
-- Quien no es administración solo puede cambiar su idioma.
create function guard_profile_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() and (new.role, new.email, new.active, new.full_name) is distinct from
                        (old.role, old.email, old.active, old.full_name) then
    raise exception 'solo_administracion';
  end if;
  return new;
end $$;
create trigger profiles_guard before update on profiles for each row execute function guard_profile_update();

-- Catálogo académico: lectura con sesión; escritura, administración.
create policy years_read on academic_years for select to authenticated using (true);
create policy years_write on academic_years for all to authenticated using (is_staff()) with check (is_staff());
create policy cycles_read on cycles for select to authenticated using (true);
create policy cycles_write on cycles for all to authenticated using (is_staff()) with check (is_staff());
create policy subjects_read on subjects for select to authenticated using (true);
create policy subjects_write on subjects for all to authenticated using (is_staff()) with check (is_staff());

create policy groups_read on groups for select to authenticated
  using (is_staff() or teaches_group(id) or in_group(id));
create policy groups_write on groups for all to authenticated using (is_staff()) with check (is_staff());

create policy gs_read on group_subjects for select to authenticated using (can_see_gs(id));
create policy gs_write on group_subjects for all to authenticated using (is_staff()) with check (is_staff());

create policy enroll_read on enrollments for select to authenticated
  using (is_staff() or student_id = auth.uid() or teaches_group(group_id));
create policy enroll_write on enrollments for all to authenticated using (is_staff()) with check (is_staff());

create policy conv_read on convalidations for select to authenticated
  using (is_staff() or student_id = auth.uid());
create policy conv_write on convalidations for all to authenticated using (is_staff()) with check (is_staff());

create policy inv_staff on invitations for all to authenticated
  using (is_staff()) with check (is_staff());

-- Horarios: administración edita; el resto solo ve versiones publicadas de sus grupos.
create policy tt_read on timetable_versions for select to authenticated using (
  is_staff() or (status = 'publicado' and (in_group(group_id) or teaches_group(group_id)))
);
create policy tt_write on timetable_versions for all to authenticated using (is_staff()) with check (is_staff());
create policy slots_read on timetable_slots for select to authenticated using (
  exists (select 1 from timetable_versions v where v.id = version_id)   -- hereda tt_read
);
create policy slots_write on timetable_slots for all to authenticated using (is_staff()) with check (is_staff());

create policy inst_read on institutional_events for select to authenticated
  using (status = 'publicado' or is_staff());
create policy inst_write on institutional_events for all to authenticated using (is_staff()) with check (is_staff());

-- Eventos académicos: el profesor solo en sus asignaturas; el alumno, si le afectan.
create function event_gs(e uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select group_subject_id from academic_events where id = e
$$;
create function event_has_targets(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from academic_event_targets where event_id = e)
$$;
create function event_targets_me(e uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from academic_event_targets where event_id = e and student_id = auth.uid())
$$;

create policy ae_read on academic_events for select to authenticated using (
  is_staff() or teaches(group_subject_id)
  or (student_requires(auth.uid(), group_subject_id) and (not event_has_targets(id) or event_targets_me(id)))
);
create policy ae_insert on academic_events for insert to authenticated
  with check ((teaches(group_subject_id) or is_staff()) and created_by = auth.uid());
create policy ae_change on academic_events for update to authenticated
  using (teaches(group_subject_id) or is_staff()) with check (teaches(group_subject_id) or is_staff());
create policy ae_delete on academic_events for delete to authenticated
  using (teaches(group_subject_id) or is_staff());

create policy aet_read on academic_event_targets for select to authenticated
  using (student_id = auth.uid() or is_staff() or teaches(event_gs(event_id)));
create policy aet_write on academic_event_targets for all to authenticated
  using (is_staff() or teaches(event_gs(event_id)))
  with check ((is_staff() or teaches(event_gs(event_id))) and student_requires(student_id, event_gs(event_id)));

create policy mat_read on materials for select to authenticated using (can_see_gs(group_subject_id));
create policy mat_write on materials for all to authenticated
  using (teaches(group_subject_id) or is_staff())
  with check ((teaches(group_subject_id) or is_staff()) and created_by = auth.uid());

create policy task_read on tasks for select to authenticated using (can_see_gs(group_subject_id));
create policy task_write on tasks for all to authenticated
  using (teaches(group_subject_id) or is_staff())
  with check ((teaches(group_subject_id) or is_staff()) and created_by = auth.uid());

create function task_gs(t uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select group_subject_id from tasks where id = t
$$;
create function task_due(t uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select due_at from tasks where id = t
$$;
create policy sub_read on submissions for select to authenticated
  using (student_id = auth.uid() or teaches(task_gs(task_id)) or is_staff());
-- El alumno crea y cambia su entrega solo hasta la fecha límite; nota y comentario son del profesor.
create policy sub_student_ins on submissions for insert to authenticated
  with check (student_id = auth.uid() and student_requires(auth.uid(), task_gs(task_id))
              and now() <= task_due(task_id) and grade is null and feedback is null);
create policy sub_student_upd on submissions for update to authenticated
  using (student_id = auth.uid() and now() <= task_due(task_id))
  with check (student_id = auth.uid() and grade is null and feedback is null);
create policy sub_teacher_grade on submissions for update to authenticated
  using (teaches(task_gs(task_id))) with check (teaches(task_gs(task_id)));

create policy att_read on attendance for select to authenticated
  using (student_id = auth.uid() or teaches(group_subject_id) or is_staff());
create policy att_write on attendance for insert to authenticated
  with check ((teaches(group_subject_id) or is_staff()) and recorded_by = auth.uid()
              and student_requires(student_id, group_subject_id));
create policy att_update on attendance for update to authenticated
  using (teaches(group_subject_id) or is_staff())
  with check ((teaches(group_subject_id) or is_staff()) and recorded_by = auth.uid());

create policy audit_read on audit_log for select to authenticated using (is_staff());
-- Nadie escribe la auditoría directamente: solo los triggers (security definer).

-- ───────────── Auditoría automática ─────────────
create function audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare row_data jsonb;
begin
  row_data := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  insert into audit_log (actor, action, entity, entity_id, data)
  values (auth.uid(), lower(tg_op), tg_table_name, row_data ->> 'id', row_data - 'token_hash');
  return null;
end $$;

create trigger audit_invitations after insert or update or delete on invitations for each row execute function audit();
create trigger audit_convalidations after insert or update or delete on convalidations for each row execute function audit();
create trigger audit_timetables after insert or update or delete on timetable_versions for each row execute function audit();
create trigger audit_inst_events after insert or update or delete on institutional_events for each row execute function audit();
create trigger audit_ac_events after insert or update or delete on academic_events for each row execute function audit();
create trigger audit_attendance after insert or update on attendance for each row execute function audit();
create trigger audit_profiles after update on profiles for each row execute function audit();

-- ───────────── Flujos con reglas propias ─────────────
-- Aceptar invitación: un solo uso, sin caducar ni revocar, todo en una transacción.
-- La llama el servidor con service_role tras crear el usuario de auth.
-- search_path incluye «extensions» porque en Supabase pgcrypto (digest) se instala ahí.
create function accept_invitation(raw_token text, new_user uuid) returns profiles
language plpgsql security definer set search_path = public, extensions as $$
declare
  inv invitations;
  p profiles;
begin
  select * into inv from invitations
  where token_hash = encode(digest(raw_token, 'sha256'), 'hex')
  for update;
  if not found then raise exception 'invitacion_no_valida'; end if;
  if inv.revoked_at is not null then raise exception 'invitacion_revocada'; end if;
  if inv.accepted_at is not null then raise exception 'invitacion_usada'; end if;
  if inv.expires_at < now() then raise exception 'invitacion_caducada'; end if;

  insert into profiles (id, full_name, email, role)
  values (new_user, inv.full_name, inv.email, inv.role)
  returning * into p;
  if inv.role = 'alumno' then
    insert into enrollments (student_id, group_id) values (new_user, inv.group_id);
  end if;
  update invitations set accepted_at = now(), accepted_user = new_user where id = inv.id;
  return p;
end $$;
revoke all on function accept_invitation(text, uuid) from public, anon, authenticated;

-- Vista previa para la pantalla "Activa tu cuenta" (solo servidor).
create function invitation_preview(raw_token text)
returns table (email text, full_name text, role app_role, group_name text, expires_at timestamptz, state text)
language sql stable security definer set search_path = public, extensions as $$
  select i.email, i.full_name, i.role, g.name, i.expires_at,
         case when i.revoked_at is not null then 'revocada'
              when i.accepted_at is not null then 'usada'
              when i.expires_at < now() then 'caducada'
              else 'valida' end
  from invitations i left join groups g on g.id = i.group_id
  where i.token_hash = encode(digest(raw_token, 'sha256'), 'hex')
$$;
revoke all on function invitation_preview(text) from public, anon, authenticated;

-- Publicar un horario: no se puede con celdas dudosas o con un profesor en dos sitios a la vez.
create function timetable_problems(v uuid)
returns table (slot_id uuid, problem text)
language sql stable security definer set search_path = public as $$
  select s.id, 'revisar' from timetable_slots s where s.version_id = v and s.needs_review
  union all
  select s.id, 'choque_profesor'
  from timetable_slots s
  join group_subjects gs on gs.id = s.group_subject_id
  join timetable_slots o on o.weekday = s.weekday and o.starts_at < s.ends_at and s.starts_at < o.ends_at and o.id <> s.id
  join timetable_versions ov on ov.id = o.version_id and ov.status = 'publicado' and ov.id <> v
  join group_subjects ogs on ogs.id = o.group_subject_id and ogs.teacher_id = gs.teacher_id
  where s.version_id = v and gs.teacher_id is not null
$$;

create function publish_timetable(v uuid) returns void
language plpgsql security definer set search_path = public as $$
declare g uuid;
begin
  if not is_staff() then raise exception 'sin_permiso'; end if;
  if exists (select 1 from timetable_problems(v)) then raise exception 'horario_con_problemas'; end if;
  select group_id into g from timetable_versions where id = v for update;
  update timetable_versions set status = 'borrador' where group_id = g and status = 'publicado';
  update timetable_versions set status = 'publicado', published_at = now() where id = v;
end $$;

create function publish_institutional(year uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not is_staff() then raise exception 'sin_permiso'; end if;
  if exists (select 1 from institutional_events where year_id = year and status = 'borrador' and needs_review) then
    raise exception 'calendario_con_dudas';
  end if;
  update institutional_events set status = 'publicado' where year_id = year and status = 'borrador';
  get diagnostics n = row_count;
  return n;
end $$;

-- Lista de clase para pasar lista: solo el alumnado que tiene que cursar la asignatura.
create function class_roster(gs uuid)
returns table (student_id uuid, full_name text)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name
  from group_subjects x
  join enrollments e on e.group_id = x.group_id
  join profiles p on p.id = e.student_id and p.active
  where x.id = gs and (teaches(gs) or is_staff()) and student_requires(p.id, gs)
  order by p.full_name
$$;
