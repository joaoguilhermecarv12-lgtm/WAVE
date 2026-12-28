-- Esquema de dados para o SQL Editor do Supabase.
-- A configuração de acesso deve ser concluída separadamente antes de publicar.
create table if not exists public.wave_tracks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  artist text not null,
  album text,
  duration integer,
  cover_url text,
  source_type text not null default 'youtube' check (source_type in ('youtube', 'upload')),
  youtube_id text,
  audio_url text,
  posted_by text default 'Anônimo',
  created_at timestamptz not null default now()
);
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'wave_tracks' and column_name = 'source_type') then
    alter table public.wave_tracks add column source_type text not null default 'youtube' check (source_type in ('youtube', 'upload'));
    update public.wave_tracks set source_type = 'upload' where audio_url is not null;
  end if;
end $$;
alter table public.wave_tracks add column if not exists youtube_id text;
alter table public.wave_tracks add column if not exists posted_by text default 'Anônimo';
alter table public.wave_tracks alter column audio_url drop not null;
