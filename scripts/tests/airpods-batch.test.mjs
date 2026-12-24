import test from "node:test"
import assert from "node:assert/strict"
import { adminProductGroups, airPodsQuantity, createAirPodsBatch } from "../../src/utils/airpods-batch.ts"
import { airPodsInventory, catalogOffers, getAirPodsAvailability } from "../../src/utils/airpods-availability.ts"

const model = { deviceType: "airpods", name: "AirPods 3", color: "Blanco", storage: "Lightning",
  headphoneOrigin: "original", condition: "nuevo", id: "LOT", price: 1200, status: "Disponible", isPublished: true }
const codes = Array.from({ length: 30 }, (_, i) => "LOT-" + String(i + 1).padStart(3, "0"))

test("a legacy AirPods SKU remains valid and groups with its new units only", () => {
  const original = { ...model, id: "VC-ABCDEF01" }
  const groups = adminProductGroups([original, { ...model, id: "VC-ABCDEF01-001" },
    { ...model, id: "VC-ABCDEF02" }, { ...model, id: "VC-ABCDEF01-002", headphoneOrigin: "replica" }])
  assert.deepEqual(groups.map(g => g.length), [2, 1, 1])
  assert.equal(groups[0][0].id, original.id)
})

test("admin groups only matching AirPods batches and keeps individual codes in order", () => {
  const units = codes.map(id => ({ ...model, id })).reverse()
  units[0].status = "Reservado"
  const groups = adminProductGroups([...units, { ...model, id: "LOT-031", salePrice: 900 },
    { ...model, id: "OTHER-001" }, ...["LOT-032", "LOT-033"].map(id => ({ ...model, id, deviceType: "iphone" }))])
  assert.deepEqual(groups.map(g => g.length), [30, 1, 1, 1, 1])
  assert.deepEqual(groups[0].map(p => p.id), codes)
})

test("only the new AirPods form accepts quantities", async () => {
  for (const n of ["", "-1", "0", "1.5", "101", "abc"]) assert.equal(airPodsQuantity("airpods", false, n), null)
  for (const n of [1, 2, 30, 100]) assert.equal(airPodsQuantity("airpods", false, String(n)), n)
  assert.equal(airPodsQuantity("airpods", true, "30"), 1)
  assert.equal(airPodsQuantity("iphone", false, "30"), 1)
  await assert.rejects(createAirPodsBatch({ ...model, deviceType: "iphone" }, 30, [], {}, () => {}), /inválida/)
})

test("one submission, 30 units, one public offer, distinct iPhones", async () => {
  let calls = 0
  const client = { async createAirPodsBatch(p, n) {
    calls++
    assert.deepEqual([p.isPublished, n], [true, 30])
    return { codes }
  } }
  const result = await createAirPodsBatch(model, 30, [], client, () => {})
  assert.equal(calls, 1)
  const units = result.codes.map(id => ({ ...model, id }))
  const phones = ["IP1", "IP2"].map(id => ({ ...model, id, name: "iPhone 15", deviceType: "iphone" }))
  function check(available, reserved, sold) {
    const all = [...units, ...phones]
    const offers = catalogOffers(all)
    assert.equal(offers.length, 3)
    assert.deepEqual(offers.slice(1), phones)
    assert.equal(getAirPodsAvailability(offers[0], all).quantity, available)
    const [row] = airPodsInventory(all)
    assert.deepEqual([row.available, row.reserved, row.sold], [available, reserved, sold])
  }
  check(30,0,0)
  units[0].status = "Reservado"
  check(29,1,0)
  units[0].status = "Disponible"
  check(30,0,0)
  units[0].status = "Reservado"
  units[0].status = "Vendido"
  check(29,0,1)
  units.forEach(p => { p.status = "Vendido" })
  check(0,0,30)
  assert.equal(getAirPodsAvailability(units[0], units).canRequest, false)
})

test("drafts are not published before photo upload and interrupted uploads do not recreate stock", async () => {
  const published = []
  const result = await createAirPodsBatch(model, 30, [{}], {
    async createAirPodsBatch(p) { assert.equal(p.isPublished, false); return { codes } },
    async uploadPhoto(id) { if (id === codes[2]) throw Error("offline") },
    async saveProduct(p, editing) { assert.ok(editing && p.isPublished); published.push(p.id) },
  }, () => {})
  assert.deepEqual(published, codes.slice(0, 2))
  assert.equal(result.incomplete, 28)
})
