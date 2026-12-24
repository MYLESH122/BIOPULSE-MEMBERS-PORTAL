-- ============================================================================
-- BioPulse Full-Stack Platform — Supabase PostgreSQL Schema, Triggers & RLS
-- ============================================================================
-- Run this entire script in Supabase Dashboard -> SQL Editor.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Helper Trigger for updated_at
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. Admin Roles Table (Exactly 3 Equal Roles: Founder, Co-Founder, CEO)
-- ----------------------------------------------------------------------------
create table if not exists public.admin_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  role text not null check (role in ('Founder', 'Co-Founder', 'CEO')),
  created_at timestamptz not null default now()
);

alter table public.admin_roles enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_roles
    where user_id = auth.uid()
  );
$$;

create policy "Admins can view admin_roles"
  on public.admin_roles for select
  to authenticated
  using (public.is_admin() or user_id = auth.uid());

-- No INSERT/UPDATE/DELETE policies for anon/authenticated:
-- Admin accounts are initialized exclusively via backend init script (service_role) or Dashboard.

-- ----------------------------------------------------------------------------
-- 3. Member ID Sequence & Generator (BP-YYYY-0001)
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 4. Profiles Table (Approved Members & Executives)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  member_code text not null unique default public.generate_member_code(),
  full_name text not null check (char_length(trim(full_name)) between 2 and 120),
  email text not null,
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
create index if not exists idx_profiles_department on public.profiles(department);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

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

-- Public directory view (excludes private email/phone)
create or replace view public.public_team_directory as
select
  id,
  member_code,
  full_name,
  designation,
  department,
  college_name,
  year_of_study,
  photo_url,
  bio,
  joining_date
from public.profiles
where status = 'approved' and is_active = true;

create policy "Approved members and admins can view profiles"
  on public.profiles for select
  to authenticated
  using (public.is_admin() or user_id = auth.uid() or public.is_approved_member());

create policy "Only admins can insert profiles"
  on public.profiles for insert
  to authenticated
  with check (public.is_admin());

create policy "Only admins can update profiles"
  on public.profiles for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Only admins can delete profiles"
  on public.profiles for delete
  to authenticated
  using (public.is_admin());

-- ----------------------------------------------------------------------------
-- 5. Member Applications Table
-- ----------------------------------------------------------------------------
create table if not exists public.member_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  full_name text not null check (char_length(trim(full_name)) between 2 and 120),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text not null check (char_length(trim(phone)) between 6 and 30),
  department text not null check (char_length(trim(department)) between 2 and 80),
  college_name text not null check (char_length(trim(college_name)) between 2 and 160),
  year_of_study text not null check (char_length(trim(year_of_study)) between 1 and 40),
  introduction text not null check (char_length(trim(introduction)) between 15 and 2000),
  photo_path text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  designation text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_applications_status on public.member_applications(status);
create index if not exists idx_applications_user_id on public.member_applications(user_id);

alter table public.member_applications enable row level security;

create policy "Anyone can submit pending application"
  on public.member_applications for insert
  to anon, authenticated
  with check (
    status = 'pending'
    and designation is null
    and reviewed_by is null
    and reviewed_at is null
  );

create policy "Admins or applicant can view application"
  on public.member_applications for select
  to authenticated
  using (public.is_admin() or user_id = auth.uid());

create policy "Only admins can update applications"
  on public.member_applications for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Only admins can delete applications"
  on public.member_applications for delete
  to authenticated
  using (public.is_admin());

