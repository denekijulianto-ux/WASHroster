-- Ubahan admin pada kartu ID penugasan tertentu (nama, No. MIS, posisi, kegiatan, lokasi, tanggal, foto).
-- Hanya memengaruhi tampilan kartu; profil anggota dan data alert tidak berubah.
alter table public.candidates add column if not exists card_override jsonb not null default '{}'::jsonb;
