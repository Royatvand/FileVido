-- مدیریت ادمین‌ها از داخل پنل
-- نقش ادمین فقط در app_metadata.role = 'admin' ذخیره می‌شود (کاربر نمی‌تواند آن را تغییر دهد).
-- این توابع فقط برای ادمین‌های فعلی قابل اجرا هستند. امن برای اجرای چندباره.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.require_admin()
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce((select auth.jwt() -> 'app_metadata' ->> 'role'), '') <> 'admin' then
    raise exception 'فقط ادمین اجازه این کار را دارد.' using errcode = '42501';
  end if;
end;
$function$;

create or replace function private.list_admins()
returns table (id uuid, email text, created_at timestamptz, last_sign_in_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform private.require_admin();
  return query
    select u.id, u.email::text, u.created_at, u.last_sign_in_at
    from auth.users u
    where u.raw_app_meta_data ->> 'role' = 'admin'
    order by u.created_at;
end;
$function$;

create or replace function private.set_admin_by_email(p_email text, p_make_admin boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_user auth.users%rowtype;
  v_admin_count integer;
begin
  perform private.require_admin();

  if p_make_admin is null then
    raise exception 'عملیات مدیریت دسترسی معتبر نیست.' using errcode = '22023';
  end if;

  if v_email = '' or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'ایمیل معتبر نیست.' using errcode = '22023';
  end if;

  select * into v_user from auth.users where lower(email) = v_email limit 1;
  if not found then
    raise exception 'کاربری با این ایمیل پیدا نشد. اول باید با همین ایمیل در سایت ثبت‌نام یا وارد شده باشد.' using errcode = 'P0002';
  end if;

  if p_make_admin then
    update auth.users
      set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', 'admin')
      where id = v_user.id;
  else
    -- Serialize concurrent removals so two admins cannot remove each other
    -- after both observe the same pre-update admin count.
    perform pg_catalog.pg_advisory_xact_lock(190734863, 107);

    if v_user.id = (select auth.uid()) then
      raise exception 'نمی‌توانی دسترسی خودت را حذف کنی.' using errcode = '42501';
    end if;
    select count(*) into v_admin_count from auth.users where raw_app_meta_data ->> 'role' = 'admin';
    if v_admin_count <= 1 then
      raise exception 'آخرین ادمین را نمی‌شود حذف کرد.' using errcode = '42501';
    end if;
    update auth.users
      set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) - 'role'
      where id = v_user.id;
  end if;

  return jsonb_build_object('id', v_user.id, 'email', v_user.email, 'is_admin', p_make_admin);
end;
$function$;

create or replace function public.admin_list_admins()
returns table (id uuid, email text, created_at timestamptz, last_sign_in_at timestamptz)
language sql
security invoker
set search_path = ''
as $$ select * from private.list_admins(); $$;

create or replace function public.admin_set_admin(p_email text, p_make_admin boolean)
returns jsonb
language sql
security invoker
set search_path = ''
as $$ select private.set_admin_by_email(p_email, p_make_admin); $$;

revoke all on function private.require_admin() from public, anon, authenticated;
revoke all on function private.list_admins() from public, anon;
revoke all on function private.set_admin_by_email(text, boolean) from public, anon;
grant execute on function private.list_admins() to authenticated;
grant execute on function private.set_admin_by_email(text, boolean) to authenticated;
-- require_admin فقط از داخل توابع security definer (با مالک postgres) صدا زده می‌شود.

revoke all on function public.admin_list_admins() from public, anon;
revoke all on function public.admin_set_admin(text, boolean) from public, anon;
grant execute on function public.admin_list_admins() to authenticated;
grant execute on function public.admin_set_admin(text, boolean) to authenticated;
