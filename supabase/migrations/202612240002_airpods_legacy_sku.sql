-- Existing VC identifiers are never rewritten, including those referenced by orders and sales.
-- Optimistic stock check and one transaction per batch action.
create or replace function public.vc_manage_airpods_batch(a jsonb, actor text)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  source public."Product";
  unit public."Product";
  prefix text := regexp_replace(a->>'sku', '-[0-9]{3}$', '');
  op text := a->>'operation';
  regular integer := (a->>'price')::integer;
  offer integer := (a->>'salePrice')::integer;
  qty integer := (a->>'quantity')::integer;
  last_number integer;
  available text[];
  expected text[];
  changed integer := 0;
  stale constant text := 'El lote cambió. Actualiza la lista y vuelve a intentarlo.';
begin
  perform public.vc_store_assert(exists(select from public."AdminUser" where id=actor),401,'Sesión inválida');
  perform public.vc_store_assert(coalesce((a->>'sku') ~ '^([A-Z0-9-]{3,36}-[0-9]{3}|VC-[A-F0-9]{8})$',false),400,'Lote inválido');
  perform pg_advisory_xact_lock(hashtext('airpods:'||prefix));
  perform 1 from public."Product" where (sku=prefix and prefix ~ '^VC-[A-F0-9]{8}$') or (left(sku,-4)=prefix and right(sku,4) ~ '^-[0-9]{3}$') order by sku for update;
  select * into source from public."Product" where sku=a->>'sku' and not "isArchived";
  perform public.vc_store_assert(found and lower(source.name) in ('airpods 3','airpods pro 2','airpods pro 3')
    and source."headphoneOrigin" is not null,400,'Se requiere un lote de AirPods con origen definido');
  perform public.vc_store_assert(source.price is not distinct from (a->>'expectedPrice')::integer
    and source."salePrice" is not distinct from (a->>'expectedSalePrice')::integer,409,stale);
  select array_agg(p.sku order by p.sku) into available from public."Product" p
    where ((p.sku=prefix and prefix ~ '^VC-[A-F0-9]{8}$') or (left(p.sku,-4)=prefix and right(p.sku,4) ~ '^-[0-9]{3}$'))
    and not p."isArchived" and p.status='Disponible'
    and (p.name,p.storage,p.color,p."headphoneOrigin",p.condition,p."conditionNote",p."warrantyDays",p.price,p."salePrice")
    is not distinct from (source.name,source.storage,source.color,source."headphoneOrigin",source.condition,source."conditionNote",source."warrantyDays",source.price,source."salePrice");
  select array_agg(value order by value) into expected from jsonb_array_elements_text(a->'available');
  perform public.vc_store_assert(available is not distinct from expected,409,stale);
  if op='restock' then
    perform public.vc_store_assert(coalesce(qty between 1 and 100,false),400,'Agrega de 1 a 100 unidades');
    select coalesce(max(right(sku,3)::integer),0) into last_number from public."Product"
      where left(sku,-4)=prefix and right(sku,4) ~ '^-[0-9]{3}$';
    perform public.vc_store_assert(last_number+qty<=999,400,'El lote admite hasta 999 códigos. Crea otro lote.');
    for i in 1..qty loop
      perform public.vc_save_product((to_jsonb(source)-'id') || jsonb_build_object(
        'sku',prefix||'-'||lpad((last_number+i)::text,3,'0')),null,source."headphoneOrigin",actor);
    end loop;
    changed:=qty;
  elsif op='pricing' then
    perform public.vc_store_assert(available is not null,409,'No quedan unidades disponibles');
    perform public.vc_store_assert(coalesce(regular between 1 and 10000000 and (offer is null or offer between 1 and regular-1),false),400,'Precio inválido');
    for unit in update public."Product" set price=regular,"salePrice"=offer,"updatedAt"=now()
      where sku=any(available) and status='Disponible' returning * loop
      perform public.vc_store_audit(actor,'batch_price','Product',unit.id,jsonb_build_object(
        'from',source.price,'to',regular,'previousSalePrice',source."salePrice",'salePrice',offer,'sku',unit.sku));
      changed:=changed+1;
    end loop;
  else
    perform public.vc_store_assert(false,400,'Acción inválida');
  end if;
  return jsonb_build_object('changed',changed);
end $$;
revoke all on function public.vc_manage_airpods_batch(jsonb,text) from public, anon, authenticated;
grant execute on function public.vc_manage_airpods_batch(jsonb,text) to service_role;
