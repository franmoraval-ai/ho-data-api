create table if not exists public.safety_point_comments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  point_id uuid not null references public.safety_points(id) on delete cascade,
  reviewer_name text not null,
  reviewer_contact text,
  comment text not null,
  source text not null default 'nfc-public',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint safety_point_comments_reviewer_name_check check (char_length(trim(reviewer_name)) between 2 and 120),
  constraint safety_point_comments_reviewer_contact_check check (reviewer_contact is null or char_length(trim(reviewer_contact)) between 4 and 120),
  constraint safety_point_comments_comment_check check (char_length(trim(comment)) between 3 and 1500),
  constraint safety_point_comments_source_check check (char_length(trim(source)) between 2 and 40),
  constraint safety_point_comments_metadata_check check (jsonb_typeof(metadata) = 'object')
);

create index if not exists safety_point_comments_point_created_idx
  on public.safety_point_comments (point_id, created_at desc);

create index if not exists safety_point_comments_company_created_idx
  on public.safety_point_comments (company_id, created_at desc);

alter table public.safety_point_comments enable row level security;

grant select on public.safety_point_comments to authenticated;

drop policy if exists "members read company safety point comments" on public.safety_point_comments;
create policy "members read company safety point comments" on public.safety_point_comments
for select to authenticated
using (public.is_active_company_member(company_id) or public.is_internal_operator());
