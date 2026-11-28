-- مصاحبه با تریدرها: هر مصاحبه یک ردیف در جدول videos است با kind = 'interview'.
-- امن برای اجرای چندباره؛ ویدیوهای فعلی خودکار kind = 'lesson' می‌گیرند.
alter table public.videos
  add column if not exists kind text not null default 'lesson';

alter table public.videos
  drop constraint if exists videos_kind_check;
alter table public.videos
  add constraint videos_kind_check check (kind in ('lesson', 'interview'));

create index if not exists videos_kind_status_idx on public.videos (kind, status, created_at desc);
