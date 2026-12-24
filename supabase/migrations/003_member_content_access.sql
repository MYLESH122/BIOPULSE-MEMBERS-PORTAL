-- Safe migration: allow approved members (plus admins) to manage projects, gallery_photos, posts, and public-media
drop policy if exists "Only admins can insert projects" on public.projects;
drop policy if exists "Only admins can update projects" on public.projects;
drop policy if exists "Only admins can delete projects" on public.projects;

create policy "Approved members and admins can insert projects"
  on public.projects for insert
  to authenticated
  with check (public.is_approved_member());

create policy "Approved members and admins can update projects"
  on public.projects for update
  to authenticated
  using (public.is_approved_member())
  with check (public.is_approved_member());

create policy "Approved members and admins can delete projects"
  on public.projects for delete
  to authenticated
  using (public.is_approved_member());

drop policy if exists "Only admins can manage gallery" on public.gallery_photos;
create policy "Approved members and admins can manage gallery"
  on public.gallery_photos for all
  to authenticated
  using (public.is_approved_member())
  with check (public.is_approved_member());

drop policy if exists "Only admins can manage posts" on public.posts;
create policy "Approved members and admins can manage posts"
  on public.posts for all
  to authenticated
  using (public.is_approved_member())
  with check (public.is_approved_member());

drop policy if exists "Only admins can manage public-media" on storage.objects;
create policy "Approved members and admins can manage public-media"
  on storage.objects for all
  to authenticated
  using (bucket_id = 'public-media' and public.is_approved_member())
  with check (bucket_id = 'public-media' and public.is_approved_member());
