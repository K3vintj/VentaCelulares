alter table public."Product" add column if not exists "sameFunctionsVerified" boolean not null default false;

create or replace function public.vc_save_product(payload jsonb, target_id text, origin_kind text, actor text)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  checked boolean := coalesce((payload->>'sameFunctionsVerified')::boolean,false);
  old_checked boolean;
  result jsonb; unit_id text; previous text; p public."Product";
begin
  if lower(trim(payload->>'name')) in ('airpods 3','airpods pro 2') then
    perform public.vc_store_assert(origin_kind in ('original','replica'),400,'Selecciona Original Apple o Réplica 1:1');
  else
    perform public.vc_store_assert(origin_kind is null,400,'El tipo de audífono no aplica a este producto');
  end if;
  perform public.vc_store_assert(not checked or (origin_kind='replica' and payload->>'techInfoVerified'='true'),400,'Verifica las funciones de la réplica');
  result:=public.vc_store_call(case when target_id is null then 'admin.product.create' else 'admin.product.update' end,
    jsonb_build_object('id',target_id,'product',payload),actor);
  unit_id:=result#>>'{product,id}';
  select "headphoneOrigin","sameFunctionsVerified" into strict previous,old_checked from public."Product" where id=unit_id;
  if previous is distinct from origin_kind or old_checked is distinct from checked then
    update public."Product" set "headphoneOrigin"=origin_kind,"sameFunctionsVerified"=checked where id=unit_id returning * into p;
    perform public.vc_store_audit(actor,'headphone_origin','Product',unit_id,jsonb_build_object('from',previous,'to',origin_kind,'sameFunctionsVerified',checked,'previousVerification',old_checked,'sku',p.sku));
    result:=jsonb_build_object('product',public.vc_store_product(p,true));
  end if;
  return result;
end $$;
revoke all on function public.vc_save_product(jsonb,text,text,text) from public,anon,authenticated;
grant execute on function public.vc_save_product(jsonb,text,text,text) to service_role;

create or replace function public.vc_order_headphones()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public as $$
declare p public."Product";
begin
  select * into p from public."Product" where id=new."productId";
  if lower(p.name) in ('airpods 3','airpods pro 2') then
    new."productNameSnapshot":=case p."headphoneOrigin"
      when 'original' then p.name||' · Original Apple'
      when 'replica' then 'Audífonos tipo '||p.name||' · Réplica 1:1'
      else 'Audífonos tipo '||p.name||' · Origen por confirmar' end ||' · '||p.storage;
  end if;
  return new;
end $$;
revoke all on function public.vc_order_headphones() from public,anon,authenticated;
