import type { InstagramFeedResponse } from "@/types/instagram"
import type { FinancialSale, SaleChange, Admin, AirPodsModel, AuditQuery, AuditResponse, BusinessConfig, DashboardData, Delivery, LibraryModel, Order, OrderConfirmation, Product, ReservationInput, Status, } from "@/types/models"

const base = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "")
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public fields?: Record<string, string[]>,
  ) {
    super(message)
  }
}
export async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  // Siteverify can take two 4 s attempts before the 18 s upstream timeout.
  const verifiedPost = options.method === "POST" && (path === "/auth/login" || path === "/orders")
  const timeout = options.body instanceof Blob ? 60000 : verifiedPost ? 30000 : 20000
  let response: Response
  try {
    response = await fetch(`${base}${path}`, {
      ...options,
      signal:
        options.signal ||
        AbortSignal.timeout(timeout),
      credentials: "include",
      headers: {
        "X-Requested-With": "VentaCelulares",
        ...(options.body && !(options.body instanceof Blob)
          ? { "Content-Type": "application/json" }
          : {}),
        ...options.headers,
      },
    })
  } catch {
    throw new ApiError(
      "No se pudo conectar con el servidor. Revisa tu conexión e intenta de nuevo.",
      0,
    )
  }
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (
      response.status === 401 &&
      path !== "/auth/me" &&
      path !== "/auth/login"
    )
      window.dispatchEvent(new Event("vc:unauthorized"))
    throw new ApiError(
      body.error || "No se pudo completar la operación",
      response.status,
      body.fields,
    )
  }
  return body as T
}
const json = (method: string, body?: unknown): RequestInit => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
})
const productBody = (p: Product) => ({
  ...p,
  sku: p.id,
  biometric:
    p.biometric === "Face ID"
      ? "FACE_ID"
      : p.biometric === "Touch ID"
        ? "TOUCH_ID"
        : "NO_APLICA",
})
export const api = {
  gallery: () => request<{ photos: { id: string; url: string }[]; limit: number }>("/gallery"),
  addReference: (photo: Blob) => request<{ id: string }>("/admin/gallery", {
    method: "POST", headers: { "Content-Type": photo.type }, body: photo,
  }),
  removeReference: (id: string) => request(`/admin/gallery/${encodeURIComponent(id)}`, json("DELETE")),
  productLibrary: () => request<{ models: LibraryModel[]; airPods?: AirPodsModel[] }>("/product-library"),
  reserveProduct: (body: ReservationInput, key: string) => request<{ order: Order }>("/admin/reservations", {
    ...json("POST", body), headers: { "Idempotency-Key": key },
  }),
  products: async (admin = false) => {
    if (admin) return request<{ products: Product[] }>("/admin/products")
    type Page = { products: Product[]; total: number }
    const { products, total } = await request<Page>("/products")
    // An older available unit can be on a later page after many sales.
    if (products.length >= total || !products.length) return { products }
    const items = new Map(products.map((p) => [p.id, p]))
    for (let page = 2; page <= Math.ceil(total / products.length); page++) {
      const next = await request<Page>(`/products?page=${page}&limit=${products.length}`)
      if (!next.products.length) break
      for (const product of next.products) items.set(product.id, product)
    }
    return { products: Array.from(items.values()) }
  },
  product: (id: string) => request<{ product: Product }>(`/products/${encodeURIComponent(id)}`),
  login: (email: string, password: string, token: string) =>
    request<{ admin: Admin }>("/auth/login", { ...json("POST", { email, password }), headers: { "X-Turnstile-Token": token } }),
  me: () => request<{ admin: Admin }>("/auth/me"),
  logout: () => request<{ ok: true }>("/auth/logout", json("POST")),
  changePassword: (currentPassword: string, newPassword: string) =>
    request("/auth/password", json("POST", { currentPassword, newPassword })),
  createOrder: (body: unknown, key: string, token: string) =>
    request<OrderConfirmation>("/orders", {
      ...json("POST", body),
      headers: { "Idempotency-Key": key, "X-Turnstile-Token": token },
    }),
  manageAirPodsBatch: (units: Product[], price: number, salePrice: number | null, quantity?: number) => {
    const available = units.filter(p => p.status === "Disponible")
    const source = available[0] ?? units[0]
    return request<{ changed: number }>("/admin/products/airpods-batch", json("PATCH", {
      sku: source.id, available: available.map(p => p.id), expectedPrice: source.price,
      expectedSalePrice: source.salePrice ?? null, operation: quantity ? "restock" : "pricing",
      price, salePrice, quantity,
    }))
  },
  createAirPodsBatch: (product: Product, quantity: number) =>
    request<{ codes: string[] }>("/admin/products/airpods-batch",
      json("POST", { ...productBody(product), quantity })),
  saveProduct: (p: Product, editing: boolean) =>
    request<{ product: Product }>(
      `/admin/products${editing ? `/${encodeURIComponent(p.id)}` : ""}`,
      json(editing ? "PUT" : "POST", productBody(p)),
    ),
  archiveProduct: (id: string) =>
    request(`/admin/products/${encodeURIComponent(id)}`, json("DELETE")),
  productDiscount: (product: Product, salePrice: number | null) =>
    request<{ price: number; salePrice: number | null }>(
      `/admin/products/${encodeURIComponent(product.id)}/discount`,
      json("PATCH", { salePrice, expectedPrice: product.price, expectedSalePrice: product.salePrice ?? null }),
    ),
  productStatus: (id: string, status: Status, expectedStatus: Status) =>
    request<{ product: Product }>(
      `/admin/products/${encodeURIComponent(id)}/status`,
      json("PATCH", { status, expectedStatus }),
    ),
  uploadPhoto: (id: string, file: File) =>
    request(`/admin/products/${encodeURIComponent(id)}/photos`, {
      method: "POST",
      headers: { "Content-Type": file.type },
      body: file,
    }),
  deletePhoto: (id: string, photoId: string) =>
    request(
      `/admin/products/${encodeURIComponent(id)}/photos/${photoId}`,
      json("DELETE"),
    ),
  orderPhotos: (id: string, photoIds: string[]) =>
    request(
      `/admin/products/${encodeURIComponent(id)}/photos`,
      json("PUT", { photoIds }),
    ),
  orders: (query: { page?: number; limit?: number; productId?: string; q?: string; status?: string; deliveryStatus?: string; from?: string; to?: string } = {}) => request<{ orders: Order[]; page: number; pages: number; total: number; limit: number; summary: { pending: number; confirmed: number } }>(`/admin/orders?${new URLSearchParams(Object.entries(query).map(([key, value]) => [key, String(value)]))}`),
  orderStatus: (id: string, status: string) =>
    request(`/admin/orders/${id}`, json("PATCH", { status })),
  saveDelivery: (id: string, delivery: Omit<Delivery, "id">) =>
    request(`/admin/orders/${id}/delivery`, json("PUT", delivery)),
  sales: () => request<{ sales: FinancialSale[] }>("/admin/sales"),
  finance: () => request<{ sales: FinancialSale[] }>("/admin/finance"),
  adjustSale: (body: SaleChange) => request("/admin/finance", json("PATCH", body)),
  createSale: (body: {
    unitCost?: number | null
    productId: string
    orderId?: string
    finalPrice: number
    paymentMethod: string
  }) => request("/admin/sales", json("POST", body)),
  dashboard: () => request<DashboardData>("/admin/dashboard"),
  audit: (query: AuditQuery = {}) => {
    const search = new URLSearchParams(Object.entries(query).filter(([, value]) => value !== undefined && value !== "").map(([key, value]) => [key, String(value)]))
    return request<AuditResponse>(`/admin/audit?${search}`)
  },
  config: () => request<{ config: BusinessConfig }>("/config"),
  saveConfig: (config: BusinessConfig) =>
    request<{ config: BusinessConfig }>("/admin/config", json("PUT", config)),
  /** Feed público de Instagram. El backend debe exponer GET /instagram/feed. */
  instagramFeed: () => request<InstagramFeedResponse>("/instagram/feed"),
}
