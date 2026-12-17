import type { Product, Status } from "@/types/models"

type Availability = Pick<Product, "status" | "isPublished" | "isArchived">

export const canRequest = (product: Availability) =>
  product.isPublished && !product.isArchived && product.status === "Disponible"

const priority: Record<Status, number> = { Disponible: 0, Reservado: 1, Vendido: 2 }

export const effectivePrice = (product: Pick<Product, "price" | "salePrice">) =>
  product.salePrice ?? product.price

export function catalogOrder(sort: string) {
  const direction = sort === "Menor precio" ? 1 : sort === "Mayor precio" ? -1 : 0
  // Stable sort keeps the API's newest-first order within each group and on ties.
  return (a: Product, b: Product) =>
    priority[a.status] - priority[b.status] || direction * (effectivePrice(a) - effectivePrice(b))
}
