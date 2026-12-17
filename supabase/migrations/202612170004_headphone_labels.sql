create or replace function public.vc_order_headphones()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public as $$
declare p public."Product";
begin
  select * into p from public."Product" where id=new."productId";
  if lower(p.name) in ('airpods 3','airpods pro 2') then
    new."productNameSnapshot":=case p."headphoneOrigin"
      when 'original' then p.name||' · Original Apple'
      when 'replica' then p.name||' 1:1 · De terceros'
      else p.name||' · Origen por confirmar' end ||' · '||p.storage;
  end if;
  return new;
end $$;
revoke all on function public.vc_order_headphones() from public,anon,authenticated;
