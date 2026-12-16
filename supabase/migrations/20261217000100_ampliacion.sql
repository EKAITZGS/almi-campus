-- ALMI CAMPUS · Ampliación: familias, notas por evaluación, justificación de faltas y avisos.

-- ───────────── Familias ─────────────
create table guardians (
  guardian_id uuid not null references profiles (id) on delete cascade,
  student_id uuid not null references profiles (id) on delete cascade,
  primary key (guardian_id, student_id)
);
alter table guardians enable row level security;

create function is_guardian_of(s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from guardians where guardian_id = auth.uid() and student_id = s)
    and my_role() = 'familia'
$$;

create policy guardians_read on guardians for select to authenticated
  using (guardian_id = auth.uid() or is_staff());
create policy guardians_write on guardians for all to authenticated using (is_staff()) with check (is_staff());

-- La familia ve el nombre de su hijo/a y las asignaturas que cursa (no las convalidadas).
create policy profiles_read_family on profiles for select to authenticated using (is_guardian_of(id));
create policy gs_read_family on group_subjects for select to authenticated using (
  exists (select 1 from guardians g where g.guardian_id = auth.uid() and student_requires(g.student_id, id))
  and my_role() = 'familia');
create policy groups_read_family on groups for select to authenticated using (
  exists (select 1 from guardians g join enrollments e on e.student_id = g.student_id
          where g.guardian_id = auth.uid() and e.group_id = groups.id)
  and my_role() = 'familia');
create policy att_read_family on attendance for select to authenticated using (is_guardian_of(student_id));

-- Invitaciones de familia: van ligadas a un alumno concreto.
alter table invitations add column student_id uuid references profiles (id);
alter table invitations add constraint invitation_family_student check (role <> 'familia' or student_id is not null);

create or replace function accept_invitation(raw_token text, new_user uuid) returns profiles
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
  elsif inv.role = 'familia' then
    insert into guardians (guardian_id, student_id) values (new_user, inv.student_id);
  end if;
  update invitations set accepted_at = now(), accepted_user = new_user where id = inv.id;
  return p;
end $$;
revoke all on function accept_invitation(text, uuid) from public, anon, authenticated;

-- ───────────── Notas por evaluación ─────────────
create table term_grades (
  id uuid primary key default gen_random_uuid(),
  group_subject_id uuid not null references group_subjects (id) on delete cascade,
  student_id uuid not null references profiles (id) on delete cascade,
  term text not null check (term in ('1', '2', '3', 'final')),
  grade numeric(4, 2) check (grade between 0 and 10),
  comment text,
  published boolean not null default false,
  updated_by uuid not null references profiles (id),
  updated_at timestamptz not null default now(),
  unique (group_subject_id, student_id, term)
);
alter table term_grades enable row level security;

-- Alumnado y familias solo ven notas publicadas; el profesorado, las de sus asignaturas.
create policy tg_read on term_grades for select to authenticated using (
  is_staff() or teaches(group_subject_id)
  or (published and (student_id = auth.uid() or is_guardian_of(student_id))));
create policy tg_insert on term_grades for insert to authenticated
  with check ((teaches(group_subject_id) or is_staff()) and updated_by = auth.uid()
              and student_requires(student_id, group_subject_id));
create policy tg_update on term_grades for update to authenticated
  using (teaches(group_subject_id) or is_staff())
  with check ((teaches(group_subject_id) or is_staff()) and updated_by = auth.uid());
create trigger audit_term_grades after insert or update on term_grades for each row execute function audit();

