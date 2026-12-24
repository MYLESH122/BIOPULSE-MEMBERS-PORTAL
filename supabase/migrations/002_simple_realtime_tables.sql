-- Non-destructive migration for biopulse_projects and biopulse_team
create table if not exists public.biopulse_projects (
  id uuid default gen_random_uuid() primary key,
  title text not null,
  tag text default 'Innovation',
  description text default '',
  created_at timestamptz default now()
);

create table if not exists public.biopulse_team (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  role text default 'Member',
  bio text default '',
  created_at timestamptz default now()
);

alter table public.biopulse_projects enable row level security;
alter table public.biopulse_team enable row level security;

drop policy if exists "Public read write projects" on public.biopulse_projects;
create policy "Public read write projects"
  on public.biopulse_projects for all
  using (true)
  with check (true);

drop policy if exists "Public read write team" on public.biopulse_team;
create policy "Public read write team"
  on public.biopulse_team for all
  using (true)
  with check (true);

alter publication supabase_realtime add table public.biopulse_projects;
alter publication supabase_realtime add table public.biopulse_team;
