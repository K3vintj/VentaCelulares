import { HeadphoneBadge } from "@/components/store/HeadphoneBadge"
import { displayModel, fullModel } from "@/utils/headphones"
import { ConditionBadge, Icon, StatusBadge } from "@/components/ui"
import { productPath } from "@/config/store-pages"
import { storeHref } from "@/lib/store-navigation"
import type { Product } from "@/types/models"
import { normalizeCondition } from "@/utils/products"
import { ProductImage } from "@/components/ProductImage"
import { ProductPrice } from "@/components/store/ProductPrice"

export function ProductCard({ product }: { product: Product }) {
  const href = storeHref(productPath(product.id))
  const condition = normalizeCondition(product.condition)
  const statusClass =
    product.status === "Disponible"
      ? "is-available"
      : product.status === "Reservado"
        ? "is-reserved"
        : product.status === "Vendido"
          ? "is-sold"
          : ""
  return (
    <article className={`product-card ${statusClass}`.trim()}>
      <a
        className="product-image"
        href={href}
        aria-label={`Ver detalles de ${fullModel(product)}`}
      >
        <ProductImage src={product.image} kind={product.imageKind} />
        <StatusBadge status={product.status} />
        {product.deviceType === "airpods" && <ConditionBadge condition={condition} />}
        <span className="view-circle" aria-hidden="true">
          <Icon name="arrow" />
        </span>
      </a>
      <div className="product-info">
        <h3>{displayModel(product)}</h3>
        <ProductPrice product={product} className="product-price" />
        <div className="product-labels">
          {product.deviceType === "airpods"
            ? <HeadphoneBadge product={product} compact />
            : <ConditionBadge condition={condition} />}
          {product.conditionNote && <span className="condition-grade">{product.conditionNote}</span>}
        </div>
        <div className="product-meta">
          <span>{product.storage}</span>
          <span>{product.color}</span>
          {(product.deviceType !== "airpods" || product.battery !== "N/D") && <span>Batería {product.battery}</span>}
        </div>
        <a
          href={href}
          aria-label={`Ver detalles de ${fullModel(product)}`}
          className="btn btn-secondary product-details-btn"
        >
          Ver detalles
          <Icon name="chevron" />
        </a>
      </div>
    </article>
  )
}
