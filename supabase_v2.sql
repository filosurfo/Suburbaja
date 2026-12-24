-- Ejecuta esto UNA vez en Supabase > SQL Editor (despues de supabase.sql).
-- Agrega: reportes con ubicacion manual y ubicacion compartida en vivo por pasajeros.

-- 1) Reportes: el lugar ahora es opcional; se puede mandar lat/lng
alter table public.reportes alter column lugar drop not null;
alter table public.reportes drop constraint if exists reportes_lugar_check;
alter table public.reportes add column if not exists lat double precision;
alter table public.reportes add column if not exists lng double precision;
alter table public.reportes drop constraint if exists reportes_ubicacion_check;
alter table public.reportes add constraint reportes_ubicacion_check check (
  (lugar between 0 and 30)
  or (lat between 32.0 and 33.0 and lng between -117.5 and -116.0)
);

-- 2) Ubicacion en vivo (anonima, sin nombre ni cuenta)
create table if not exists public.ubicaciones_vivas (
  id uuid primary key default gen_random_uuid(),
  sesion uuid not null,
  creado timestamptz not null default now(),
  lat double precision not null check (lat between 32.0 and 33.0),
  lng double precision not null check (lng between -117.5 and -116.0),
  dir int not null check (dir in (-1, 1))
);

alter table public.ubicaciones_vivas enable row level security;

drop policy if exists "leer ubicaciones recientes" on public.ubicaciones_vivas;
create policy "leer ubicaciones recientes" on public.ubicaciones_vivas
  for select using (creado > now() - interval '1 hour');

drop policy if exists "crear ubicaciones" on public.ubicaciones_vivas;
create policy "crear ubicaciones" on public.ubicaciones_vivas
  for insert with check (true);

create index if not exists ubicaciones_creado_idx on public.ubicaciones_vivas (creado desc);

grant select, insert on public.ubicaciones_vivas to anon;
grant select, insert on public.reportes to anon;

-- 3) Limpieza: la app borra datos de mas de 1 dia llamando a esta funcion
create or replace function public.limpiar_viejos()
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.ubicaciones_vivas where creado < now() - interval '1 day';
  delete from public.reportes where creado < now() - interval '1 day';
$$;

revoke all on function public.limpiar_viejos() from public;
grant execute on function public.limpiar_viejos() to anon;
