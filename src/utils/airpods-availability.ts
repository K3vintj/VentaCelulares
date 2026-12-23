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
  product: Pick<Product, "availableQuantity" | "quantity" | "stock">,
) => {
  for (const field of QUANTITY_FIELDS) {
    const value = product[field]
    if (typeof value === "number" && Number.isFinite(value))
      return clampInventoryQuantity(value)
  }
  return null
}

export const isSameAirPodsOffer = (
  left: Pick<Product, "deviceType" | "name" | "storage" | "color" | "condition">,
  right: Pick<Product, "deviceType" | "name" | "storage" | "color" | "condition">,
) =>
  isAirPodsProduct(left) &&
  isAirPodsProduct(right) &&
  normalizeKey(left.name) === normalizeKey(right.name) &&
  normalizeKey(left.storage) === normalizeKey(right.storage) &&
  normalizeKey(left.color) === normalizeKey(right.color) &&
  conditionKey(left.condition) === conditionKey(right.condition)

export const countAvailableAirPodsOffer = (
  product: Product,
  catalog: readonly Product[],
) => {
  const pool = catalog.some((item) => item.id === product.id)
    ? catalog
    : [...catalog, product]
  return pool.filter(
    (item) =>
      item.isPublished &&
      !item.isArchived &&
      item.status === "Disponible" &&
      isSameAirPodsOffer(item, product),
  ).length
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
