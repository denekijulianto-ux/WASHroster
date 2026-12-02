-- =====================================================================
-- Kode penugasan berkelanjutan per jenis penugasan:
--   WASH-<KODE JENIS>-<TAHUN>-<URUT>   mis. WASH-PLT-2026-003 = Pelatihan ke-3 tahun 2026
-- Nomor diberikan server (trigger) sehingga tidak pernah bentrok; tidak dipakai ulang walau alert dihapus.
-- No. kartu mengikuti kode alert: WASH-PLT-2026-003-01, -02, ...
-- =====================================================================
alter table public.alerts add column if not exists cat_code text;
alter table public.alerts add column if not exists seq int;

create table if not exists public.alert_code_seq (
  cat text not null, yr int not null, last int not null default 0, primary key (cat, yr)
);
alter table public.alert_code_seq enable row level security;
revoke all on public.alert_code_seq from anon, authenticated;

create or replace function public._cat_code(p_kind text, p_sub text) returns text
language sql immutable set search_path = public as $$
  select case lower(coalesce(p_sub, ''))
    when 'banjir' then 'BJR' when 'gempa bumi' then 'GMP' when 'tsunami' then 'TSN' when 'erupsi gunung api' then 'ERP'
    when 'tanah longsor' then 'LGS' when 'kekeringan' then 'KKR' when 'kebakaran' then 'KBR' when 'wabah penyakit' then 'WBH'
    when 'pengungsian' then 'PGS' when 'pelatihan' then 'PLT' when 'workshop' then 'WSP' when 'simulasi' then 'SML'
    when 'asesmen/survei' then 'ASM' when 'fasilitasi kegiatan' then 'FSL' when 'lainnya' then case when p_kind = 'non_bencana' then 'LNB' else 'LBN' end
    else coalesce(nullif(upper(left(regexp_replace(coalesce(p_sub, ''), '[^A-Za-z]', '', 'g'), 3)), ''), case when p_kind = 'non_bencana' then 'NBN' else 'BNC' end)
  end
$$;

create or replace function public._alert_code() returns trigger
language plpgsql security definer set search_path = public as $$
declare c text; y int; n int;
begin
  c := public._cat_code(new.kind, new.emergency);
  y := extract(year from coalesce(new.start_date, now()))::int;
  insert into public.alert_code_seq (cat, yr, last) values (c, y, 1)
  on conflict (cat, yr) do update set last = public.alert_code_seq.last + 1
  returning last into n;
  new.cat_code := c; new.seq := n;
  new.code := 'WASH-' || c || '-' || y || '-' || lpad(n::text, 3, '0');
  return new;
end $$;
drop trigger if exists alerts_code on public.alerts;
create trigger alerts_code before insert on public.alerts for each row execute function public._alert_code();

-- Kode tidak bisa diubah lewat aplikasi setelah terbit.
create or replace function public._alert_code_lock() returns trigger
language plpgsql set search_path = public as $$
begin
  new.code := old.code; new.cat_code := old.cat_code; new.seq := old.seq; return new;
end $$;
drop trigger if exists alerts_code_lock on public.alerts;
create trigger alerts_code_lock before update on public.alerts for each row execute function public._alert_code_lock();

-- Penomoran ulang data lama (urut tanggal dibuat) + no. kartunya.
do $$
declare r record; c text; y int; n int; newcode text;
begin
  if exists (select 1 from public.alerts where cat_code is null) then
    alter table public.alerts disable trigger alerts_code_lock;
    for r in select * from public.alerts where cat_code is null order by created_at loop
      c := public._cat_code(r.kind, r.emergency); y := extract(year from coalesce(r.start_date, r.created_at))::int;
      insert into public.alert_code_seq (cat, yr, last) values (c, y, 1)
      on conflict (cat, yr) do update set last = public.alert_code_seq.last + 1 returning last into n;
      newcode := 'WASH-' || c || '-' || y || '-' || lpad(n::text, 3, '0');
      update public.candidates set card_no = newcode || substring(card_no from length(r.code) + 1)
        where alert_id = r.id and card_no is not null and card_no like r.code || '-%';
      update public.alerts set code = newcode, cat_code = c, seq = n where id = r.id;
    end loop;
    alter table public.alerts enable trigger alerts_code_lock;
  end if;
end $$;