-- ───────────── Justificación de faltas ─────────────
create table absence_justifications (
  id uuid primary key default gen_random_uuid(),
  attendance_id uuid not null unique references attendance (id) on delete cascade,
  student_id uuid not null references profiles (id) on delete cascade,
  requested_by uuid not null default auth.uid() references profiles (id),
  reason text not null check (length(trim(reason)) > 0),
  status text not null default 'pendiente' check (status in ('pendiente', 'aceptada', 'rechazada')),
  reviewed_by uuid references profiles (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table absence_justifications enable row level security;

create function attendance_gs(a uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select group_subject_id from attendance where id = a
$$;
create function attendance_owner(a uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select student_id from attendance where id = a and status in ('A', 'R')
$$;

create policy aj_read on absence_justifications for select to authenticated using (
  student_id = auth.uid() or is_guardian_of(student_id) or is_staff() or teaches(attendance_gs(attendance_id)));
-- Pide el propio alumno o su familia, solo para una falta o retraso suyo, y queda pendiente.
create policy aj_insert on absence_justifications for insert to authenticated with check (
  attendance_owner(attendance_id) = student_id
  and (student_id = auth.uid() or is_guardian_of(student_id))
  and requested_by = auth.uid() and status = 'pendiente' and reviewed_by is null);
create policy aj_review on absence_justifications for update to authenticated
  using (teaches(attendance_gs(attendance_id)) or is_staff())
  with check ((teaches(attendance_gs(attendance_id)) or is_staff()) and reviewed_by = auth.uid());

-- Al aceptar, la falta pasa a justificada sin tocar quién la registró.
create function apply_justification() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'aceptada' and old.status is distinct from 'aceptada' then
    update attendance set status = 'J', justification = new.reason where id = new.attendance_id;
  end if;
  new.reviewed_at := now();
  return new;
end $$;
create trigger aj_apply before update on absence_justifications for each row execute function apply_justification();
create trigger audit_justifications after insert or update on absence_justifications for each row execute function audit();

-- ───────────── Avisos dentro de la plataforma ─────────────
create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  title text not null,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user on notifications (user_id, created_at desc);
alter table notifications enable row level security;
create policy notif_own on notifications for select to authenticated using (user_id = auth.uid());
create policy notif_mark on notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
-- Nadie inserta directamente: solo las funciones de abajo.

-- Avisa a un alumno y a sus familias.
create function notify_student(s uuid, t text, l text) returns void
language sql security definer set search_path = public as $$
  insert into notifications (user_id, title, link)
  select x, t, case when x = s then l else '/familia' end
  from (select s as x union select guardian_id from guardians where student_id = s) who
$$;
revoke all on function notify_student(uuid, text, text) from public, anon, authenticated;

-- Lo llama la app después de crear un evento y, si lo hay, sus destinatarios:
-- avisa solo a quien puede verlo (los marcados, o todo el que cursa la asignatura).
create function notify_event(e uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare ev academic_events; n integer := 0; s uuid;
begin
  select * into ev from academic_events where id = e;
  if not found or not (teaches(ev.group_subject_id) or is_staff()) then raise exception 'sin_permiso'; end if;
  for s in
    select student_id from academic_event_targets where event_id = e
    union
    select en.student_id from enrollments en join group_subjects x on x.group_id = en.group_id
    where x.id = ev.group_subject_id and student_requires(en.student_id, ev.group_subject_id)
      and not exists (select 1 from academic_event_targets where event_id = e)
  loop
    perform notify_student(s, 'Nuevo: ' || ev.title, '/asignaturas/' || ev.group_subject_id);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function notify_event(uuid) from public, anon;
grant execute on function notify_event(uuid) to authenticated;

create function notify_grade() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'term_grades' then
    if new.published and (tg_op = 'INSERT' or not old.published) then
      perform notify_student(new.student_id, 'Nota publicada', '/asignaturas/' || new.group_subject_id);
    end if;
  elsif new.grade is not null and old.grade is null then
    perform notify_student(new.student_id, 'Tarea corregida', '/tareas/' || new.task_id);
  end if;
  return null;
end $$;
create trigger tg_notify after insert or update on term_grades for each row execute function notify_grade();
create trigger sub_notify after update on submissions for each row execute function notify_grade();

create function notify_justification() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status <> old.status then
    perform notify_student(new.student_id, 'Justificación ' || new.status, '/asignaturas/' || attendance_gs(new.attendance_id));
  end if;
  return null;
end $$;
create trigger aj_notify after update on absence_justifications for each row execute function notify_justification();
