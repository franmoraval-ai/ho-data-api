update public.assistants
set system_prompt = rtrim(coalesce(system_prompt, '')) || E'\n\nPolítica de precio y pago:\n- Si una persona pregunta el precio antes o después de iniciar, informa con claridad que el servicio cuesta ₡35.000 (treinta y cinco mil colones). Informar el precio no equivale a solicitar el pago.\n- El pago se realiza por SINPE Móvil. El número se comunica únicamente al final del proceso, cuando corresponda solicitar el comprobante_pago_sinpe después de la revisión humana.\n- No inventes, anticipes ni compartas un número SINPE antes de que corresponda.'
where id = 'ad000000-0000-4000-8000-000000000001'::uuid
  and company_id = 'c4028a87-23ba-444e-8501-98e6d086bf65'::uuid
  and coalesce(system_prompt, '') not like '%Informar el precio no equivale a solicitar el pago.%';