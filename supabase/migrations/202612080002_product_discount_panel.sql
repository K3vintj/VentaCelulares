create or replace function public.vc_store_update_discount(
  p_id text, p_sale_price integer, p_expected_price integer, p_expected_sale_price integer, p_actor text
)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  product public."Product";
begin
  perform public.vc_store_assert(
    p_actor is not null and exists(select 1 from public."AdminUser" where id=p_actor),
    401, 'Inicia sesión para continuar'
  );
  select * into product from public."Product" where id=p_id or sku=p_id for no key update;
  perform public.vc_store_assert(found and not product."isArchived", 404, 'Artículo no encontrado');
  perform public.vc_store_assert(
    product.price=p_expected_price and (
      product."salePrice" is not distinct from p_expected_sale_price
      or product."salePrice" is not distinct from p_sale_price
    ),
    409, 'El precio cambió. Revisa los importes antes de guardar'
  );
  perform public.vc_store_assert(
    p_sale_price is null or (p_sale_price > 0 and p_sale_price < product.price),
    400, 'El precio de oferta debe ser positivo y menor que el precio regular'
  );

  if product."salePrice" is distinct from p_sale_price then
    update public."Product" set "salePrice"=p_sale_price, "updatedAt"=now() where id=product.id;
    perform public.vc_store_audit(p_actor, 'update_discount', 'Product', product.id,
      jsonb_build_object('sku', product.sku, 'price', product.price, 'previousSalePrice', product."salePrice", 'salePrice', p_sale_price));
  end if;
  return jsonb_build_object('price', product.price, 'salePrice', p_sale_price);
end $$;

revoke all on function public.vc_store_update_discount(text, integer, integer, integer, text)
  from public, anon, authenticated;
grant execute on function public.vc_store_update_discount(text, integer, integer, integer, text)
  to service_role;
