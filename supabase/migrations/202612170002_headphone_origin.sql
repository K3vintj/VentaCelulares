alter table public."Product" add column if not exists "headphoneOrigin" text
  check ("headphoneOrigin" in ('original','replica'));

-- Keep model names unchanged so that photo and case lookups still work.
create or replace function public.vc_save_product(payload jsonb, target_id text, origin_kind text, actor text)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  result jsonb; unit_id text; previous text; p public."Product";
begin
  if lower(trim(payload->>'name')) in ('airpods 3','airpods pro 2') then
    perform public.vc_store_assert(origin_kind in ('original','replica'),400,'Selecciona Original Apple o Réplica 1:1');
  else
    perform public.vc_store_assert(origin_kind is null,400,'El tipo de audífono no aplica a este producto');
  end if;
  result:=public.vc_store_call(case when target_id is null then 'admin.product.create' else 'admin.product.update' end,
    jsonb_build_object('id',target_id,'product',payload),actor);
  unit_id:=result#>>'{product,id}';
  select "headphoneOrigin" into strict previous from public."Product" where id=unit_id;
  if previous is distinct from origin_kind then
    update public."Product" set "headphoneOrigin"=origin_kind where id=unit_id returning * into p;
    perform public.vc_store_audit(actor,'headphone_origin','Product',unit_id,jsonb_build_object('from',previous,'to',origin_kind,'sku',p.sku));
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
      when 'replica' then 'Audífonos tipo '||p.name||' · Réplica 1:1 (no original de Apple)'
      else 'Audífonos tipo '||p.name||' · Origen por confirmar' end ||' · '||p.storage;
  end if;
  return new;
end $$;
revoke all on function public.vc_order_headphones() from public,anon,authenticated;
drop trigger if exists vc_order_headphones on public."Order";
create trigger vc_order_headphones before insert on public."Order"
for each row execute function public.vc_order_headphones();
