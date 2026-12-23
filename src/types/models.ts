export type Status = "Disponible" | "Reservado" | "Vendido"
export type DeviceCondition = "nuevo" | "seminuevo" | "usado"
export type BiometricOption = "Face ID" | "Touch ID" | "No aplica"
export type DeviceType = "iphone" | "airpods"
export type AirPodsModel = {
  name: string
  cases: string[]
  variants?: { id: string; chargingCase: string; imageUrl: string }[]
}
export type LibraryColor = { id: string; name: string; hex: string; index: number; imageUrl: string }
export type LibraryModel = {
  id: string
  name: string
  generation: number
  displayInches: number
  cameraCount: number
  cameraLayout: string
  material: string
  storage: string[]
  colors: LibraryColor[]
  image: { url: string; columns: number; rows: number }
  sourceUrl: string
  verifiedOn: string
  available: boolean
}
export type ProductPhoto = {
  id: string
  url: string
  storageKey: string
  sortOrder: number
  kind?: "reference" | "unit"
}
export type Product = {
  id: string
  dbId?: string
  name: string
  sameFunctionsVerified?: boolean
  headphoneOrigin?: "original" | "replica" | null
  deviceType?: DeviceType
  storage: string
  color: string
  referenceVariantId?: string | null
  imageKind?: "reference" | "unit"
  battery: string
  price: number
  salePrice?: number | null
  status: Status
  condition: DeviceCondition
  conditionNote?: string | null
  warrantyDays: number
  physicalCondition: string
  screenCondition: string
  cameraStatus: string
  biometric: BiometricOption
  unlockStatus: string
  repairHistory: string
  accessories: string
  observations: string
  image: string
  description: string
  verifiedNotRefurbished: boolean
  verifiedNoReplacedParts: boolean
  techInfoVerified: boolean
  isPublished: boolean
  isArchived?: boolean
  /** Campos opcionales si la API llega a exponer existencias. Hoy el inventario es por unidad. */
  stock?: number | null
  quantity?: number | null
  availableQuantity?: number | null
  photos?: ProductPhoto[]
  createdAt?: string
  updatedAt?: string
  linkedOrder?: Pick<Order, "id" | "folio" | "customerName" | "customerPhone" | "status"> | null
}
export type ReservationInput = {
  productId: string
  expectedStatus: "Disponible" | "Reservado"
} & ({ orderId: string } | {
  customerName: string
  customerPhone: string
  deliveryMode: "local" | "envio"
  shippingDestination?: string
})
export type Admin = { id: string; name: string; email: string }
export type OrderStatus = "pendiente" | "confirmada" | "completada" | "cancelada"
export type Delivery = {
  id: string
  mode: "local" | "envio"
  destination: string | null
  carrier: string | null
  trackingNumber: string | null
  status: "pendiente" | "en_ruta" | "entregado" | "incidencia"
  notes: string | null
}
export type Sale = {
  id: string
  productId: string
  orderId: string | null
  finalPrice: number
  paymentMethod: string
  soldAt: string
  product?: Product & { sku: string }
  order?: Order | null
}
export type FinancialSale = Omit<Sale,"order"|"product"> & {
  unitCost: number | null
  revision: number
  product: { sku: string; name: string }
  order: { folio: string | null } | null
  voidedAt?: string
  reason?: string
}
export type SaleChange = Pick<FinancialSale,"id"|"revision"> & { reason: string } & (
  | { op:"void"; recovered:boolean }
  | ({ op:"correct" } & Pick<FinancialSale,"unitCost"|"finalPrice"|"paymentMethod"|"soldAt">)
)
export type Order = {
  id: string
  folio: string
  productId: string
  productNameSnapshot: string
  priceSnapshot: number
  customerName: string
  customerPhone: string
  deliveryMode: "local" | "envio"
  shippingDestination: string | null
  status: OrderStatus
  createdAt: string
  product?: Product & { sku: string }
  sale?: Sale | null
  delivery?: Delivery | null
}
export type OrderConfirmation = {
  order: Pick<Order, "id" | "folio" | "customerName" | "productNameSnapshot" | "priceSnapshot" | "deliveryMode" | "status">
  whatsappUrl: string
}
export type BusinessConfig = {
  businessName: string
  whatsapp: string
  warrantyDays: number
  noticesJson: {
    id: string
    title: string
    text: string
    icon?: string
    featured?: boolean
    positive?: boolean
  }[]
}
export type DashboardData = {
  revenue: number
  salesCount: number
  monthRevenue: number
  monthSalesCount: number
  pendingOrders: number
  inventory: {
    total: number
    available: number
    reserved: number
    sold: number
    archived: number
  }
  months: { label: string; revenue: number }[]
  recentOrders: Order[]
}

export type AuditEntry = {
  id: string
  action: string
  entityType: string
  entityId: string
  createdAt: string
  details: unknown
  admin: Admin
}
export type AuditQuery = {
  page?: number
  limit?: number
  action?: string
  entityType?: string
  entityId?: string
  from?: string
  to?: string
}
export type AuditResponse = { logs: AuditEntry[]; page: number; limit: number; total: number; pages: number }
