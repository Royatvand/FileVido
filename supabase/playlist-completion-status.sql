-- Add an admin-managed completion state for course cards.
-- false = in progress (red badge); true = completed (green badge).
alter table public.playlists
  add column if not exists is_completed boolean not null default false;
