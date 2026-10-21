-- Assistant assignments are explicitly managed per WhatsApp number.
-- Keep the convenience default only when a new number is first registered;
-- never override an intentional update or deactivation.
drop trigger if exists whatsapp_numbers_assign_default_assistant on public.whatsapp_numbers;

create trigger whatsapp_numbers_assign_default_assistant
before insert on public.whatsapp_numbers
for each row execute function public.assign_company_default_assistant();
