import type { Product } from "@/types/models"
import { originLabel } from "@/utils/headphones"

export function HeadphoneBadge({ product, detail = false }: { product: Product; detail?: boolean }) {
  const label = originLabel(product)
  if (!label) return null
  return <div className="headphone-type">
    <span className={product.headphoneOrigin === "original" ? "is-original" : ""}>{label}</span>
    {product.headphoneOrigin === "replica" && <p>No es un producto original de Apple.{detail && " La imagen es ilustrativa. El sonido, la batería y las funciones pueden variar respecto al original."}</p>}
    {!product.headphoneOrigin && <p>Consulta con la tienda si esta unidad es original o réplica antes de pedirla.</p>}
  </div>
}
