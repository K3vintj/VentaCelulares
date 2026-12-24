import type { Product } from "../types/models.ts"

// Older units keep their public SKU and act as the first member of their own lot.
export function lotCode(id: string) {
  return id.match(/^([A-Z0-9-]{3,36})-\d{3}$/)?.[1] ?? (/^VC-[A-F0-9]{8}$/.test(id) ? id : null)
}

export function adminProductGroups(products: Product[]) {
  const groups = new Map<string, Product[]>()
  for (const p of products) {
    const prefix = p.deviceType === "airpods" && lotCode(p.id)
    const key = prefix
      ? JSON.stringify([prefix, p.name, p.storage, p.color, p.headphoneOrigin, p.condition,
          p.conditionNote, p.warrantyDays, p.price, p.salePrice])
      : p.id
    const group = groups.get(key)
    if (group) group.push(p)
    else groups.set(key, [p])
  }
  return Array.from(groups.values(), units => units.sort((a, b) => a.id.localeCompare(b.id)))
}

export function airPodsQuantity(deviceType: Product["deviceType"], editing: boolean, input: string) {
  if (editing || deviceType !== "airpods") return 1
  const quantity = Number(input)
  return Number.isInteger(quantity) && quantity >= 1 && quantity <= 100 ? quantity : null
}

type Client = {
  createAirPodsBatch: (product: Product, quantity: number) => Promise<{ codes: string[] }>
  uploadPhoto: (id: string, file: File) => Promise<unknown>
  saveProduct: (product: Product, editing: boolean) => Promise<unknown>
}

export async function createAirPodsBatch(
  product: Product, quantity: number, files: readonly File[], client: Client,
  progress: (done: number) => void,
) {
  if (product.deviceType !== "airpods" || quantity < 2 ||
      airPodsQuantity(product.deviceType, false, String(quantity)) !== quantity)
    throw new Error("Cantidad de AirPods inválida")
  const { codes } = await client.createAirPodsBatch(
    files.length ? { ...product, isPublished: false } : product, quantity,
  )
  // Files live in object storage. Never publish a unit before all its photos have arrived.
  // A failed upload leaves an editable draft, never a second batch.
  if (!files.length) return { codes, incomplete: 0 }
  let done = 0
  for (const id of codes) {
    try {
      for (const file of files) await client.uploadPhoto(id, file)
      if (product.isPublished) await client.saveProduct({ ...product, id }, true)
    } catch {
      return { codes, incomplete: codes.length - done }
    }
    progress(++done)
  }
  return { codes, incomplete: 0 }
}
