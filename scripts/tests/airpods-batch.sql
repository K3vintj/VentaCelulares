-- Fixture for the empty disposable database in airpods-db.sh.
begin;
insert into public."AdminUser"(id,email,name,"passwordHash","createdAt","updatedAt")
 values ('tester','test@example.invalid','Prueba','unused',now(),now());
set local role service_role;
do $$
declare
  model jsonb := '{"sku":"LOT","name":"AirPods 3","storage":"Lightning","color":"Blanco",
    "referenceVariantId":"airpods-3/lightning","price":1200,"condition":"nuevo","warrantyDays":30,
    "battery":"N/D","physicalCondition":"Nuevo","screenCondition":"No aplica","cameraStatus":"Correcto",
    "biometric":"NO_APLICA","unlockStatus":"Liberado","repairHistory":"Ninguna","accessories":"",
    "observations":"","description":"Test","verifiedNotRefurbished":true,"verifiedNoReplacedParts":true,
    "techInfoVerified":true,"isPublished":true}';
  reserve jsonb := '{"productId":"LOT-001","expectedStatus":"Disponible","customerName":"Test",
    "customerPhone":"5555555555","deliveryMode":"local"}';
  sale jsonb := '{"productId":"LOT-001","finalPrice":1200,"paymentMethod":"Efectivo"}';
  result jsonb;
  note text;
begin
  begin
    perform public.vc_create_airpods_batch(model || '{"name":"iPhone 15"}', 'original','tester',30);
    raise exception 'iPhone accepted' using errcode='XX000';
  exception when sqlstate 'P0001' then
    get stacked diagnostics note = pg_exception_detail;
    assert note = '400';
  end;
  result := public.vc_create_airpods_batch(model,'original','tester',30);
  assert jsonb_array_length(result->'codes') = 30;
  assert (select count(*) from public."Product" where status='Disponible') = 30;
  -- A collision on the second unit must roll back the first as well.
  perform public.vc_save_product(model || '{"sku":"DUP-002"}',null,'original','tester');
  begin
    perform public.vc_create_airpods_batch(model || '{"sku":"DUP"}','original','tester',3);
    raise exception 'Duplicate accepted' using errcode='XX000';
  exception when sqlstate 'P0001' then
    get stacked diagnostics note = pg_exception_detail;
    assert note = '409';
  end;
  assert not exists(select 1 from public."Product" where sku='DUP-001');
  result := public.vc_store_call('admin.reserve',reserve || jsonb_build_object('requestKey',gen_random_uuid()),'tester');
  assert (select count(*) from public."Product" where sku like 'LOT-%' and status='Disponible') = 29;
  perform public.vc_store_call('admin.order.status',jsonb_build_object('id',result#>>'{order,id}','status','cancelada'),'tester');
  assert (select count(*) from public."Product" where sku like 'LOT-%' and status='Disponible') = 30;
  result := public.vc_store_call('admin.reserve',reserve || jsonb_build_object('requestKey',gen_random_uuid()),'tester');
  perform public.vc_finance('create',sale || jsonb_build_object('orderId',result#>>'{order,id}'),'tester');
  assert (select count(*) from public."Product" where sku like 'LOT-%' and status='Disponible') = 29;
  for i in 2..30 loop
    perform public.vc_finance('create',sale || jsonb_build_object('productId','LOT-'||lpad(i::text,3,'0')),'tester');
  end loop;
  begin
    perform public.vc_finance('create',sale,'tester');
    raise exception 'Duplicate sale accepted' using errcode='XX000';
  exception when sqlstate 'P0001' then
    get stacked diagnostics note = pg_exception_detail;
    assert note = '409';
  end;
  assert (select count(*) from public."Sale") = 30;
  assert (select count(*) from public."Product" where sku like 'LOT-%' and status='Vendido') = 30;
end $$;
rollback;
