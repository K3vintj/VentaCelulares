import type { Product } from "@/types/models"
import { mxn } from "@/utils/format"
import { effectivePrice } from "@/utils/products"

export function ProductPrice({ product, className, currency = false }: {
  product: Pick<Product, "price" | "salePrice">
  className?: string
  currency?: boolean
}) {
  const onSale = product.salePrice != null
  return (
    <div className="product-price-display">
      <strong className={className}>
        {onSale && <span className="sr-only">Precio de oferta </span>}
        {mxn(effectivePrice(product))}{currency && <> <small>MXN</small></>}
      </strong>
      {onSale && <del><span className="sr-only">Precio regular </span>{mxn(product.price)}</del>}
    </div>
  )
}
