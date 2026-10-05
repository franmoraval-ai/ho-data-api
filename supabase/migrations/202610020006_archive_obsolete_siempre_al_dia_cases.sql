update public.conversations as conversation
set status = 'closed',
    is_active = false,
    closed_at = coalesce(closed_at, now()),
    updated_at = now()
where conversation.company_id = 'c4028a87-23ba-444e-8501-98e6d086bf65'::uuid
  and conversation.id in (
    select case_file.conversation_id
    from public.case_files as case_file
    where case_file.company_id = conversation.company_id
      and case_file.process_type in (
        'portacion_persona_fisica',
        'inscripcion_arma_persona_fisica',
        'renovacion_portacion'
      )
      and case_file.status not in ('completed', 'cancelled')
      and case_file.conversation_id is not null
  );

update public.case_files
set status = 'cancelled',
    notes = concat_ws(E'\n', nullif(notes, ''), 'Flujo archivado por corrección a expedientes de agentes de seguridad.'),
    updated_at = now()
where company_id = 'c4028a87-23ba-444e-8501-98e6d086bf65'::uuid
  and process_type in (
    'portacion_persona_fisica',
    'inscripcion_arma_persona_fisica',
    'renovacion_portacion'
  )
  and status not in ('completed', 'cancelled');