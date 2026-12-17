import { test } from "node:test"
import assert from "node:assert/strict"
import { canRequest, catalogOrder } from "../../src/utils/availability.ts"

const items = [
  { id: "sold", status: "Vendido", price: 100 },
  { id: "new", status: "Disponible", price: 700 },
  { id: "reserved", status: "Reservado", price: 900 },
  { id: "old", status: "Disponible", price: 800, salePrice: 500 },
]

test("available first, then reserved, then sold even when sorting by price", () => {
  const ids = (sort) => items.toSorted(catalogOrder(sort)).map((p) => p.id)
  assert.deepEqual(ids("Recientes"), ["new", "old", "reserved", "sold"])
  assert.deepEqual(ids("Menor precio"), ["old", "new", "reserved", "sold"])
  assert.deepEqual(ids("Mayor precio"), ["new", "old", "reserved", "sold"])
})

test("only published, available, unarchived items accept requests", () => {
  assert.deepEqual(items.map((p) => canRequest({ ...p, isPublished: true })), [false, true, false, true])
  assert.equal(canRequest({ status: "Disponible", isPublished: false }), false)
  assert.equal(canRequest({ status: "Disponible", isPublished: true, isArchived: true }), false)
})
