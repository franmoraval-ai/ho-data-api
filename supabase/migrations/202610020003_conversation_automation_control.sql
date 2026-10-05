alter table public.conversations
add column if not exists automation_paused boolean not null default false,
add column if not exists automation_paused_at timestamptz,
add column if not exists automation_paused_by uuid references auth.users(id) on delete set null;

create index if not exists conversations_company_automation_idx
on public.conversations (company_id, automation_paused, is_active);

create index if not exists case_files_conversation_status_idx
on public.case_files (company_id, conversation_id, status)
where conversation_id is not null;