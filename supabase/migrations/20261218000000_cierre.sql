-- ALMI CAMPUS · Justificantes adjuntos, solicitudes de convalidación del alumnado y avisos por correo.

-- ───────────── Justificante adjunto ─────────────
-- Ruta: justificantes/{student_id}/{archivo}
alter table absence_justifications add column document_path text;
insert into storage.buckets (id, name, public) values ('justificantes', 'justificantes', false) on conflict (id) do nothing;

-- El profesor ve el justificante solo si está en una petición de una asignatura suya.
create function public.can_read_justificante(path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from absence_justifications j
                 where j.document_path = path and teaches(attendance_gs(j.attendance_id)))
$$;

create policy just_files_read on storage.objects for select to authenticated
  using (bucket_id = 'justificantes' and (
    public.path_uuid(name, 1) = auth.uid() or public.is_guardian_of(public.path_uuid(name, 1))
    or public.is_staff() or public.can_read_justificante(name)));
create policy just_files_write on storage.objects for insert to authenticated
  with check (bucket_id = 'justificantes' and (
    public.path_uuid(name, 1) = auth.uid() or public.is_guardian_of(public.path_uuid(name, 1))));

-- ───────────── Solicitud de convalidación por el alumno ─────────────
-- Solo la crea pendiente, para sí y con el documento en su carpeta; la resuelve administración.
create policy conv_request on convalidations for insert to authenticated with check (
  student_id = auth.uid() and my_role() = 'alumno' and status = 'pendiente'
  and resolved_by is null and resolved_at is null
  and (document_path is null or public.path_uuid(document_path, 1) = auth.uid()));

-- ───────────── Avisos por correo ─────────────
-- El servidor marca los avisos al enviarlos, para no mandarlos dos veces.
alter table notifications add column emailed_at timestamptz;
