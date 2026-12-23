-- One transaction, one audited Product per physical unit. No mutable stock counter.
create or replace function public.vc_create_airpods_batch(
  payload jsonb, origin_kind text, actor text, units integer
) returns jsonb language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  prefix text := payload->>'sku';
  code text;
  codes text[] := '{}';
begin
  perform public.vc_store_assert(coalesce(units between 2 and 100, false), 400, 'Cantidad inválida');
  perform public.vc_store_assert(coalesce(prefix ~ '^[A-Z0-9-]{3,36}$', false), 400, 'Código base inválido');
  perform public.vc_store_assert(coalesce(lower(trim(payload->>'name')) in
    ('airpods 3','airpods pro 2','airpods pro 3') and origin_kind in ('original','replica'), false),
    400, 'El alta múltiple solo admite AirPods con origen especificado');
  -- vc_save_product checks the admin, technical verification, publication and SKU uniqueness.
  -- Deterministic SKUs also make a retry after a lost response fail without duplicating stock.
  for i in 1..units loop
    code := prefix || '-' || lpad(i::text, 3, '0');
    perform public.vc_save_product(payload || jsonb_build_object('sku', code), null, origin_kind, actor);
    codes := array_append(codes, code);
  end loop;
  return jsonb_build_object('codes', codes);
end $$;
revoke all on function public.vc_create_airpods_batch(jsonb,text,text,integer) from public, anon, authenticated;
grant execute on function public.vc_create_airpods_batch(jsonb,text,text,integer) to service_role;
