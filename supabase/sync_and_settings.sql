-- Colunas adicionais em wave_profiles para sincronização entre dispositivos (PC, Web e PWA).
-- Execute no SQL Editor do Supabase (após wave_schema.sql e rls_isolation.sql).

alter table public.wave_profiles add column if not exists settings jsonb not null default '{}'::jsonb;
alter table public.wave_profiles add column if not exists taste_profile jsonb not null default '{}'::jsonb;
alter table public.wave_profiles add column if not exists search_history jsonb not null default '[]'::jsonb;
alter table public.wave_profiles add column if not exists play_history jsonb not null default '[]'::jsonb;

-- Garante que apenas o dono atualiza o próprio perfil.
alter table public.wave_profiles enable row level security;
drop policy if exists wave_profiles_update_own on public.wave_profiles;
create policy wave_profiles_update_own on public.wave_profiles
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
