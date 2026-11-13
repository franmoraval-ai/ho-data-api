update public.industry_templates
set
  name = 'Seguridad ocupacional',
  updated_at = now()
where slug = 'safety-lite';

update public.products
set
  name = 'Seguridad ocupacional'
where slug = 'safety-lite';
