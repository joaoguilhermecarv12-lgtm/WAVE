-- Bloqueia a escrita direta com a chave anon; só usuários autenticados publicam.
alter table public.wave_tracks enable row level security;

create policy wave_tracks_no_anon_insert on public.wave_tracks as restrictive for insert to anon with check (false);
create policy wave_tracks_auth_insert on public.wave_tracks for insert to authenticated with check (true);
create policy wave_tracks_public_select on public.wave_tracks for select to anon, authenticated using (true);

create policy wave_audio_no_anon_insert on storage.objects as restrictive for insert to anon with check (bucket_id <> 'wave-audio');
create policy wave_audio_auth_insert on storage.objects for insert to authenticated with check (bucket_id = 'wave-audio');
