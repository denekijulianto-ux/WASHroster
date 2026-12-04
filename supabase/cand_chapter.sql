-- Asal PMI anggota pada data kandidat terpilih (ditampilkan di "Penugasan berlangsung"
-- karena anggota tidak bisa membaca profil anggota lain). Aman dijalankan ulang.
alter table public.candidates add column if not exists chapter text;
update public.candidates c
   set chapter = case
     when nullif(trim(m.chapter),'') is null then nullif(trim(m.province),'')
     when nullif(trim(m.province),'') is not null and position(lower(trim(m.province)) in lower(m.chapter)) = 0
          and m.chapter !~* '(pusat|ifrc|partner)' then trim(m.chapter) || ', ' || trim(m.province)
     else trim(m.chapter) end
  from public.members m
 where m.id = c.member_id and c.state = 'terpilih' and c.chapter is null;