-- ----------------------------------------------------------------------------
-- 6. Atomic Approval RPC
-- ----------------------------------------------------------------------------
create or replace function public.approve_member_application(
  p_application_id uuid,
  p_designation text,
  p_public_photo_url text default null
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_app public.member_applications;
  v_profile public.profiles;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin access required';
  end if;

  select * into v_app
  from public.member_applications
  where id = p_application_id
  for update;

  if not found then
    raise exception 'Application not found';
  end if;

  if v_app.status = 'approved' then
    raise exception 'Application is already approved';
  end if;

  update public.member_applications
  set
    status = 'approved',
    designation = trim(p_designation),
    reviewed_by = auth.uid(),
    reviewed_at = now()
  where id = p_application_id;

  insert into public.profiles (
    user_id,
    full_name,
    email,
    phone,
    department,
    college_name,
    year_of_study,
    designation,
    role,
    bio,
    photo_url,
    status,
    is_active
  )
  values (
    v_app.user_id,
    v_app.full_name,
    v_app.email,
    v_app.phone,
    v_app.department,
    v_app.college_name,
    v_app.year_of_study,
    trim(p_designation),
    case
      when trim(p_designation) in ('Founder', 'Co-Founder', 'CEO') then trim(p_designation)
      else 'Member'
    end,
    v_app.introduction,
    p_public_photo_url,
    'approved',
    true
  )
  returning * into v_profile;

  return v_profile;
end;
$$;

-- ----------------------------------------------------------------------------
-- 7. Projects, Project Members & Project Documents
-- ----------------------------------------------------------------------------
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  tagline text,
  description text not null,
  category text not null default 'Biomedical AI',
  status text not null default 'Active',
  start_date date,
  completion_date date,
  project_team text,
  image_url text,
  highlights text[] not null default '{}',
  is_featured boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_projects_updated_at on public.projects;
create trigger trg_projects_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

alter table public.projects enable row level security;

create policy "Public can view projects"
  on public.projects for select
  to anon, authenticated
  using (true);

create policy "Only admins can insert projects"
  on public.projects for insert
  to authenticated
  with check (public.is_admin());

create policy "Only admins can update projects"
  on public.projects for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Only admins can delete projects"
  on public.projects for delete
  to authenticated
  using (public.is_admin());

create table if not exists public.project_members (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  role_in_project text not null default 'Contributor',
  assigned_at timestamptz not null default now(),
  unique (project_id, profile_id)
);

alter table public.project_members enable row level security;

create policy "Approved members and admins can view project_members"
  on public.project_members for select
  to authenticated
  using (public.is_approved_member());

create policy "Only admins can manage project_members"
  on public.project_members for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create table if not exists public.project_documents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete cascade,
  title text not null,
  description text,
  category text not null default 'Project Document',
  file_name text not null,
  file_path text not null,
  file_type text not null,
  file_size bigint,
  is_public boolean not null default false,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_project_documents_project_id on public.project_documents(project_id);

alter table public.project_documents enable row level security;

create policy "Approved members and admins can view project_documents"
  on public.project_documents for select
  to authenticated
  using (public.is_approved_member() or (is_public = true));

create policy "Only admins can manage project_documents"
  on public.project_documents for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- 8. Notifications Table (Realtime)
-- ----------------------------------------------------------------------------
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

create index if not exists idx_notifications_recipient on public.notifications(recipient_id);

alter table public.notifications enable row level security;

create policy "Approved members and admins can view their notifications"
  on public.notifications for select
  to authenticated
  using (
    public.is_admin()
    or (public.is_approved_member() and (recipient_id is null or recipient_id = auth.uid()))
  );

create policy "Only admins can create or delete notifications"
  on public.notifications for insert
  to authenticated
  with check (public.is_admin());

create policy "Users can mark own notifications read"
  on public.notifications for update
  to authenticated
  using (public.is_admin() or recipient_id = auth.uid())
  with check (public.is_admin() or recipient_id = auth.uid());

create policy "Only admins can delete notifications"
  on public.notifications for delete
  to authenticated
  using (public.is_admin());

-- ----------------------------------------------------------------------------
-- 9. Real-time Team Chat Messages
-- ----------------------------------------------------------------------------
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  channel_id text not null default 'general',
  sender_id text not null,
  sender_name text not null,
  sender_role text not null,
  content text not null check (char_length(trim(content)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists idx_chat_channel_created on public.chat_messages(channel_id, created_at);

alter table public.chat_messages enable row level security;

create policy "Approved members and admins can read chat"
  on public.chat_messages for select
  to authenticated
  using (public.is_approved_member());

create policy "Approved members and admins can send chat"
  on public.chat_messages for insert
  to authenticated
  with check (public.is_approved_member());

create policy "Only admins can delete chat"
  on public.chat_messages for delete
  to authenticated
  using (public.is_admin());

-- ----------------------------------------------------------------------------
-- 10. Activity Logs (Admin Audit Trail)
-- ----------------------------------------------------------------------------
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

create index if not exists idx_activity_logs_created on public.activity_logs(created_at desc);

alter table public.activity_logs enable row level security;

create policy "Only admins can view activity logs"
  on public.activity_logs for select
  to authenticated
  using (public.is_admin());

create policy "Only admins can insert activity logs"
  on public.activity_logs for insert
  to authenticated
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- 11. Gallery, Posts, Contact Messages, Site Settings
-- ----------------------------------------------------------------------------
create table if not exists public.gallery_photos (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  caption text,
  category text not null default 'Innovation',
  image_url text not null,
  created_at timestamptz not null default now()
);

alter table public.gallery_photos enable row level security;

create policy "Public can view gallery"
  on public.gallery_photos for select
  to anon, authenticated
  using (true);

create policy "Only admins can manage gallery"
  on public.gallery_photos for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  summary text,
  content text not null,
  cover_url text,
  published boolean not null default true,
  author_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.posts enable row level security;

create policy "Public can view published posts"
  on public.posts for select
  to anon, authenticated
  using (published = true or public.is_admin());

create policy "Only admins can manage posts"
  on public.posts for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  subject text not null check (char_length(trim(subject)) between 2 and 200),
  message text not null check (char_length(trim(message)) between 10 and 3000),
  created_at timestamptz not null default now()
);

alter table public.contact_messages enable row level security;

create policy "Anyone can submit contact message"
  on public.contact_messages for insert
  to anon, authenticated
  with check (true);

create policy "Only admins can view or delete contact messages"
  on public.contact_messages for select
  to authenticated
  using (public.is_admin());

create policy "Only admins can delete contact messages"
  on public.contact_messages for delete
  to authenticated
  using (public.is_admin());

create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.site_settings enable row level security;

create policy "Public can view site_settings"
  on public.site_settings for select
  to anon, authenticated
  using (true);

create policy "Only admins can manage site_settings"
  on public.site_settings for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- 12. Enable Supabase Realtime
-- ----------------------------------------------------------------------------
alter publication supabase_realtime add table public.chat_messages;
alter publication supabase_realtime add table public.notifications;

-- ----------------------------------------------------------------------------
-- 13. Storage Buckets & Policies
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('profile-photos', 'profile-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('project-images', 'project-images', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  ('project-documents', 'project-documents', false, 26214400, array[
    'application/pdf',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/jpeg',
    'image/png',
    'image/webp'
  ]),
  ('id-cards', 'id-cards', false, 5242880, array['image/png', 'application/pdf']),
  ('public-media', 'public-media', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

-- profile-photos (private: anyone can upload during registration; only admins or owner can read)
create policy "Anyone can upload profile photo"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'profile-photos');

create policy "Admins can view profile photos"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'profile-photos' and public.is_admin());

-- project-images (public read, admin write)
create policy "Public can view project-images"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'project-images');

create policy "Only admins can manage project-images"
  on storage.objects for all
  to authenticated
  using (bucket_id = 'project-images' and public.is_admin())
  with check (bucket_id = 'project-images' and public.is_admin());

-- project-documents (approved members can read, only admins can upload/delete)
create policy "Approved members can view project-documents"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'project-documents' and public.is_approved_member());

create policy "Only admins can manage project-documents"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'project-documents' and public.is_admin());

create policy "Only admins can delete project-documents"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'project-documents' and public.is_admin());

-- id-cards (approved members can read own/all, admins can manage)
create policy "Approved members can view id-cards"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'id-cards' and public.is_approved_member());

create policy "Only admins can manage id-cards"
  on storage.objects for all
  to authenticated
  using (bucket_id = 'id-cards' and public.is_admin())
  with check (bucket_id = 'id-cards' and public.is_admin());

-- public-media
create policy "Public can view public-media"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'public-media');

create policy "Only admins can manage public-media"
  on storage.objects for all
  to authenticated
  using (bucket_id = 'public-media' and public.is_admin())
  with check (bucket_id = 'public-media' and public.is_admin());
