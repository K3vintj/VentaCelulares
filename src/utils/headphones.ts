import type { Product } from "../types/models"

type Unit = Pick<Product, "name" | "deviceType" | "headphoneOrigin">

export function originLabel(product: Unit) {
  if (product.deviceType !== "airpods") return ""
  if (product.headphoneOrigin === "original") return "Original Apple"
  if (product.headphoneOrigin === "replica") return "Réplica 1:1"
  return "Origen por confirmar"
}

export function displayModel(product: Unit) {
  return product.deviceType === "airpods" && product.headphoneOrigin !== "original"
    ? "Audífonos tipo " + product.name
    : product.name
}

export function fullModel(product: Unit) {
  return [displayModel(product), originLabel(product)].filter(Boolean).join(" · ")
}
