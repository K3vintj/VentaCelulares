import { PGlite } from "@electric-sql/pglite"
import { readFile, readdir } from "node:fs/promises"
import assert from "node:assert/strict"

const migrationRoot = new URL("../backend/migrations/app/", import.meta.url)
const db = new PGlite()
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role vc_runtime;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key);
  `)
  for (const migration of (await readdir(migrationRoot)).filter((name) => /^\d/.test(name)).sort()) {
    const operations = JSON.parse(await readFile(new URL(migration + "/ops.json", migrationRoot), "utf8"))
    for (const statement of operations.flatMap((operation) => operation.execute)) {
      if (statement.params?.length) await db.query(statement.sql, statement.params)
      else await db.exec(statement.sql)
    }
  }
  const edgeMigrations = new URL("../supabase/migrations/", import.meta.url)
  for (const migration of (await readdir(edgeMigrations)).filter((name) => name.endsWith(".sql")).sort()) {
    await db.exec(await readFile(new URL(migration, edgeMigrations), "utf8"))
  }
  await db.exec(`
    insert into public."AdminUser"(id,email,name,"passwordHash","updatedAt")
      values('test-admin','admin@example.invalid','Admin de prueba','test',now());
    insert into auth.users values('00000000-0000-4000-8000-000000000001');
    insert into public."StoreAdminAuth"("adminId","authUserId",enabled)
      values('test-admin','00000000-0000-4000-8000-000000000001',true);
    set role anon;
  `)
  await assert.rejects(db.query("select public.vc_store_call('public.products')"), { code: "42501" })
  await assert.rejects(db.query("select public.vc_store_update_discount('VC-TEST',800,1000,null,null)"), { code: "42501" })
  await db.exec("set role authenticated")
  await assert.rejects(db.query("select public.vc_store_call('admin.orders')"), { code: "42501" })
  await db.exec("set role service_role")
  const call = async (operation, args = {}, actor = "test-admin") => {
    const { rows } = await db.query("select public.vc_store_call($1,$2::jsonb,$3) as result", [operation, JSON.stringify(args), actor])
    return rows[0].result
  }
  const discount = async (id, offer, price, previousOffer, actor = "test-admin") => {
    const { rows } = await db.query("select public.vc_store_update_discount($1,$2,$3,$4,$5) as result",
      [id, offer, price, previousOffer, actor])
    return rows[0].result
  }
  const userId = "00000000-0000-4000-8000-000000000001"
  const sessionHash = "a".repeat(64)
  await assert.rejects(call("auth.me", { userId, sessionHash }), { code: "P0001", detail: "401" })
  await call("auth.open", { userId, sessionHash })
  assert.equal((await call("auth.me", { userId, sessionHash })).admin.id, "test-admin")
  await call("admin.auth.close", { sessionHash })
  await assert.rejects(call("auth.me", { userId, sessionHash }), { code: "P0001", detail: "401" })
  await assert.rejects(call("admin.orders", {}, null), { code: "P0001", detail: "401" })
  await call("admin.config", { businessName: "Tienda de prueba", whatsapp: "520000000000", warrantyDays: 30, noticesJson: [] })
  assert.equal((await call("public.ready")).database, true)
  const product = {
    sku: "VC-TEST", name: "iPhone 15 Pro", storage: "256 GB", color: "Titanio natural",
    referenceVariantId: "iphone-15-pro/titanio-natural", battery: "90%", price: 1000,
    condition: "usado", warrantyDays: 30, physicalCondition: "Bueno", screenCondition: "Original",
    cameraStatus: "Correcto", biometric: "FACE_ID", unlockStatus: "Liberado", repairHistory: "Sin reparaciones",
    accessories: "", observations: "", description: "Prueba", verifiedNotRefurbished: true,
    verifiedNoReplacedParts: true, techInfoVerified: true, isPublished: true,
  }
  const { product: created } = await call("admin.product.create", { product })
  const { product: updated } = await call("admin.product.update", { id: created.id, product: { ...product, price: 1100 } })
  assert.equal(updated.price, 1100)
  assert.equal(updated.salePrice, null)
  await assert.rejects(call("admin.product.update", { id: created.id, product: { ...product, salePrice: 1000 } }), { code: "P0001", detail: "400" })
  await call("admin.product.update", { id: created.id, product: { ...product, price: 1100, salePrice: 850 } })
  await call("admin.product.update", { id: created.id, product: { ...product, price: 1100 } })
  assert.equal((await call("public.product", { id: product.sku })).product.salePrice, 850)
  await assert.rejects(discount(product.sku, 700, 1100, 850, null), { code: "P0001", detail: "401" })
  await assert.rejects(discount(product.sku, 1100, 1100, 850), { code: "P0001", detail: "400" })
  await assert.rejects(discount(product.sku, 800, 1050, 850), { code: "P0001", detail: "409" })
  assert.deepEqual(await discount(product.sku, 800, 1100, 850), { price: 1100, salePrice: 800 })
  assert.deepEqual(await discount(product.sku, 800, 1100, 850), { price: 1100, salePrice: 800 })
  assert.equal((await call("admin.audit", { action: "update_discount" })).total, 1)
  await assert.rejects(discount(product.sku, 750, 1100, 850), { code: "P0001", detail: "409" })
  const { photo } = await call("admin.photo.add", { id: product.sku, url: "https://example.invalid/photo.jpg", storageKey: "test/photo.jpg" })
  await call("admin.photo.reorder", { id: product.sku, photoIds: [photo.id] })
  assert.equal((await call("admin.photo.remove", { id: product.sku, photoId: photo.id })).storageKey, "test/photo.jpg")
  const request = { productId: product.sku, requestKey: crypto.randomUUID(), customerName: "Cliente de prueba", customerPhone: "0000000000", deliveryMode: "local" }
  const { order } = await call("public.order.create", request)
  assert.equal(order.priceSnapshot, 800)
  await discount(product.sku, null, 1100, 800)
  assert.equal((await call("public.product", { id: product.sku })).product.salePrice, null)
  const repeated = (await call("public.order.create", request)).order
  assert.equal(repeated.id, order.id)
  assert.equal(repeated.priceSnapshot, 800)
  await call("admin.reserve", { productId: product.sku, expectedStatus: "Disponible", orderId: order.id })
  const assertUnavailable = async () => {
    const before = (await call("admin.orders")).total
    await assert.rejects(call("public.order.create", { ...request, requestKey: crypto.randomUUID() }, null),
      { code: "P0001", detail: "409", message: /no está disponible/ })
    assert.equal((await call("admin.orders")).total, before)
  }
  await assertUnavailable()
  assert.equal((await call("admin.orders", { status: "confirmada", deliveryStatus: "pendiente" })).total, 1)
  assert.equal((await call("admin.products")).products[0].linkedOrder.id, order.id)
  assert.equal(Object.hasOwn((await call("public.products")).products[0], "linkedOrder"), false)
  await call("admin.order.status", { id: order.id, status: "cancelada" })
  assert.equal((await call("public.product", { id: product.sku })).product.status, "Disponible")
  const { order: reserved } = await call("admin.reserve", { ...request, requestKey: crypto.randomUUID(), expectedStatus: "Disponible" })
  assert.equal(reserved.priceSnapshot, 1100)
  const sale = { orderId: reserved.id, productId: product.sku, finalPrice: 1100, paymentMethod: "Efectivo" }
  await call("admin.sale.create", sale)
  await assertUnavailable()
  await assert.rejects(call("admin.sale.create", sale), { code: "P0001", detail: "409" })
  const delivery = { mode: "local", status: "entregado", destination: null, carrier: null, trackingNumber: null, notes: null }
  await call("admin.delivery", { id: reserved.id, delivery })
  assert.equal((await call("admin.orders", { status: "sold", deliveryStatus: "entregado" })).total, 1)
  assert.equal((await call("admin.dashboard")).revenue, 1100)
  assert.equal((await call("admin.sales")).sales.length, 1)
  assert.equal((await call("admin.audit", { action: "sale", limit: 1 })).total, 1)
  const finance = async (op, a = {}, actor = "test-admin") =>
    (await db.query("select public.vc_finance($1,$2::jsonb,$3) as result", [op, JSON.stringify(a), actor])).rows[0].result
  await assert.rejects(finance("list", {}, null), { detail: "401" })
  const [{ id }] = (await finance("list")).sales
  const change = { id, revision: 0, finalPrice: 950, unitCost: 600, reason: "Importe incorrecto",
    soldAt: "2025-01-31T23:40:00-06:00", paymentMethod: "Transferencia" }
  await finance("correct", change)
  await assert.rejects(finance("correct", change), { detail: "409" })
  assert.equal((await call("admin.dashboard")).revenue, 950)
  assert.equal((await call("admin.dashboard")).monthRevenue, 0)
  assert.equal((await finance("list")).sales[0].unitCost, 600)
  const undo = { id, revision: 1, reason: "Venta registrada por error", recovered: true }
  await assert.rejects(finance("void", { ...undo, recovered: false }), { detail: "409" })
  await finance("void", undo)
  await assert.rejects(finance("void", undo), { detail: "409" })
  assert.equal((await call("admin.dashboard")).revenue, 0)
  assert.equal((await call("admin.orders", {status:"cancelada"})).orders.find(o=>o.id===reserved.id).delivery, null)
  assert.equal((await call("public.product", {id:product.sku})).product.status, "Disponible")
  assert.equal((await call("admin.audit", {action:"void_sale"})).total, 1)
  const direct = await finance("create", {productId:product.sku, finalPrice:1000, unitCost:750, paymentMethod:"Efectivo"})
  assert.equal(direct.sale.unitCost, 750)
  assert.equal((await finance("list")).sales.length, 2)
  await finance("void", {...undo,id:direct.sale.id,revision:0})
  await call("admin.product.archive", { id: product.sku })
  assert.equal((await call("public.products")).total, 0)
  await assert.rejects(discount(product.sku, 750, 1100, null), { code: "P0001", detail: "404" })
  const airPods = { ...product, sku: "VC-TEST-AIRPODS", name: "AirPods Pro 2", storage: "MagSafe (USB-C)",
    color: "Blanco", battery: "N/D", screenCondition: "No aplica", cameraStatus: "Audio y micrófonos revisados",
    biometric: "NO_APLICA", unlockStatus: "No aplica", referenceVariantId: null, isPublished: false, salePrice: 800 }
  const { product: draft } = await call("admin.product.create", { product: airPods })
  await assert.rejects(call("admin.product.update", { id: draft.id, product: { ...airPods, isPublished: true } }), { code: "P0001", detail: "400" })
  await call("admin.photo.add", { id: draft.id, url: "https://example.invalid/airpods.jpg", storageKey: "test/airpods.jpg" })
  await call("admin.product.update", { id: draft.id, product: { ...airPods, isPublished: true } })
  const { product: publishedAirPods } = await call("public.product", { id: draft.id })
  assert.equal(publishedAirPods.name, airPods.name)
  assert.equal(publishedAirPods.storage, airPods.storage)
  assert.equal(publishedAirPods.photos.length, 1)
  const saveAudio = async (kind, sameFunctionsVerified = false) => (await db.query("select public.vc_save_product($1::jsonb,$2,$3,$4) as result",
    [JSON.stringify({...airPods,isPublished:true,sameFunctionsVerified}), draft.id,kind,"test-admin"])).rows[0].result.product
  await assert.rejects(saveAudio(null), {detail:"400"})
  assert.equal((await saveAudio("original")).headphoneOrigin,"original")
  const firstRequest = {...request, requestKey:crypto.randomUUID(),productId:draft.id}
  assert.match((await call("public.order.create",firstRequest)).order.productNameSnapshot,/Original Apple/)
  await assert.rejects(saveAudio("original", true), {detail:"400"})
  assert.equal((await saveAudio("replica",true)).sameFunctionsVerified,true)
  assert.match((await call("public.order.create",firstRequest)).order.productNameSnapshot,/Original Apple/)
  const secondRequest = {...firstRequest,requestKey:crypto.randomUUID()}
  assert.match((await call("public.order.create",secondRequest)).order.productNameSnapshot,/AirPods Pro 2 1:1 · De terceros/)
  assert.equal((await call("public.product",{id:draft.id})).product.headphoneOrigin,"replica")
  const { order: airPodsOrder } = await call("admin.reserve", { ...request, requestKey: crypto.randomUUID(), productId: draft.id, expectedStatus: "Disponible" })
  assert.match(airPodsOrder.productNameSnapshot,/AirPods Pro 2 1:1 · De terceros · MagSafe/)
  assert.equal(airPodsOrder.priceSnapshot, airPods.salePrice)
  const pro3 = { ...airPods, name:"AirPods Pro 3", referenceVariantId:"airpods-pro-3/magsafe-usb-c",sku:"VC-TEST-PRO3",isPublished:true,sameFunctionsVerified:true }
  const savePro3 = (kind) => db.query("select public.vc_save_product($1::jsonb,null,$2,$3)",[JSON.stringify(pro3),kind,"test-admin"])
  await assert.rejects(savePro3(null),{detail:"400"})
  await savePro3("replica")
  const pro3Order = await call("public.order.create",{...request,requestKey:crypto.randomUUID(),productId:pro3.sku})
  assert.equal(pro3Order.order.productNameSnapshot,"AirPods Pro 3 1:1 · De terceros · MagSafe (USB-C)")
  const rate = () => db.query("select public.vc_store_rate('test',1,60) as allowed")
  assert.equal((await rate()).rows[0].allowed, true)
  assert.equal((await rate()).rows[0].allowed, false)
  console.log("PostgreSQL: verified permissions, sessions, catalog, photos, orders, reservations, sales, delivery and audit.")
} finally {
  await db.close()
}
