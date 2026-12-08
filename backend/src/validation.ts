import { z } from "zod";
import { getAirPodsModel } from "./catalog/airpods.js";
import { normalize, resolveReference } from "./catalog/references.js";
const referenceIsAvailable = (id: string) => Boolean(resolveReference(id));
export const statusSchema = z.enum(["Disponible", "Reservado", "Vendido"]);
const text = z.string().trim().max(2000);
const pesoAmount = z.number().int().min(1).max(10_000_000);
export const discountSchema = z.object({
  salePrice: pesoAmount.nullable(),
  expectedPrice: pesoAmount,
  expectedSalePrice: pesoAmount.nullable(),
});
export const productSchema = z.object({
  sku: z.string().trim().min(3).max(40).regex(/^[A-Z0-9-]+$/),
  name: text.min(2), storage: text.min(1), color: text.min(1),
  battery: z.string(),
  price: pesoAmount,
  salePrice: pesoAmount.nullish(),
  condition: z.enum(["nuevo", "seminuevo", "usado"]), conditionNote: text.nullish(),
  warrantyDays: z.number().int().min(1).max(3650),
  physicalCondition: text.min(1), screenCondition: text.min(1), cameraStatus: text.min(1),
  biometric: z.enum(["FACE_ID", "TOUCH_ID", "NO_APLICA"]), unlockStatus: text.min(1),
  repairHistory: text.min(1), accessories: text, observations: text, description: text.min(1),
  verifiedNotRefurbished: z.boolean(), verifiedNoReplacedParts: z.boolean(), techInfoVerified: z.boolean(),
  isPublished: z.boolean(),
  referenceVariantId: z.string().max(120).nullable().optional(),
}).superRefine((value, ctx) => {
  if (value.salePrice != null && value.salePrice >= value.price) {
    ctx.addIssue({ code: "custom", path: ["salePrice"], message: "El precio de oferta debe ser menor que el precio regular" });
  }
  const airPods = getAirPodsModel(value.name);
  if (!/^(100|[0-9]{1,2})%$/.test(value.battery) && !(airPods && value.battery === "N/D")) {
    ctx.addIssue({ code: "custom", path: ["battery"], message: "Indica un porcentaje de batería entre 0 y 100" });
  }
  if (airPods) {
    if (!airPods.cases.some((chargingCase) => chargingCase === value.storage)) ctx.addIssue({ code: "custom", path: ["storage"], message: "Selecciona un estuche de carga compatible con el modelo" });
    if (value.color !== "Blanco") ctx.addIssue({ code: "custom", path: ["color"], message: "Selecciona el color Blanco" });
    if (value.referenceVariantId) ctx.addIssue({ code: "custom", path: ["referenceVariantId"], message: "Agrega fotografías reales de los AirPods" });
  }
  if (value.referenceVariantId) {
    const reference = resolveReference(value.referenceVariantId);
    if (!reference || !referenceIsAvailable(value.referenceVariantId)) ctx.addIssue({ code: "custom", path: ["referenceVariantId"], message: "Selecciona una imagen de biblioteca disponible" });
    else {
      if (normalize(reference.model.name) !== normalize(value.name) || normalize(reference.color.name) !== normalize(value.color)) ctx.addIssue({ code: "custom", path: ["referenceVariantId"], message: "La imagen debe coincidir con el modelo y su color" });
      if (!reference.model.storage.includes(value.storage)) ctx.addIssue({ code: "custom", path: ["storage"], message: "Esta capacidad no corresponde al modelo seleccionado" });
    }
  }
  if (value.isPublished && !(value.verifiedNotRefurbished && value.verifiedNoReplacedParts && value.techInfoVerified)) {
    ctx.addIssue({ code: "custom", path: ["isPublished"], message: "Completa las verificaciones comerciales y técnicas antes de publicar" });
  }
});
export const orderSchema = z.object({
  productId: z.string().min(1).max(80), customerName: text.min(2).max(120),
  customerPhone: z.string().trim().regex(/^\+?[\d\s()-]{10,25}$/).transform((v) => v.replace(/[^\d+]/g, "")),
  consentAccepted: z.literal(true), deliveryMode: z.enum(["local", "envio"]),
  shippingDestination: text.max(600).optional(),
}).refine((v) => v.deliveryMode !== "envio" || (v.shippingDestination?.length || 0) >= 8, { path: ["shippingDestination"], message: "Indica el destino del envío" });
export const deliverySchema = z.object({
  mode: z.enum(["local", "envio"]), destination: text.max(600).nullable().default(null),
  carrier: text.max(120).nullable().default(null), trackingNumber: text.max(120).nullable().default(null),
  status: z.enum(["pendiente", "en_ruta", "entregado", "incidencia"]), notes: text.nullable().default(null),
}).refine((v) => v.mode !== "envio" || (v.destination?.length || 0) >= 8, { message: "Indica el destino del envío" });

export const configSchema = z.object({
  businessName: z.string().trim().min(2).max(120),
  whatsapp: z.string().regex(/^\d{10,15}$/),
  warrantyDays: z.number().int().min(1).max(3650),
  noticesJson: z.array(z.object({ id: z.string().min(1).max(50), title: z.string().min(1).max(180), text: z.string().min(1).max(2000), icon: z.string().max(40).default("info"), featured: z.boolean().default(false), positive: z.boolean().default(true) })).max(12),
});

const base = {
  productId: z.string().min(1).max(80),
  expectedStatus: z.enum(["Disponible", "Reservado"]),
};
export const reservationSchema = z.union([
  z.object({ ...base, orderId: z.string().min(1).max(80) }),
  z.object({ ...base,
    customerName: orderSchema.shape.customerName,
    customerPhone: orderSchema.shape.customerPhone,
    deliveryMode: orderSchema.shape.deliveryMode,
    shippingDestination: orderSchema.shape.shippingDestination,
  }).refine((v) => v.deliveryMode !== "envio" || (v.shippingDestination?.length || 0) >= 8,
    { path: ["shippingDestination"], message: "Indica el destino del envío" }),
]);
