-- Ejecuta esto en Supabase > SQL Editor (proyecto gratis)
create table if not exists public.reportes (
  id uuid primary key default gen_random_uuid(),
  creado timestamptz not null default now(),
  lugar int not null check (lugar between 0 and 30),
  dir int not null check (dir in (-1, 1))
);

alter table public.reportes enable row level security;

-- Cualquiera puede leer reportes recientes y crear nuevos. Nadie puede editar ni borrar desde la app.
create policy "leer reportes recientes" on public.reportes
  for select using (creado > now() - interval '2 hours');

create policy "crear reportes" on public.reportes
  for insert with check (true);

create index if not exists reportes_creado_idx on public.reportes (creado desc);
