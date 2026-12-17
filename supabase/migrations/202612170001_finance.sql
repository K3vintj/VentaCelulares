-- Active sales retain the existing one-sale-per-unit constraints.
alter table public."Sale" add column if not exists "unitCost" integer check ("unitCost" between 0 and 10000000),
  add column if not exists revision integer not null default 0;

create table if not exists public."VoidedSale" (
  id text primary key, snapshot jsonb not null, reason text not null,
  "voidedAt" timestamptz not null default now(), "adminId" text not null
);
alter table public."VoidedSale" enable row level security;
revoke all on public."VoidedSale" from public, anon, authenticated, service_role;
grant select, insert on public."VoidedSale" to service_role;

create or replace function public.vc_finance(op text, a jsonb, actor text)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  s public."Sale"; p public."Product"; o public."Order"; d public."Delivery";
  prior jsonb; result jsonb; reason text:=btrim(a->>'reason');
  cost integer:=(a->>'unitCost')::integer;
begin
  perform public.vc_store_assert(exists(select 1 from public."AdminUser" where id=actor),401,'Inicia sesión');
  if op='list' then
    select jsonb_build_object('sales',coalesce(jsonb_agg(item order by (item->>'soldAt')::timestamptz desc,item->>'id'),'[]')) into result
    from (
      select to_jsonb(t)||jsonb_build_object('product',jsonb_build_object('sku',q.sku,'name',q.name),
        'order',jsonb_build_object('folio',r.folio)) as item
      from public."Sale" t join public."Product" q on q.id=t."productId" left join public."Order" r on r.id=t."orderId"
      union all
      select v.snapshot||jsonb_build_object('voidedAt',v."voidedAt",'reason',v.reason) from public."VoidedSale" v
    ) history;
    return result;
  end if;
  perform public.vc_store_assert(cost is null or cost between 0 and 10000000,400,'Costo inválido');
  if op='create' then
    result:=public.vc_store_call('admin.sale.create',a,actor);
    update public."Sale" set "unitCost"=cost where id=result#>>'{sale,id}' returning * into s;
    return jsonb_build_object('sale',to_jsonb(s));
  end if;
  perform public.vc_store_assert(op in ('correct','void') and length(reason) between 3 and 500,400,'Indica el motivo del ajuste');
  -- Lock inventory before orders, as in the reservation and sale flows.
  select * into p from public."Product" where id=(select "productId" from public."Sale" where id=a->>'id') for no key update;
  select * into s from public."Sale" where id=a->>'id' for update;
  perform public.vc_store_assert(found and s.revision=(a->>'revision')::int and p.id=s."productId",409,'La venta cambió. Actualiza Finanzas');
  prior:=to_jsonb(s);
  if op='correct' then
    perform public.vc_store_assert((a->>'finalPrice')::int between 1 and 10000000 and a->>'paymentMethod' in ('Efectivo','Transferencia')
      and (a->>'soldAt')::timestamptz between '2000-01-01' and now(),400,'Revisa la fecha y los importes');
    update public."Sale" set "finalPrice"=(a->>'finalPrice')::int,"paymentMethod"=a->>'paymentMethod',
      "soldAt"=(a->>'soldAt')::timestamptz,"unitCost"=cost,revision=revision+1 where id=s.id returning * into s;
    perform public.vc_store_audit(actor,'correct_sale','Sale',s.id,jsonb_build_object('reason',reason,'before',prior,'after',to_jsonb(s),'sku',p.sku));
  else
    perform public.vc_store_assert(p.status='Vendido' and a->'recovered'='true'::jsonb,409,'Confirma que tienes el equipo disponible');
    if s."orderId" is not null then
      select * into o from public."Order" where id=s."orderId" for update;
      perform public.vc_store_assert(found and o.status='completada' and o."productId"=p.id,409,'Revisa el pedido asociado');
      select * into d from public."Delivery" where "orderId"=o.id for update;
      update public."Order" set status='cancelada',"updatedAt"=now() where id=o.id;
      perform public.vc_store_audit(actor,'status','Order',o.id,jsonb_build_object('from','completada','to','cancelada','reason',reason,'saleId',s.id,'delivery',d.status));
      delete from public."Delivery" where "orderId"=o.id;
    end if;
    insert into public."VoidedSale"(id,snapshot,reason,"adminId") values(s.id,
      prior||jsonb_build_object('product',jsonb_build_object('sku',p.sku,'name',p.name),'order',jsonb_build_object('folio',o.folio),'delivery',to_jsonb(d)),reason,actor);
    delete from public."Sale" where id=s.id;
    update public."Product" set status='Disponible',"updatedAt"=now() where id=p.id;
    perform public.vc_store_audit(actor,'void_sale','Sale',s.id,jsonb_build_object('reason',reason,'before',prior,'sku',p.sku));
  end if;
  return jsonb_build_object('ok',true);
end $$;
revoke all on function public.vc_finance(text,jsonb,text) from public,anon,authenticated;
grant execute on function public.vc_finance(text,jsonb,text) to service_role;
