-- ============================================================
--  Sorteo del amigo secreto
--  Pega TODO este archivo en Supabase → SQL Editor → Run.
--  (Se corre DESPUÉS de setup.sql. No borra las cartas. Se puede
--  correr varias veces sin romper nada.)
--
--  Las tablas de este archivo NO se pueden leer desde la página:
--  solo a través de las funciones de abajo, que revisan la clave.
--  Así nadie puede espiar a quién le tocó quién.
-- ============================================================

-- 1) Ajustes (una sola fila)
create table if not exists public.ajustes (
  id            int primary key default 1 check (id = 1),
  fase          text not null default 'cartas' check (fase in ('cartas', 'sorteo')),
  clave_publica text not null default '1234',          -- la que usa la familia
  clave_admin   text not null default 'navidad2026'    -- la del panel /admin
);
insert into public.ajustes (id) values (1) on conflict (id) do nothing;
alter table public.ajustes enable row level security;   -- sin políticas: nadie la lee directo

-- 2) Resultado del sorteo: quién le regala a quién
create table if not exists public.asignaciones (
  da_id      uuid primary key references public.cartas(id) on delete cascade,
  recibe_id  uuid not null unique references public.cartas(id) on delete cascade,
  manual     boolean not null default false,
  visto_at   timestamptz,
  check (da_id <> recibe_id)
);
alter table public.asignaciones enable row level security; -- sin políticas: nadie la lee directo

-- ------------------------------------------------------------
-- Funciones públicas (las usa la página principal)
-- ------------------------------------------------------------

-- Fase actual y lista de nombres (sin revelar nada del sorteo)
create or replace function public.estado_publico()
returns jsonb language sql security definer set search_path = public as $$
  select jsonb_build_object(
    'fase', (select fase from ajustes where id = 1),
    'participantes', case when (select fase from ajustes where id = 1) = 'sorteo' then
      coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', c.id, 'nombre', c.nombre, 'apodo', c.apodo,
                 'visto', a.visto_at is not null)
               order by lower(c.nombre))
        from asignaciones a join cartas c on c.id = a.da_id
      ), '[]'::jsonb)
    else '[]'::jsonb end
  );
$$;

