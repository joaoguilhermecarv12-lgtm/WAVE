-- Isolamento por usuário (RLS) + Perfis públicos e tabela de Amigos (follows)
-- Execute este arquivo no SQL Editor do Supabase.

-- 1) Perfis públicos
create table if not exists public.wave_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  display_name text,
  avatar_url text,
  updated_at timestamptz not null default now()
);
alter table public.wave_profiles add column if not exists username text unique;
alter table public.wave_profiles add column if not exists display_name text;
alter table public.wave_profiles add column if not exists avatar_url text;
alter table public.wave_profiles enable row level security;

drop policy if exists wave_profiles_read_auth on public.wave_profiles;
create policy wave_profiles_read_auth on public.wave_profiles
  for select to authenticated using (true);

drop policy if exists wave_profiles_insert_own on public.wave_profiles;
create policy wave_profiles_insert_own on public.wave_profiles
  for insert to authenticated with check (auth.uid() = id);

drop policy if exists wave_profiles_update_own on public.wave_profiles;
create policy wave_profiles_update_own on public.wave_profiles
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists wave_profiles_delete_own on public.wave_profiles;
create policy wave_profiles_delete_own on public.wave_profiles
  for delete to authenticated using (auth.uid() = id);

-- 2) Favoritos privados por usuário
alter table if exists public.wave_favorites enable row level security;
drop policy if exists wave_favorites_select_own on public.wave_favorites;
create policy wave_favorites_select_own on public.wave_favorites
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists wave_favorites_insert_own on public.wave_favorites;
create policy wave_favorites_insert_own on public.wave_favorites
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists wave_favorites_update_own on public.wave_favorites;
create policy wave_favorites_update_own on public.wave_favorites
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists wave_favorites_delete_own on public.wave_favorites;
create policy wave_favorites_delete_own on public.wave_favorites
  for delete to authenticated using (auth.uid() = user_id);

-- 3) Playlists privadas por usuário
alter table if exists public.wave_playlists enable row level security;
drop policy if exists wave_playlists_select_own on public.wave_playlists;
create policy wave_playlists_select_own on public.wave_playlists
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists wave_playlists_insert_own on public.wave_playlists;
create policy wave_playlists_insert_own on public.wave_playlists
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists wave_playlists_update_own on public.wave_playlists;
create policy wave_playlists_update_own on public.wave_playlists
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists wave_playlists_delete_own on public.wave_playlists;
create policy wave_playlists_delete_own on public.wave_playlists
  for delete to authenticated using (auth.uid() = user_id);

-- 4) Relacionamento de amigos (Seguir / Seguidores)
create table if not exists public.wave_follows (
  follower_id uuid not null references auth.users(id) on delete cascade,
  following_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);
alter table public.wave_follows enable row level security;

drop policy if exists wave_follows_select_auth on public.wave_follows;
create policy wave_follows_select_auth on public.wave_follows
  for select to authenticated using (true);

drop policy if exists wave_follows_insert_own on public.wave_follows;
create policy wave_follows_insert_own on public.wave_follows
  for insert to authenticated with check (auth.uid() = follower_id);

drop policy if exists wave_follows_delete_own on public.wave_follows;
create policy wave_follows_delete_own on public.wave_follows
  for delete to authenticated using (auth.uid() = follower_id);
