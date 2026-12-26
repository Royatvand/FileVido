-- ChartMasters Magazine. Run in Supabase SQL Editor before using the magazine.
create table if not exists public.articles (
 id uuid primary key default gen_random_uuid(), title text not null, slug text not null unique,
 excerpt text not null default '', content text not null default '', cover_url text, illustration_url text,
 category text not null default 'ICT', tags text[] not null default '{}',
 author text not null default 'تحریریه چارت مسترز',
 status text not null default 'draft' check (status in ('draft','published')),
 is_featured boolean not null default false, seo_title text, seo_description text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), published_at timestamptz
);
alter table public.articles add column if not exists illustration_url text;
create index if not exists articles_status_published_at_idx on public.articles(status,published_at desc nulls last);
create index if not exists articles_category_idx on public.articles(category);
create index if not exists articles_tags_idx on public.articles using gin(tags);
alter table public.articles enable row level security;
revoke all on table public.articles from anon, authenticated;
drop policy if exists "Public can read published articles" on public.articles;
create policy "Public can read published articles" on public.articles for select to anon,authenticated using(status='published' or (auth.jwt()->'app_metadata'->>'role')='admin');
drop policy if exists "Admins can insert articles" on public.articles;
create policy "Admins can insert articles" on public.articles for insert to authenticated with check((auth.jwt()->'app_metadata'->>'role')='admin');
drop policy if exists "Admins can update articles" on public.articles;
create policy "Admins can update articles" on public.articles for update to authenticated using((auth.jwt()->'app_metadata'->>'role')='admin') with check((auth.jwt()->'app_metadata'->>'role')='admin');
drop policy if exists "Admins can delete articles" on public.articles;
create policy "Admins can delete articles" on public.articles for delete to authenticated using((auth.jwt()->'app_metadata'->>'role')='admin');
grant select on public.articles to anon,authenticated;
grant insert,update,delete on public.articles to authenticated;
