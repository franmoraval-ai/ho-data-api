update public.companies
set
  is_internal = false,
  lifecycle = 'customer',
  status = 'active',
  service_status = 'active',
  commercial_status = 'active'
where slug = 'ho-seguridad';