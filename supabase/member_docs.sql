-- =====================================================================
-- CV online anggota + dokumen pendukung (sertifikat pelatihan, TOT/fasilitator, sertifikat lain).
--  * save_my_cv(p): anggota memperbarui data CV-nya sendiri (members.cv_data) — tidak ditimpa sinkron Form.
--  * member_docs + bucket privat "docs": hanya pemilik dan admin yang bisa melihat/mengunduh.
-- Aman dijalankan ulang.
-- =====================================================================
alter table public.members add column if not exists cv_data jsonb not null default '{}'::jsonb;

create or replace function public.save_my_cv(p jsonb) returns public.members
language plpgsql security definer set search_path = public as $$
declare r public.members; k text; clean jsonb := '{}'::jsonb;
  allowed text[] := array['position','education','study','experience','wants','confident','trainings','certs','skills_extra','activity','contribution','field_history'];
begin
  if auth.uid() is null then raise exception 'Belum masuk' using errcode = '28000'; end if;
  select * into r from public.members where user_id = auth.uid();
  if r.id is null then raise exception 'Profil tidak ditemukan' using errcode = '22023'; end if;
  foreach k in array allowed loop
    if p ? k then clean := clean || jsonb_build_object(k, left(coalesce(p->>k, ''), 4000)); end if;
  end loop;
  update public.members set
    cv_data = cv_data || clean || jsonb_build_object('updatedAt', (extract(epoch from now()) * 1000)::bigint, 'source', 'anggota'),
    lang = case when p ? 'lang' then left(coalesce(p->>'lang', ''), 300) else lang end
  where id = r.id returning * into r;
  return r;
end $$;
revoke all on function public.save_my_cv(jsonb) from public, anon;
grant execute on function public.save_my_cv(jsonb) to authenticated;

create table if not exists public.member_docs (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id) on delete cascade,
  kind text not null check (kind in ('pelatihan', 'tot', 'sertifikat', 'lainnya')),
  title text not null check (length(title) between 2 and 200),
  issuer text not null default '',
  year int check (year between 1960 and 2100),
  path text not null,
  mime text not null default '',
  size int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists member_docs_member on public.member_docs (member_id);
alter table public.member_docs enable row level security;
drop policy if exists docs_read on public.member_docs;
drop policy if exists docs_insert on public.member_docs;
drop policy if exists docs_delete on public.member_docs;
create policy docs_read on public.member_docs for select to authenticated using (public.is_admin() or member_id = public.my_member_id());
create policy docs_insert on public.member_docs for insert to authenticated with check (public.is_admin() or member_id = public.my_member_id());
create policy docs_delete on public.member_docs for delete to authenticated using (public.is_admin() or member_id = public.my_member_id());
grant select, insert, delete on public.member_docs to authenticated;
revoke all on public.member_docs from anon;

-- Bucket privat: path = <member_id>/<uuid>.<ext>
insert into storage.buckets (id, name, public, file_size_limit) values ('docs', 'docs', false, 10485760)
on conflict (id) do update set public = false, file_size_limit = 10485760;
drop policy if exists docs_obj_read on storage.objects;
drop policy if exists docs_obj_insert on storage.objects;
drop policy if exists docs_obj_delete on storage.objects;
create policy docs_obj_read on storage.objects for select to authenticated
  using (bucket_id = 'docs' and (public.is_admin() or (storage.foldername(name))[1] = public.my_member_id()::text));
create policy docs_obj_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'docs' and (public.is_admin() or (storage.foldername(name))[1] = public.my_member_id()::text));
create policy docs_obj_delete on storage.objects for delete to authenticated
  using (bucket_id = 'docs' and (public.is_admin() or (storage.foldername(name))[1] = public.my_member_id()::text));
