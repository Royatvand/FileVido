-- Add api.video as a supported video source while preserving all existing Aparat records.
alter table public.videos
  add column if not exists video_provider text not null default 'aparat',
  add column if not exists api_video_id text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'videos_video_provider_check'
      and conrelid = 'public.videos'::regclass
  ) then
    alter table public.videos
      add constraint videos_video_provider_check
      check (video_provider in ('aparat', 'api_video'));
  end if;
end $$;

create unique index if not exists videos_api_video_id_uidx
  on public.videos (api_video_id)
  where api_video_id is not null;
