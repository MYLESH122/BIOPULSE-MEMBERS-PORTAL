-- ============================================================================
-- BioPulse Safe Non-Destructive Migration (001_safe_fullstack_upgrade.sql)
-- ============================================================================
-- SAFE TO RUN ON AN EXISTING SUPABASE DATABASE:
-- - Does NOT drop or truncate any existing tables or user accounts.
-- - Uses IF NOT EXISTS / ADD COLUMN IF NOT EXISTS / ON CONFLICT DO NOTHING.
-- - Copies any existing data from legacy tables (admin_users, join_requests,
--   members, member_contacts, documents) into the upgraded tables non-destructively.
-- ============================================================================

-- 1. Ensure helper trigger function exists
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 2. Safely create admin_roles & migrate from admin_users if present
create table if not exists public.admin_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  role text not null check (role in ('Founder', 'Co-Founder', 'CEO')),
  created_at timestamptz not null default now()
);

alter table public.admin_roles enable row level security;

do $$
begin
  if to_regclass('public.admin_users') is not null then
    insert into public.admin_roles (user_id, email, full_name, role, created_at)
    select id, email, full_name, role, created_at
    from public.admin_users
    on conflict (user_id) do nothing;
  end if;
end $$;

-- Update is_admin() to check both admin_roles and legacy admin_users (if it exists)
create or replace function public.is_admin()
returns boolean
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  v_found boolean := false;
begin
  select exists (select 1 from public.admin_roles where user_id = auth.uid()) into v_found;
  if v_found then
    return true;
  end if;
  if to_regclass('public.admin_users') is not null then
    execute 'select exists (select 1 from public.admin_users where id = auth.uid())' into v_found;
  end if;
  return v_found;
end;
$$;

drop policy if exists "Admins can view admin_roles" on public.admin_roles;
create policy "Admins can view admin_roles"
  on public.admin_roles for select
  to authenticated
  using (public.is_admin() or user_id = auth.uid());

-- 3. Safely create profiles & migrate from members + member_contacts if present
create sequence if not exists public.member_id_seq start 1;

create or replace function public.generate_member_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  seq_val bigint;
  yr text;
begin
  seq_val := nextval('public.member_id_seq');
  yr := to_char(now() at time zone 'UTC', 'YYYY');
  return 'BP-' || yr || '-' || lpad(seq_val::text, 4, '0');
end;
$$;

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  member_code text not null unique default public.generate_member_code(),
  full_name text not null check (char_length(trim(full_name)) between 2 and 120),
  email text not null default '',
  phone text,
  department text not null,
  college_name text,
  year_of_study text,
  designation text not null,
  role text not null default 'Member',
  bio text,
  photo_url text,
  status text not null default 'approved' check (status in ('pending', 'approved', 'rejected')),
  joining_date date not null default current_date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_user_id on public.profiles(user_id);
create index if not exists idx_profiles_status on public.profiles(status);

alter table public.profiles enable row level security;

do $$
begin
  if to_regclass('public.members') is not null then
    insert into public.profiles (
      id, user_id, member_code, full_name, email, phone, department,
      designation, role, bio, photo_url, status, is_active, created_at, updated_at
    )
    select
      m.id,
      m.user_id,
      m.member_code,
      m.name,
      coalesce(mc.email, ''),
      mc.phone,
      m.department,
      m.designation,
      case when m.designation in ('Founder', 'Co-Founder', 'CEO') then m.designation else 'Member' end,
      m.bio,
      m.photo_url,
      case when m.is_active then 'approved' else 'rejected' end,
      m.is_active,
      m.created_at,
      m.updated_at
    from public.members m
    left join public.member_contacts mc on mc.member_id = m.id
    on conflict (id) do nothing;
  end if;
end $$;

create or replace function public.is_approved_member()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select public.is_admin() or exists (
    select 1
    from public.profiles
    where user_id = auth.uid()
      and status = 'approved'
      and is_active = true
  );
$$;

drop policy if exists "Approved members and admins can view profiles" on public.profiles;
create policy "Approved members and admins can view profiles"
  on public.profiles for select
  to authenticated
  using (public.is_admin() or user_id = auth.uid() or public.is_approved_member());

