begin;
set local plpgsql.check_asserts=on;
insert into public."AdminUser"(id,email,name,"passwordHash","createdAt","updatedAt")
values ('tester','test@example.invalid','Prueba','unused',now(),now());
set local role service_role;
do $$
declare
  admin_id text := 'tester';
  model jsonb := '{"sku":"TMPVC30","name":"AirPods 3","storage":"Lightning","color":"Blanco",
    "referenceVariantId":"airpods-3/lightning","price":1200,"condition":"nuevo","warrantyDays":30,
    "battery":"N/D","physicalCondition":"Nuevo","screenCondition":"No aplica","cameraStatus":"Correcto",
    "biometric":"NO_APLICA","unlockStatus":"Liberado","repairHistory":"Ninguna","accessories":"",
    "observations":"","description":"Test","verifiedNotRefurbished":true,"verifiedNoReplacedParts":true,
    "techInfoVerified":true,"isPublished":true}';
  reserve jsonb := '{"productId":"TMPVC30-001","expectedStatus":"Disponible","customerName":"Test",
    "customerPhone":"5555555555","deliveryMode":"local"}';
  sale jsonb := '{"productId":"TMPVC30-001","finalPrice":1200,"paymentMethod":"Efectivo"}';
  result jsonb;
  note text;
begin
  perform public.vc_save_product(model || '{"sku":"VC-ABCDEF01"}',null,'original',admin_id);
  perform public.vc_manage_airpods_batch('{"sku":"VC-ABCDEF01","operation":"restock","quantity":2,
    "expectedPrice":1200,"available":["VC-ABCDEF01"]}',admin_id);
  assert (select count(*) from public."Product" where sku in ('VC-ABCDEF01','VC-ABCDEF01-001','VC-ABCDEF01-002'))=3;
  result:=public.vc_manage_airpods_batch('{"sku":"VC-ABCDEF01-001","operation":"pricing","expectedPrice":1200,
    "price":1500,"salePrice":900,"available":["VC-ABCDEF01","VC-ABCDEF01-001","VC-ABCDEF01-002"]}',admin_id);
  assert result->>'changed'='3';
  perform public.vc_create_airpods_batch(model,'original',admin_id,30);
  perform public.vc_store_call('admin.reserve',reserve || jsonb_build_object('requestKey',gen_random_uuid()),admin_id);
  perform public.vc_finance('create',sale || '{"productId":"TMPVC30-002"}',admin_id);
  model := jsonb_build_object('sku','TMPVC30-003','operation','pricing','expectedPrice',1200,
    'price',1500,'salePrice',1100,'available',(select jsonb_agg(sku) from public."Product" where sku like 'TMPVC30-%' and status='Disponible'));
  result := public.vc_manage_airpods_batch(model,admin_id);
  assert result->>'changed'='28';
  assert (select count(*) from public."Product" where sku like 'TMPVC30-%' and price=1200 and status<>'Disponible')=2;
  model := model || '{"operation":"restock","quantity":3,"expectedPrice":1500,"expectedSalePrice":1100}';
  result := public.vc_manage_airpods_batch(model,admin_id);
  assert result->>'changed'='3';
  assert (select count(*) from public."Product" where sku like 'TMPVC30-%' and price=1500 and "salePrice"=1100 and status='Disponible')=31;
  begin
    perform public.vc_manage_airpods_batch(model,admin_id);
    raise exception 'stale retry accepted' using errcode='XX000';
  exception when sqlstate 'P0001' then
    get stacked diagnostics note = pg_exception_detail;
    assert note='409';
  end;
  model := model || jsonb_build_object('operation','pricing','salePrice',null,'available',
    (select jsonb_agg(sku) from public."Product" where sku like 'TMPVC30-%' and status='Disponible'));
  perform public.vc_manage_airpods_batch(model,admin_id);
  assert not exists(select from public."Product" where sku like 'TMPVC30-%' and "salePrice" is not null);
end $$;
rollback;