-- Revela UNA vez a quién le regala esta persona y la bloquea para siempre
create or replace function public.revelar(p_da uuid, p_clave text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  aj ajustes;
  asig asignaciones;
  rec cartas;
begin
  select * into aj from ajustes where id = 1;
  if aj.fase <> 'sorteo' then return jsonb_build_object('error', 'cerrado'); end if;
  if trim(coalesce(p_clave, '')) <> aj.clave_publica then return jsonb_build_object('error', 'clave'); end if;

  select * into asig from asignaciones where da_id = p_da for update;
  if not found then return jsonb_build_object('error', 'no_existe'); end if;
  if asig.visto_at is not null then return jsonb_build_object('error', 'ya_visto'); end if;

  update asignaciones set visto_at = now() where da_id = p_da;
  select * into rec from cartas where id = asig.recibe_id;
  return jsonb_build_object('ok', true, 'recibe', jsonb_build_object(
    'nombre', rec.nombre, 'apodo', rec.apodo, 'deseos', rec.deseos));
end;
$$;

-- ------------------------------------------------------------
-- Funciones del panel (todas piden la clave del panel)
-- ------------------------------------------------------------

create or replace function public.admin_ok(p_clave text)
returns boolean language sql security definer set search_path = public as $$
  select exists (select 1 from ajustes where id = 1 and clave_admin = trim(coalesce(p_clave, '')));
$$;

create or replace function public.admin_estado(p_clave text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not admin_ok(p_clave) then raise exception 'clave_admin'; end if;
  return (
    select jsonb_build_object(
      'fase', aj.fase,
      'clave_publica', aj.clave_publica,
      'asignaciones', coalesce((
        select jsonb_agg(jsonb_build_object(
          'da_id', a.da_id, 'recibe_id', a.recibe_id, 'manual', a.manual, 'visto_at', a.visto_at))
        from asignaciones a), '[]'::jsonb))
    from ajustes aj where aj.id = 1);
end;
$$;

-- Reemplaza el sorteo completo: [{ "da_id": "...", "recibe_id": "...", "manual": true }, ...]
-- Quien conserva la misma pareja conserva su "ya lo vio"; quien cambia queda desbloqueado.
create or replace function public.admin_guardar_sorteo(p_clave text, p_asignaciones jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  viejo jsonb;
begin
  if not admin_ok(p_clave) then raise exception 'clave_admin'; end if;
  select coalesce(jsonb_object_agg(da_id::text, jsonb_build_object('r', recibe_id, 'v', visto_at)), '{}'::jsonb)
    into viejo from asignaciones;
  delete from asignaciones where true;
  insert into asignaciones (da_id, recibe_id, manual, visto_at)
  select s.d, s.r, s.m,
         case when (viejo -> (s.d::text) ->> 'r')::uuid = s.r
              then (viejo -> (s.d::text) ->> 'v')::timestamptz end
  from (
    select (x->>'da_id')::uuid as d, (x->>'recibe_id')::uuid as r, coalesce((x->>'manual')::boolean, false) as m
    from jsonb_array_elements(p_asignaciones) x
  ) s;
end;
$$;

create or replace function public.admin_borrar_sorteo(p_clave text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not admin_ok(p_clave) then raise exception 'clave_admin'; end if;
  delete from asignaciones where true;
  update ajustes set fase = 'cartas' where id = 1;
end;
$$;

create or replace function public.admin_set_fase(p_clave text, p_fase text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not admin_ok(p_clave) then raise exception 'clave_admin'; end if;
  update ajustes set fase = p_fase where id = 1;
end;
$$;

-- Deja que una persona vuelva a ver su resultado (p. ej. si perdió el teléfono)
create or replace function public.admin_desbloquear(p_clave text, p_da uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not admin_ok(p_clave) then raise exception 'clave_admin'; end if;
  update asignaciones set visto_at = null where da_id = p_da;
end;
$$;

-- Cambia la clave de la familia y/o la del panel (null = no cambiar)
create or replace function public.admin_set_claves(p_clave text, p_publica text, p_admin text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not admin_ok(p_clave) then raise exception 'clave_admin'; end if;
  update ajustes set
    clave_publica = coalesce(nullif(trim(p_publica), ''), clave_publica),
    clave_admin   = coalesce(nullif(trim(p_admin), ''), clave_admin)
  where id = 1;
end;
$$;

-- Permisos: la página (anon) solo puede EJECUTAR estas funciones
revoke all on function public.estado_publico() from public;
revoke all on function public.revelar(uuid, text) from public;
revoke all on function public.admin_ok(text) from public;
revoke all on function public.admin_estado(text) from public;
revoke all on function public.admin_guardar_sorteo(text, jsonb) from public;
revoke all on function public.admin_borrar_sorteo(text) from public;
revoke all on function public.admin_set_fase(text, text) from public;
revoke all on function public.admin_desbloquear(text, uuid) from public;
revoke all on function public.admin_set_claves(text, text, text) from public;

grant execute on function public.estado_publico() to anon, authenticated;
grant execute on function public.revelar(uuid, text) to anon, authenticated;
grant execute on function public.admin_ok(text) to anon, authenticated;
grant execute on function public.admin_estado(text) to anon, authenticated;
grant execute on function public.admin_guardar_sorteo(text, jsonb) to anon, authenticated;
grant execute on function public.admin_borrar_sorteo(text) to anon, authenticated;
grant execute on function public.admin_set_fase(text, text) to anon, authenticated;
grant execute on function public.admin_desbloquear(text, uuid) to anon, authenticated;
grant execute on function public.admin_set_claves(text, text, text) to anon, authenticated;