drop policy if exists "Only admins can insert profiles" on public.profiles;
create policy "Only admins can insert profiles"
  on public.profiles for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "Only admins can update profiles" on public.profiles;
create policy "Only admins can update profiles"
  on public.profiles for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Only admins can delete profiles" on public.profiles;
create policy "Only admins can delete profiles"
  on public.profiles for delete
  to authenticated
  using (public.is_admin());

-- 4. Safely create member_applications & migrate from join_requests if present
create table if not exists public.member_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  full_name text not null,
  email text not null,
  phone text not null,
  department text not null,
  college_name text not null default 'Not Specified',
  year_of_study text not null default 'Not Specified',
  introduction text not null,
  photo_path text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  designation text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.member_applications enable row level security;

do $$
begin
  if to_regclass('public.join_requests') is not null then
    insert into public.member_applications (
      id, user_id, full_name, email, phone, department,
      college_name, year_of_study, introduction, photo_path,
      status, designation, reviewed_by, reviewed_at, created_at
    )
    select
      id,
      user_id,
      name,
      email,
      phone,
      department,
      'Not Specified',
      'Not Specified',
      introduction,
      photo_path,
      case when status = 'accepted' then 'approved' else status end,
      designation,
      reviewed_by,
      reviewed_at,
      created_at
    from public.join_requests
    on conflict (id) do nothing;
  end if;
end $$;

drop policy if exists "Anyone can submit pending application" on public.member_applications;
create policy "Anyone can submit pending application"
  on public.member_applications for insert
  to anon, authenticated
  with check (
    status = 'pending'
    and designation is null
    and reviewed_by is null
    and reviewed_at is null
  );

drop policy if exists "Admins or applicant can view application" on public.member_applications;
create policy "Admins or applicant can view application"
  on public.member_applications for select
  to authenticated
  using (public.is_admin() or user_id = auth.uid());

drop policy if exists "Only admins can update applications" on public.member_applications;
create policy "Only admins can update applications"
  on public.member_applications for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Only admins can delete applications" on public.member_applications;
create policy "Only admins can delete applications"
  on public.member_applications for delete
  to authenticated
  using (public.is_admin());

-- 5. Safely extend existing projects table with new columns
alter table if exists public.projects
  add column if not exists start_date date,
  add column if not exists completion_date date,
  add column if not exists project_team text,
  add column if not exists created_by uuid references auth.users(id) on delete set null;

-- 6. Safely create project_members, project_documents, notifications, activity_logs
create table if not exists public.project_members (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  role_in_project text not null default 'Contributor',
  assigned_at timestamptz not null default now(),
  unique (project_id, profile_id)
);

alter table public.project_members enable row level security;

create table if not exists public.project_documents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete cascade,
  title text not null,
  description text,
  category text not null default 'Project Document',
  file_name text not null,
  file_path text not null,
  file_type text not null default 'application/octet-stream',
  file_size bigint,
  is_public boolean not null default false,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.project_documents enable row level security;

do $$
begin
  if to_regclass('public.documents') is not null then
    insert into public.project_documents (
      id, title, description, category, file_name, file_path, is_public, uploaded_by, created_at
    )
    select
      id, title, description, category, file_name, file_url, is_public, uploaded_by, created_at
    from public.documents
    on conflict (id) do nothing;
  end if;
end $$;

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid references auth.users(id) on delete cascade,
  title text not null,
  message text not null,
  type text not null default 'info' check (type in ('info', 'success', 'warning', 'project', 'announcement')),
  is_read boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.notifications enable row level security;

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  actor_name text not null,
  actor_role text not null,
  action text not null,
  target_type text not null,
  target_id text,
  details text,
  created_at timestamptz not null default now()
);

alter table public.activity_logs enable row level security;

-- 7. Safely create new storage buckets without touching existing ones
insert into storage.buckets (id, name, public, file_size_limit)
values
  ('profile-photos', 'profile-photos', false, 5242880),
  ('project-images', 'project-images', true, 10485760),
  ('project-documents', 'project-documents', false, 26214400),
  ('id-cards', 'id-cards', false, 5242880)
on conflict (id) do nothing;
