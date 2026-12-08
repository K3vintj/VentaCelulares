import { Router } from "express";
import { z } from "zod";
import { db } from "./prisma/db.js";
import { audit, createOrderFolio, deliverySchema, findProduct, orderSchema } from "./domain.js";
import { ensure, rateLimit } from "./http.js";
import { or } from "@prisma/orm-postgres/orm-client";

export const publicOrders = Router();
publicOrders.post("/", rateLimit(20, 15 * 60_000), async (req, res) => {
  const input = orderSchema.parse(req.body);
  const requestKey = z.uuid().parse(req.get("Idempotency-Key"));
  const order = await db.transaction(async (tx) => {
    // All reservation/sale/order operations lock the product first, then the order.
    const p = await findProduct(tx, input.productId, true);
    ensure(p, 404, "Equipo no encontrado");
    const existing = await tx.orm.public.Order.where({ requestKey }).first();
    if (existing) {
      ensure(existing.productId === p.id && existing.customerName === input.customerName && existing.customerPhone === input.customerPhone && existing.deliveryMode === input.deliveryMode && (existing.shippingDestination || "") === (input.deliveryMode === "envio" ? input.shippingDestination : ""), 409, "La clave de solicitud ya se usó con otros datos");
      return existing;
    }
    ensure(p.isPublished && !p.isArchived && p.status === "Disponible", 409, "El equipo ya no está disponible. Consulta el catálogo.");
    // A cryptographic suffix plus a database UNIQUE constraint prevents duplicate folios.
    const folio = createOrderFolio();
    return tx.orm.public.Order.create({
      ...input, productId: p.id, requestKey, folio,
      productNameSnapshot: `${p.name} · ${p.storage}`, priceSnapshot: p.salePrice ?? p.price,
      shippingDestination: input.deliveryMode === "envio" ? input.shippingDestination! : null,
    });
  });
  const config = await db.orm.public.BusinessConfig.where({ id: "default" }).first();
  ensure(config?.whatsapp, 503, "El contacto del negocio no está configurado");
  const message = `Hola, envié la solicitud ${order.folio}. Equipo: ${order.productNameSnapshot}. Precio de referencia: $${order.priceSnapshot.toLocaleString("es-MX")} MXN. Entrega: ${order.deliveryMode === "envio" ? "envío" : "local"}. Entiendo que la solicitud no reserva ni paga el equipo.`;
  res.status(201).json({ order: { id: order.id, folio: order.folio, customerName: order.customerName, productNameSnapshot: order.productNameSnapshot, priceSnapshot: order.priceSnapshot, deliveryMode: order.deliveryMode, status: order.status }, whatsappUrl: `https://wa.me/${config.whatsapp}?text=${encodeURIComponent(message)}` });
});

