import { AIRPODS_LOW_STOCK_THRESHOLD } from "../config/inventory.ts"
import type { Product } from "../types/models.ts"

const conditionKey = (value: string) => {
  const normalized = value.toLowerCase().trim()
  if (normalized.includes("seminuevo")) return "seminuevo"
  if (normalized.includes("usado")) return "usado"
  if (normalized.includes("nuevo")) return "nuevo"
  return "seminuevo"
}

export type AirPodsAvailabilityLevel = "available" | "low" | "sold-out"

export type AirPodsAvailability = {
  quantity: number
  level: AirPodsAvailabilityLevel
  label: string
  canRequest: boolean
}

const QUANTITY_FIELDS = ["availableQuantity", "quantity", "stock"] as const

const normalizeKey = (value: string) => value.trim().toLowerCase()

export const isAirPodsProduct = (product: Pick<Product, "deviceType">) =>
  product.deviceType === "airpods"

export const clampInventoryQuantity = (value: number) => {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.floor(value))
}

export const readProductQuantity = (
  product: Pick<Product, "deviceType" | "availableQuantity" | "quantity" | "stock">,
) => {
  if (!isAirPodsProduct(product)) return null
  for (const field of QUANTITY_FIELDS) {
    const value = product[field]
    if (typeof value === "number" && Number.isFinite(value))
      return clampInventoryQuantity(value)
  }
  return null
}

type AirPodsOffer = Pick<Product,
  "deviceType" | "name" | "storage" | "color" | "condition" | "headphoneOrigin" | "price" | "salePrice" | "warrantyDays" | "conditionNote"
>

export const isSameAirPodsOffer = (
  left: AirPodsOffer,
  right: AirPodsOffer,
) =>
  isAirPodsProduct(left) &&
  isAirPodsProduct(right) &&
  (left.headphoneOrigin ?? null) === (right.headphoneOrigin ?? null) &&
  left.warrantyDays === right.warrantyDays &&
  normalizeKey(left.conditionNote ?? "") === normalizeKey(right.conditionNote ?? "") &&
  (left.salePrice ?? left.price) === (right.salePrice ?? right.price) &&
  normalizeKey(left.name) === normalizeKey(right.name) &&
  normalizeKey(left.storage) === normalizeKey(right.storage) &&
  normalizeKey(left.color) === normalizeKey(right.color) &&
  conditionKey(left.condition) === conditionKey(right.condition)

export const countAvailableAirPodsOffer = (
  product: Product,
  catalog: readonly Product[],
) => {
  if (!isAirPodsProduct(product)) return 0
  // A detail request can be more recent than the catalog snapshot.
  const units = new Map(catalog.map((item) => [item.id, item]))
  units.set(product.id, product)
  let count = 0
  for (const item of units.values()) {
    if (
      item.isPublished &&
      !item.isArchived &&
      item.status === "Disponible" &&
      isSameAirPodsOffer(item, product) &&
      readProductQuantity(item) !== 0
    ) count++
  }
  return count
}

export const formatAirPodsAvailabilityLabel = (quantity: number) => {
  const safeQuantity = clampInventoryQuantity(quantity)
  if (safeQuantity <= 0) return "AGOTADO"
  if (safeQuantity === 1) return "¡Última unidad!"
  if (safeQuantity <= AIRPODS_LOW_STOCK_THRESHOLD)
    return `¡Últimas ${safeQuantity} unidades!`
  return `${safeQuantity} unidades disponibles`
}

export const getAirPodsAvailability = (
  product: Product,
  catalog: readonly Product[] = [product],
): AirPodsAvailability | null => {
  if (!isAirPodsProduct(product)) return null
  const unitCanBeRequested =
    product.isPublished && !product.isArchived && product.status === "Disponible"
  const explicitQuantity = readProductQuantity(product)
  const quantity = !unitCanBeRequested
    ? 0
    : explicitQuantity ?? countAvailableAirPodsOffer(product, catalog)
  const safeQuantity = clampInventoryQuantity(quantity)
  if (safeQuantity <= 0)
    return {
      quantity: 0,
      level: "sold-out",
      label: formatAirPodsAvailabilityLabel(0),
      canRequest: false,
    }
  if (safeQuantity <= AIRPODS_LOW_STOCK_THRESHOLD)
    return {
      quantity: safeQuantity,
      level: "low",
      label: formatAirPodsAvailabilityLabel(safeQuantity),
      canRequest: true,
    }
  return {
    quantity: safeQuantity,
    level: "available",
    label: formatAirPodsAvailabilityLabel(safeQuantity),
    canRequest: true,
  }
}

// Keep the first available physical unit as the link target. Never merge phones.
export function catalogOffers(products: readonly Product[]) {
  const result: Product[] = []
  const priority = { Disponible: 0, Reservado: 1, Vendido: 2 }
  for (const product of products) {
    const index = isAirPodsProduct(product)
      ? result.findIndex((item) => isSameAirPodsOffer(item, product))
      : -1
    if (index < 0) result.push(product)
    else if (priority[product.status] < priority[result[index]!.status]) result[index] = product
  }
  return result
}

export function airPodsInventory(products: readonly Product[]) {
  const offers: Array<{ product: Product; available: number; reserved: number; sold: number }> = []
  for (const product of products) {
    if (!isAirPodsProduct(product) || product.isArchived) continue
    let row = offers.find((item) => isSameAirPodsOffer(item.product, product))
    if (!row) {
      row = { product, available: 0, reserved: 0, sold: 0 }
      offers.push(row)
    }
    if (product.status === "Disponible") row.available++
    if (product.status === "Reservado") row.reserved++
    if (product.status === "Vendido") row.sold++
  }
  return offers
}
