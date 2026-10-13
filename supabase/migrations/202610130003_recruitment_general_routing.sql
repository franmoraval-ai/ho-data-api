alter table public.recruitment_whatsapp_sessions
drop constraint if exists recruitment_whatsapp_session_step_check;

alter table public.recruitment_whatsapp_sessions
add constraint recruitment_whatsapp_session_step_check check (step in (
  'menu', 'general', 'job_selection', 'first_name', 'last_name', 'identification',
  'email', 'province', 'canton', 'district', 'preferred_schedule',
  'transportation', 'driver_license', 'weekend_availability',
  'experience_summary', 'availability', 'complete'
));