export const orders = Router();
orders.get("/", async (req, res) => {
  const input = z.object({ page: z.coerce.number().int().min(1).max(100000).default(1), limit: z.coerce.number().int().min(1).max(100).default(20), q: z.string().trim().max(120).default(""), productId: z.string().min(1).max(80).optional(), status: z.enum(["all", "pendiente", "confirmada", "completada", "cancelada", "sold"]).default("all"), deliveryStatus: z.enum(["all", "unscheduled", "pendiente", "en_ruta", "entregado", "incidencia"]).default("all"), from: z.iso.date().optional(), to: z.iso.date().optional() }).refine(v => !v.from || !v.to || v.from <= v.to, { message: "La fecha inicial debe ser anterior a la final" }).parse(req.query);
  let query = db.orm.public.Order.where((o) => o.id.neq(""));
  if (input.productId) {
    const product = await findProduct(db, input.productId);
    ensure(product, 404, "Equipo no encontrado");
    query = query.where({ productId: product.id });
  }
  if (input.from) query = query.where(o => o.createdAt.gte(new Date(`${input.from}T00:00:00-06:00`)));
  if (input.to) query = query.where(o => o.createdAt.lt(new Date(new Date(`${input.to}T00:00:00-06:00`).getTime() + 86400000)));
  if (input.status === "sold") query = query.where((o) => o.sale.some());
  else if (input.status !== "all") query = query.where({ status: input.status });
  const deliveryStatus = input.deliveryStatus;
  if (deliveryStatus !== "all") {
    query = query.where((o) => o.status.neq("cancelada"));
    if (deliveryStatus === "unscheduled") query = query.where((o) => o.delivery.none());
    else query = query.where((o) => o.delivery.some((d) => d.status.eq(deliveryStatus)));
  }
  if (input.q) {
    const term = `%${input.q.replace(/[\\%_]/g, "\\$&")}%`;
    query = query.where((o) => or(o.folio.ilike(term), o.customerName.ilike(term), o.customerPhone.ilike(term), o.productNameSnapshot.ilike(term)));
  }
  const [count, pending, confirmed] = await Promise.all([
    query.aggregate((a) => ({ total: a.count() })),
    db.orm.public.Order.where({ status: "pendiente" }).aggregate((a) => ({ total: a.count() })),
    db.orm.public.Order.where({ status: "confirmada" }).aggregate((a) => ({ total: a.count() })),
  ]);
  const pages = Math.max(1, Math.ceil(count.total / input.limit)), page = Math.min(input.page, pages);
  const items = await query.include("product").include("sale").include("delivery").orderBy([(o) => o.createdAt.desc(), (o) => o.id.desc()]).offset((page - 1) * input.limit).limit(input.limit).all();
  res.json({ orders: items, page, pages, total: count.total, limit: input.limit, summary: { pending: pending.total, confirmed: confirmed.total } });
});
orders.patch("/:id", async (req, res) => {
  const { status } = z.object({ status: z.enum(["pendiente", "confirmada", "completada", "cancelada"]) }).parse(req.body);
  const order = await db.transaction(async (tx) => {
    const initial = await tx.orm.public.Order.where({ id: req.params.id as string }).first();
    ensure(initial, 404, "Solicitud no encontrada");
    const p = await findProduct(tx, initial.productId, true);
    ensure(p, 404, "Equipo no encontrado");
    const o = await tx.orm.public.Order.where({ id: initial.id }).forNoKeyUpdate().first();
    ensure(o, 404, "Solicitud no encontrada");
    ensure(o.status !== "completada" && o.status !== "cancelada", 409, "Esta solicitud ya está cerrada");
    ensure(status !== o.status, 409, "La solicitud ya tiene ese estado");
    ensure(status !== "completada", 400, "Completa la solicitud registrando una venta");
    ensure(status !== "pendiente", 400, "Para liberar una reserva cancela la solicitud");
    if (status === "confirmada") {
      ensure(p.status === "Disponible" && !p.isArchived, 409, "La unidad ya está reservada o vendida");
      await tx.orm.public.Product.where({ id: p.id }).update({ status: "Reservado" });
      await audit(tx, res.locals.admin.id, "reserve", "Product", p.id, { orderId: o.id });
    } else if (status === "cancelada" && o.status === "confirmada") {
      ensure(p.status === "Reservado", 409, "El inventario cambió. Revisa la venta asociada.");
      await tx.orm.public.Product.where({ id: p.id }).update({ status: "Disponible" });
      await audit(tx, res.locals.admin.id, "release", "Product", p.id, { orderId: o.id });
    }
    await tx.orm.public.Order.where({ id: o.id }).update({ status });
    await audit(tx, res.locals.admin.id, "status", "Order", o.id, { from: o.status, to: status });
    return tx.orm.public.Order.where({ id: o.id }).include("product").include("sale").include("delivery").first();
  });
  res.json({ order });
});
orders.put("/:id/delivery", async (req, res) => {
  const input = deliverySchema.parse(req.body);
  const delivery = await db.transaction(async (tx) => {
    const order = await tx.orm.public.Order.where({ id: req.params.id as string }).forNoKeyUpdate().first();
    ensure(order && order.status !== "cancelada", 409, "La solicitud no existe o está cancelada");
    ensure((order.status === "confirmada" || order.status === "completada") || input.status === "pendiente", 409, "Confirma la solicitud antes de iniciar la entrega");
    const current = await tx.orm.public.Delivery.where({ orderId: order.id }).first();
    if (current) await tx.orm.public.Delivery.where({ id: current.id }).update(input);
    else await tx.orm.public.Delivery.create({ ...input, orderId: order.id });
    await tx.orm.public.Order.where({ id: order.id }).update({ deliveryMode: input.mode, shippingDestination: input.mode === "envio" ? input.destination : null });
    await audit(tx, res.locals.admin.id, "delivery", "Order", order.id, { status: input.status, mode: input.mode });
    return tx.orm.public.Delivery.where({ orderId: order.id }).first();
  });
  res.json({ delivery });
});
