-- Comprobaciones de las reglas de public.complaints. Las corre scripts/test-complaints-rls.sh
-- después de aplicar las migraciones dos veces. Todos los datos son inventados.

create or replace function public.test_act_as(p_role text, p_email text)
returns void
language plpgsql
as $$
begin
  perform set_config(
    'request.jwt.claims',
    case when p_email is null then '' else json_build_object('sub', gen_random_uuid(), 'email', p_email, 'role', p_role)::text end,
    true
  );
  perform set_config('role', p_role, true);
end;
$$;
grant execute on function public.test_act_as(text, text) to anon, authenticated, service_role;

insert into public.complaints (
  complaint_code, record_type, consumer_name, document_number, address, phone, email,
  detail, consumer_request, privacy_policy_accepted, created_at
) values (
  'LR-PRUEBA-0001', 'Reclamo', 'Cliente Inventado', '00000000', 'Calle Inventada 123', '900000000',
  'cliente@ejemplo.test', 'Detalle inventado', 'Pedido inventado', true, now() - interval '3 days'
);

-- Visitante sin sesión ------------------------------------------------------------
begin;
select public.test_act_as('anon', null);
do $$
declare n int;
begin
  select count(*) into n from public.complaints;
  assert n = 0, 'un visitante lee hojas';
  begin
    update public.complaints set status = 'en_revision';
    raise exception 'un visitante pudo editar';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.complaints;
    raise exception 'un visitante pudo borrar';
  exception when insufficient_privilege then null;
  end;
  begin
    truncate public.complaints;
    raise exception 'un visitante pudo vaciar la tabla';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.complaints (complaint_code, record_type, consumer_name, document_number, email, detail, consumer_request, privacy_policy_accepted, status)
    values ('LR-PRUEBA-0002', 'Queja', 'Otro Inventado', '11111111', 'otro@ejemplo.test', 'x', 'y', true, 'respondido');
    raise exception 'el formulario público pudo crear una hoja ya respondida';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.complaints (complaint_code, record_type, consumer_name, document_number, email, detail, consumer_request, privacy_policy_accepted, response_text)
    values ('LR-PRUEBA-0003', 'Queja', 'Otro Inventado', '11111111', 'otro@ejemplo.test', 'x', 'y', true, 'respuesta falsa');
    raise exception 'el formulario público pudo crear una hoja con respuesta';
  exception when insufficient_privilege then null;
  end;
  insert into public.complaints (complaint_code, record_type, consumer_name, document_number, email, detail, consumer_request, privacy_policy_accepted)
  values ('LR-PRUEBA-0004', 'Queja', 'Otro Inventado', '11111111', 'otro@ejemplo.test', 'x', 'y', true);
end $$;
rollback;

-- Usuario registrado y colaborador -----------------------------------------------
do $$
declare
  v_email text;
  n int;
begin
  foreach v_email in array array['usuario@ejemplo.test', 'colaborador@ejemplo.test'] loop
    perform public.test_act_as('authenticated', v_email);
    select count(*) into n from public.complaints;
    assert n = 0, format('%s lee hojas', v_email);
    update public.complaints set status = 'en_revision', response_text = 'intento';
    get diagnostics n = row_count;
    assert n = 0, format('%s pudo editar', v_email);
    begin
      delete from public.complaints;
      raise exception '% pudo borrar', v_email;
    exception when insufficient_privilege then null;
    end;
    begin
      truncate public.complaints;
      raise exception '% pudo vaciar la tabla', v_email;
    exception when insufficient_privilege then null;
    end;
    perform set_config('role', 'postgres', true);
  end loop;
end $$;
do $$
begin
  assert (select status from public.complaints where complaint_code = 'LR-PRUEBA-0001') = 'registrado',
    'la hoja cambió por un usuario sin permiso';
end $$;

-- Administrador ------------------------------------------------------------------
begin;
select public.test_act_as('authenticated', 'admin@ejemplo.test');
do $$
declare n int;
begin
  select count(*) into n from public.complaints;
  assert n = 1, 'el administrador no ve la hoja';

  update public.complaints set status = 'en_revision' where complaint_code = 'LR-PRUEBA-0001';
  get diagnostics n = row_count;
  assert n = 1, 'el administrador no pudo pasar la hoja a revisión';

  begin
    update public.complaints set status = 'respondido' where complaint_code = 'LR-PRUEBA-0001';
    raise exception 'se marcó respondida sin texto de respuesta';
  exception when check_violation then null;
  end;

  begin
    update public.complaints set status = 'cerrado' where complaint_code = 'LR-PRUEBA-0001';
    raise exception 'se aceptó un estado desconocido';
  exception when check_violation then null;
  end;

  begin
    update public.complaints
       set status = 'respondido', response_text = 'Respuesta inventada', responded_at = now() + interval '2 days'
     where complaint_code = 'LR-PRUEBA-0001';
    raise exception 'se aceptó una fecha de respuesta futura';
  exception when invalid_datetime_format then null;
  end;

  begin
    update public.complaints
       set status = 'respondido', response_text = 'Respuesta inventada', responded_at = now() - interval '30 days'
     where complaint_code = 'LR-PRUEBA-0001';
    raise exception 'se aceptó una respuesta anterior a la hoja';
  exception when invalid_datetime_format then null;
  end;

  update public.complaints
     set status = 'respondido', response_text = 'Respuesta inventada enviada por correo.'
   where complaint_code = 'LR-PRUEBA-0001';
  get diagnostics n = row_count;
  assert n = 1, 'el administrador no pudo registrar la respuesta';


  begin
    update public.complaints set detail = 'Detalle cambiado' where complaint_code = 'LR-PRUEBA-0001';
    raise exception 'el administrador cambió el detalle del consumidor';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.complaints set document_number = '22222222' where complaint_code = 'LR-PRUEBA-0001';
    raise exception 'el administrador cambió el documento del consumidor';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.complaints set responded_by_email = 'otra@ejemplo.test' where complaint_code = 'LR-PRUEBA-0001';
    raise exception 'el administrador eligió quién respondió';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.complaints where complaint_code = 'LR-PRUEBA-0001';
    raise exception 'el administrador pudo borrar la hoja';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('role', 'postgres', true);
do $$
declare r public.complaints;
begin
  select * into r from public.complaints where complaint_code = 'LR-PRUEBA-0001';
  assert r.status = 'respondido', 'la hoja no quedó respondida';
  assert r.responded_by_email = 'admin@ejemplo.test', 'no se guardó quién respondió';
  assert r.responded_at is not null, 'no se guardó la fecha de respuesta';
  assert r.detail = 'Detalle inventado' and r.document_number = '00000000', 'cambió el contenido del consumidor';
end $$;
commit;

-- Ni la llave de servicio puede cambiar lo que escribió el consumidor --------------
begin;
select public.test_act_as('service_role', null);
do $$
begin
  begin
    update public.complaints set consumer_request = 'Pedido cambiado' where complaint_code = 'LR-PRUEBA-0001';
    raise exception 'la llave de servicio cambió el pedido del consumidor';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;

drop function public.test_act_as(text, text);
