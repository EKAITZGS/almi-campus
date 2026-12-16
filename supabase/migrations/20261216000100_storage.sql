-- Archivos privados. Se descargan solo con URL firmada de corta duración.
-- Rutas:
--   apuntes/{group_subject_id}/{archivo}
--   entregas/{task_id}/{student_id}/{archivo}
--   convalidaciones/{student_id}/{archivo}
--   importaciones/{archivo}            (horarios y calendarios, solo administración)

insert into storage.buckets (id, name, public) values
  ('apuntes', 'apuntes', false),
  ('entregas', 'entregas', false),
  ('convalidaciones', 'convalidaciones', false),
  ('importaciones', 'importaciones', false)
on conflict (id) do nothing;

create function public.path_uuid(name text, part int) returns uuid
language sql immutable as $$
  select case when split_part(name, '/', part) ~ '^[0-9a-f-]{36}$'
              then split_part(name, '/', part)::uuid end
$$;

create policy apuntes_read on storage.objects for select to authenticated
  using (bucket_id = 'apuntes' and public.can_see_gs(public.path_uuid(name, 1)));
create policy apuntes_write on storage.objects for insert to authenticated
  with check (bucket_id = 'apuntes' and (public.teaches(public.path_uuid(name, 1)) or public.is_staff()));
create policy apuntes_delete on storage.objects for delete to authenticated
  using (bucket_id = 'apuntes' and (public.teaches(public.path_uuid(name, 1)) or public.is_staff()));

create policy entregas_read on storage.objects for select to authenticated
  using (bucket_id = 'entregas' and (
    public.path_uuid(name, 2) = auth.uid()
    or public.teaches(public.task_gs(public.path_uuid(name, 1)))
    or public.is_staff()));
create policy entregas_write on storage.objects for insert to authenticated
  with check (bucket_id = 'entregas' and public.path_uuid(name, 2) = auth.uid()
    and public.student_requires(auth.uid(), public.task_gs(public.path_uuid(name, 1)))
    and now() <= public.task_due(public.path_uuid(name, 1)));
create policy entregas_delete on storage.objects for delete to authenticated
  using (bucket_id = 'entregas' and public.path_uuid(name, 2) = auth.uid()
    and now() <= public.task_due(public.path_uuid(name, 1)));

create policy conv_files_read on storage.objects for select to authenticated
  using (bucket_id = 'convalidaciones' and (public.path_uuid(name, 1) = auth.uid() or public.is_staff()));
create policy conv_files_write on storage.objects for insert to authenticated
  with check (bucket_id = 'convalidaciones' and (public.path_uuid(name, 1) = auth.uid() or public.is_staff()));

create policy imports_staff on storage.objects for all to authenticated
  using (bucket_id = 'importaciones' and public.is_staff())
  with check (bucket_id = 'importaciones' and public.is_staff());
