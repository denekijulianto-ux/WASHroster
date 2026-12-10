-- Data identitas anggota (NIK KTP, paspor + masa berlaku) untuk keperluan administrasi penugasan.
-- Disimpan di members.ident (jsonb). RLS members yang sudah ada: hanya pemilik profil & admin yang bisa membaca.
-- Aman dijalankan ulang.
alter table public.members add column if not exists ident jsonb not null default '{}'::jsonb;

create or replace function public.save_my_ident(p jsonb) returns public.members
language plpgsql security definer set search_path = public as $$
declare r public.members; nik text; pno text; pi text; pe text;
begin
  if auth.uid() is null then raise exception 'Belum masuk' using errcode = '28000'; end if;
  select * into r from public.members where user_id = auth.uid();
  if r.id is null then raise exception 'Profil tidak ditemukan' using errcode = '22023'; end if;
  nik := regexp_replace(coalesce(p->>'nik', ''), '\D', '', 'g');
  if nik <> '' and length(nik) <> 16 then raise exception 'NIK harus 16 digit' using errcode = '22023'; end if;
  pno := upper(regexp_replace(coalesce(p->>'passport_no', ''), '\s', '', 'g'));
  if length(pno) > 20 then raise exception 'Nomor paspor terlalu panjang' using errcode = '22023'; end if;
  pi := coalesce(p->>'passport_issued', ''); pe := coalesce(p->>'passport_exp', '');
  if pi <> '' and pi !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Tanggal terbit paspor tidak valid' using errcode = '22023'; end if;
  if pe <> '' and pe !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Masa berlaku paspor tidak valid' using errcode = '22023'; end if;
  update public.members set ident = jsonb_build_object('nik', nik, 'passport_no', pno, 'passport_issued', pi, 'passport_exp', pe,
      'updatedAt', (extract(epoch from now()) * 1000)::bigint)
   where id = r.id returning * into r;
  return r;
end $$;
revoke all on function public.save_my_ident(jsonb) from public, anon;
grant execute on function public.save_my_ident(jsonb) to authenticated;
