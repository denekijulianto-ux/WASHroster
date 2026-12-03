-- Data profil dari CV yang diunggah & disetujui admin (fungsi cv-parse). Tidak ditimpa sinkron Google Form.
alter table public.members add column if not exists cv_data jsonb not null default '{}'::jsonb;
