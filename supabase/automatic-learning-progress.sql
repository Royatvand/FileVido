-- Automatic playback progress for both supported providers.
-- Existing user_video_progress rows and manual completion fields are preserved.

alter table public.user_video_progress
  add column if not exists last_position_seconds numeric(10,2) not null default 0,
  add column if not exists duration_seconds numeric(10,2) not null default 0,
  add column if not exists watched_seconds numeric(10,2) not null default 0;

alter table public.user_video_progress
  drop constraint if exists user_video_progress_playback_values_check;

alter table public.user_video_progress
  add constraint user_video_progress_playback_values_check
  check (
    last_position_seconds >= 0
    and duration_seconds >= 0
    and watched_seconds >= 0
  );

create or replace function public.record_video_watch_progress(
  p_video_id uuid,
  p_current_time numeric,
  p_duration_seconds numeric,
  p_watched_delta numeric
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_current_time numeric(10,2);
  v_duration numeric(10,2);
  v_watched_delta numeric(10,2);
  v_max_duration numeric(10,2);
  v_row public.user_video_progress%rowtype;
begin
  if v_user_id is null then
    raise exception 'برای ذخیره پیشرفت باید وارد حساب کاربری شوی.' using errcode = '42501';
  end if;

  if p_video_id is null then
    raise exception 'شناسه ویدیو معتبر نیست.' using errcode = '22023';
  end if;

  if p_current_time is null or p_current_time < 0 or p_current_time > 86400 then
    raise exception 'موقعیت پخش معتبر نیست.' using errcode = '22023';
  end if;

  if p_duration_seconds is not null and (p_duration_seconds < 0 or p_duration_seconds > 86400) then
    raise exception 'مدت ویدیو معتبر نیست.' using errcode = '22023';
  end if;

  v_duration := greatest(0, coalesce(p_duration_seconds, 0))::numeric(10,2);
  v_current_time := least(
    greatest(0, p_current_time),
    case when v_duration > 0 then v_duration else 86400 end
  )::numeric(10,2);
  -- Checkpoints are sent roughly every 10-15 seconds. Cap each request so a
  -- malformed client payload cannot add an arbitrarily large amount at once.
  v_watched_delta := least(greatest(0, coalesce(p_watched_delta, 0)), 30)::numeric(10,2);

  insert into public.user_video_progress (
    user_id,
    video_id,
    last_watched_at,
    last_position_seconds,
    duration_seconds,
    watched_seconds,
    updated_at
  )
  values (
    v_user_id,
    p_video_id,
    now(),
    v_current_time,
    v_duration,
    v_watched_delta,
    now()
  )
  on conflict (user_id, video_id) do update
  set
    last_watched_at = now(),
    last_position_seconds = excluded.last_position_seconds,
    duration_seconds = greatest(
      public.user_video_progress.duration_seconds,
      excluded.duration_seconds
    ),
    watched_seconds = case
      when greatest(public.user_video_progress.duration_seconds, excluded.duration_seconds) > 0
        then least(
          public.user_video_progress.watched_seconds + excluded.watched_seconds,
          greatest(public.user_video_progress.duration_seconds, excluded.duration_seconds)
        )
      else public.user_video_progress.watched_seconds + excluded.watched_seconds
    end,
    is_completed = public.user_video_progress.is_completed
      or (
        greatest(public.user_video_progress.duration_seconds, excluded.duration_seconds) > 0
        and least(
          public.user_video_progress.watched_seconds + excluded.watched_seconds,
          greatest(public.user_video_progress.duration_seconds, excluded.duration_seconds)
        ) >= greatest(public.user_video_progress.duration_seconds, excluded.duration_seconds) * 0.9
      ),
    completed_at = case
      when public.user_video_progress.is_completed then public.user_video_progress.completed_at
      when greatest(public.user_video_progress.duration_seconds, excluded.duration_seconds) > 0
        and least(
          public.user_video_progress.watched_seconds + excluded.watched_seconds,
          greatest(public.user_video_progress.duration_seconds, excluded.duration_seconds)
        ) >= greatest(public.user_video_progress.duration_seconds, excluded.duration_seconds) * 0.9
        then now()
      else public.user_video_progress.completed_at
    end,
    updated_at = now()
  returning * into v_row;

  return to_jsonb(v_row);
end;
$function$;

revoke all on function public.record_video_watch_progress(uuid, numeric, numeric, numeric) from public, anon;
grant execute on function public.record_video_watch_progress(uuid, numeric, numeric, numeric) to authenticated;
