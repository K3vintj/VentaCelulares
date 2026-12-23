import { test } from "node:test"
import assert from "node:assert/strict"
import {
  AIRPODS_LOW_STOCK_THRESHOLD,
} from "../../src/config/inventory.ts"
import {
  clampInventoryQuantity,
  formatAirPodsAvailabilityLabel,
  getAirPodsAvailability,
  readProductQuantity,
} from "../../src/utils/airpods-availability.ts"

const airPods = (overrides = {}) => ({
  id: "AP-1",
  name: "AirPods Pro 2",
  deviceType: "airpods",
  storage: "MagSafe (USB-C)",
  color: "Blanco",
  battery: "N/D",
  price: 3999,
  status: "Disponible",
  condition: "nuevo",
  warrantyDays: 30,
  physicalCondition: "Excelente",
  screenCondition: "",
  cameraStatus: "Correcto",
  biometric: "No aplica",
  unlockStatus: "Liberado",
  repairHistory: "Sin reparaciones conocidas",
  accessories: "",
  observations: "",
  image: "/favicon.svg",
  description: "Unidad de prueba",
  verifiedNotRefurbished: true,
  verifiedNoReplacedParts: true,
  techInfoVerified: true,
  isPublished: true,
  ...overrides,
})

test("reads availableQuantity, quantity or stock without inventing a value", () => {
  assert.equal(readProductQuantity(airPods({ availableQuantity: 30 })), 30)
  assert.equal(readProductQuantity(airPods({ quantity: 12 })), 12)
  assert.equal(readProductQuantity(airPods({ stock: 5 })), 5)
  assert.equal(readProductQuantity(airPods()), null)
})

test("never exposes negative inventory", () => {
  assert.equal(clampInventoryQuantity(-4), 0)
  assert.equal(readProductQuantity(airPods({ stock: -8 })), 0)
  assert.equal(getAirPodsAvailability(airPods({ availableQuantity: -2 }))?.quantity, 0)
  assert.equal(getAirPodsAvailability(airPods({ availableQuantity: -2 }))?.label, "AGOTADO")
})

test("shows catalog labels for 30, 12, 5, 1 and 0 units", () => {
  assert.equal(AIRPODS_LOW_STOCK_THRESHOLD, 5)
  assert.equal(formatAirPodsAvailabilityLabel(30), "30 unidades disponibles")
  assert.equal(formatAirPodsAvailabilityLabel(12), "12 unidades disponibles")
  assert.equal(formatAirPodsAvailabilityLabel(5), "¡Últimas 5 unidades!")
  assert.equal(formatAirPodsAvailabilityLabel(1), "¡Última unidad!")
  assert.equal(formatAirPodsAvailabilityLabel(0), "AGOTADO")
})

test("maps mocked API quantities to availability states", () => {
  const thirty = getAirPodsAvailability(airPods({ availableQuantity: 30 }))
  const five = getAirPodsAvailability(airPods({ quantity: 5 }))
  const one = getAirPodsAvailability(airPods({ stock: 1 }))
  const zero = getAirPodsAvailability(airPods({ availableQuantity: 0 }))
  assert.deepEqual(
    [thirty?.level, thirty?.label, thirty?.canRequest],
    ["available", "30 unidades disponibles", true],
  )
  assert.deepEqual(
    [five?.level, five?.label, five?.canRequest],
    ["low", "¡Últimas 5 unidades!", true],
  )
  assert.deepEqual(
    [one?.level, one?.label, one?.canRequest],
    ["low", "¡Última unidad!", true],
  )
  assert.deepEqual(
    [zero?.level, zero?.label, zero?.canRequest],
    ["sold-out", "AGOTADO", false],
  )
})

test("counts real published units of the same AirPods offer when the API has no quantity field", () => {
  const catalog = [
    airPods({ id: "AP-1" }),
    airPods({ id: "AP-2" }),
    airPods({ id: "AP-3", status: "Vendido" }),
    airPods({ id: "AP-4", name: "AirPods 3", storage: "Lightning" }),
    { ...airPods({ id: "IP-1", name: "iPhone 15", deviceType: "iphone", storage: "128 GB", color: "Negro" }) },
  ]
  const available = getAirPodsAvailability(catalog[0], catalog)
  const sold = getAirPodsAvailability(catalog[2], catalog)
  assert.equal(available?.quantity, 2)
  assert.equal(available?.label, "¡Últimas 2 unidades!")
  assert.equal(sold?.quantity, 0)
  assert.equal(sold?.canRequest, false)
})

test("drops the visible quantity after a confirmed sale is reflected in catalog status", () => {
  const before = Array.from({ length: 30 }, (_, index) => airPods({ id: `AP-${index + 1}` }))
  assert.equal(getAirPodsAvailability(before[0], before)?.label, "30 unidades disponibles")
  const afterSale = before.map((product, index) =>
    index === 0 ? { ...product, status: "Vendido" } : product,
  )
  assert.equal(getAirPodsAvailability(afterSale[1], afterSale)?.label, "29 unidades disponibles")
  assert.equal(getAirPodsAvailability(afterSale[0], afterSale)?.label, "AGOTADO")
})

test("does not change iPhone availability handling", () => {
  const iphone = airPods({
    id: "IP-1",
    name: "iPhone 15",
    deviceType: "iphone",
    storage: "128 GB",
    color: "Negro",
    availableQuantity: 30,
  })
  assert.equal(getAirPodsAvailability(iphone), null)
})

test("ignores quantity fields for iPhones and untyped products, even at zero stock", () => {
  for (const deviceType of ["iphone", undefined]) {
    for (const status of ["Disponible", "Reservado", "Vendido"]) {
      for (const field of ["stock", "quantity", "availableQuantity"]) {
        for (const value of [0, 1, 30]) {
          const phone = airPods({ id: "IP-1", name: "iPhone 15", deviceType, status, [field]: value })
          assert.equal(readProductQuantity(phone), null)
          assert.equal(getAirPodsAvailability(phone, [phone, airPods()]), null)
        }
      }
    }
  }
})

test("counts only distinct, published, available units of the same offer", () => {
  const unit = airPods({ headphoneOrigin: "original" })
  const variants = [
    { headphoneOrigin: "replica" }, { headphoneOrigin: null }, { salePrice: 899 },
    { deviceType: "iphone" }, { deviceType: undefined }, { stock: 0 },
    { isArchived: true }, { isPublished: false }, { status: "Reservado" },
    { status: "Vendido" }, { condition: "usado" }, { color: "Negro" },
  ].map((change, i) => ({ ...unit, id: "variant-" + i, ...change }))
  const second = { ...unit, id: "AP-2" }
  assert.equal(getAirPodsAvailability(unit, [unit, ...variants])?.quantity, 1)
  assert.equal(getAirPodsAvailability(unit, [unit, second, second, ...variants])?.quantity, 2)
})

test("a current detail replaces the stale catalog entry for the same unit", () => {
  const unit = airPods()
  const stale = { ...unit, status: "Reservado" }
  assert.equal(getAirPodsAvailability(unit, [stale])?.quantity, 1)
  assert.equal(getAirPodsAvailability(stale, [unit])?.canRequest, false)
})
