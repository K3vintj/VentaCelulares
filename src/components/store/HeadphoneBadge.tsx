import type { Product } from "@/types/models"
import { originLabel } from "@/utils/headphones"

export function HeadphoneBadge({ product, detail = false, compact = false }: {
  product: Product
  detail?: boolean
  compact?: boolean
}) {
  const label = originLabel(product)
  if (!label) return null
  return <div className="headphone-type">
    <span className={product.headphoneOrigin === "original" ? "is-original" : ""}>{label}</span>
    {detail && product.headphoneOrigin === "replica" && product.techInfoVerified && product.sameFunctionsVerified && (
      <p>La tienda confirma que esta unidad cuenta con todas las funciones de los {product.name} originales.</p>
    )}
    {!compact && !product.headphoneOrigin && <p>Consulta con la tienda si esta unidad es de Apple o de terceros antes de pedirla.</p>}
  </div>
}
