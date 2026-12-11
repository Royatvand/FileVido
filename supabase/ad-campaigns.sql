-- Shared video ad campaigns, public ad assets, and central event metrics.
-- Public users may read active campaigns and write limited playback events.
-- Only accounts with app_metadata.role = 'admin' can manage campaigns and video files.

create table if not exists public.ad_campaigns (
  id uuid primary key default gen_random_uuid(),
  campaign_name text not null check (char_length(btrim(campaign_name)) between 1 and 80),
  advertiser_name text not null check (char_length(btrim(advertiser_name)) between 1 and 80),
  advertiser_type text not null default 'broker' check (advertiser_type in ('broker', 'prop')),
  destination_url text not null check (destination_url ~* '^https?://'),
  placement text not null default 'all' check (placement in ('all', 'selected')),
  skip_after text not null default '5' check (skip_after in ('5', '10', '15', 'never')),
  video_path text not null check (video_path like 'campaigns/%'),
  video_name text not null,
  file_size bigint not null default 0 check (file_size between 1 and 52428800),
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  status text not null default 'draft' check (status in ('draft', 'active')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ad_campaigns_active_created_idx
  on public.ad_campaigns (status, placement, created_at);

alter table public.ad_campaigns enable row level security;

revoke all on public.ad_campaigns from anon, authenticated;
grant select on public.ad_campaigns to anon, authenticated;
grant insert (
  campaign_name, advertiser_name, advertiser_type, destination_url,
  placement, skip_after, video_path, video_name, file_size,
  duration_seconds, status
) on public.ad_campaigns to authenticated;
grant update (
  campaign_name, advertiser_name, advertiser_type, destination_url,
  placement, skip_after, video_path, video_name, file_size,
  duration_seconds, status, updated_at
) on public.ad_campaigns to authenticated;
grant delete on public.ad_campaigns to authenticated;

drop policy if exists "Public and admins can read ad campaigns" on public.ad_campaigns;
create policy "Public and admins can read ad campaigns"
  on public.ad_campaigns for select
  to anon, authenticated
  using (
    (status = 'active' and placement = 'all')
    or (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );

drop policy if exists "Admins can insert ad campaigns" on public.ad_campaigns;
create policy "Admins can insert ad campaigns"
  on public.ad_campaigns for insert
  to authenticated
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admins can update ad campaigns" on public.ad_campaigns;
create policy "Admins can update ad campaigns"
  on public.ad_campaigns for update
  to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admins can delete ad campaigns" on public.ad_campaigns;
create policy "Admins can delete ad campaigns"
  on public.ad_campaigns for delete
  to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create table if not exists public.ad_campaign_events (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.ad_campaigns(id) on delete cascade,
  visitor_id uuid not null,
  event_type text not null check (event_type in ('impression', 'completed', 'skipped', 'click')),
  created_at timestamptz not null default now(),
  unique (campaign_id, visitor_id, event_type)
);

create index if not exists ad_campaign_events_campaign_idx
  on public.ad_campaign_events (campaign_id, created_at desc);

alter table public.ad_campaign_events enable row level security;

revoke all on public.ad_campaign_events from anon, authenticated;
grant insert (campaign_id, visitor_id, event_type) on public.ad_campaign_events to anon, authenticated;
grant select on public.ad_campaign_events to authenticated;

drop policy if exists "Public can record events for active ad campaigns" on public.ad_campaign_events;
create policy "Public can record events for active ad campaigns"
  on public.ad_campaign_events for insert
  to anon, authenticated
  with check (
    event_type in ('impression', 'completed', 'skipped', 'click')
    and exists (
      select 1
      from public.ad_campaigns c
      where c.id = campaign_id
        and c.status = 'active'
        and c.placement = 'all'
    )
  );

drop policy if exists "Admins can read ad campaign events" on public.ad_campaign_events;
create policy "Admins can read ad campaign events"
  on public.ad_campaign_events for select
  to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create or replace view public.ad_campaign_metrics
with (security_invoker = true)
as
select
  c.id as campaign_id,
  count(e.id) filter (where e.event_type = 'impression')::integer as impressions,
  count(e.id) filter (where e.event_type = 'completed')::integer as completed,
  count(e.id) filter (where e.event_type = 'skipped')::integer as skipped,
  count(e.id) filter (where e.event_type = 'click')::integer as clicks
from public.ad_campaigns c
left join public.ad_campaign_events e on e.campaign_id = c.id
group by c.id;

revoke all on public.ad_campaign_metrics from anon, authenticated;
grant select on public.ad_campaign_metrics to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ad-videos',
  'ad-videos',
  true,
  52428800,
  array['video/mp4', 'video/webm', 'video/quicktime']::text[]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Admins can upload ad videos" on storage.objects;
create policy "Admins can upload ad videos"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'ad-videos'
    and (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );

drop policy if exists "Admins can update ad videos" on storage.objects;
create policy "Admins can update ad videos"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'ad-videos'
    and (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  )
  with check (
    bucket_id = 'ad-videos'
    and (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );

drop policy if exists "Admins can delete ad videos" on storage.objects;
create policy "Admins can delete ad videos"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'ad-videos'
    and (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );

drop policy if exists "Admins can list ad videos" on storage.objects;
create policy "Admins can list ad videos"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'ad-videos'
    and (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );
