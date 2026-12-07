-- ============================================================
--  Intercambio de regalos · Navidad
--  Pega TODO este archivo en Supabase → SQL Editor → Run.
--  Se puede correr varias veces sin romper nada.
-- ============================================================

-- 1) Tabla donde se guardan las cartas
create table if not exists public.cartas (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  nombre      text not null,
  apodo       text,
  -- [{ "texto": "...", "link": "https://...", "fotos": ["https://..."] }, ...]
  deseos      jsonb not null default '[]'::jsonb
);

-- 2) Permisos abiertos (a propósito: es una página familiar y simple)
alter table public.cartas enable row level security;

drop policy if exists "cartas_select" on public.cartas;
drop policy if exists "cartas_insert" on public.cartas;
drop policy if exists "cartas_update" on public.cartas;
drop policy if exists "cartas_delete" on public.cartas;

create policy "cartas_select" on public.cartas for select to anon, authenticated using (true);
create policy "cartas_insert" on public.cartas for insert to anon, authenticated with check (true);
create policy "cartas_update" on public.cartas for update to anon, authenticated using (true) with check (true);
create policy "cartas_delete" on public.cartas for delete to anon, authenticated using (true);

-- 3) Carpeta pública para las fotos (máx. 10 MB por foto, solo imágenes)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', true, 10485760, array['image/*'])
on conflict (id) do update
  set public = true, file_size_limit = 10485760, allowed_mime_types = array['image/*'];

drop policy if exists "fotos_select" on storage.objects;
drop policy if exists "fotos_insert" on storage.objects;
drop policy if exists "fotos_delete" on storage.objects;

create policy "fotos_select" on storage.objects for select to anon, authenticated using (bucket_id = 'fotos');
create policy "fotos_insert" on storage.objects for insert to anon, authenticated with check (bucket_id = 'fotos');
create policy "fotos_delete" on storage.objects for delete to anon, authenticated using (bucket_id = 'fotos');
