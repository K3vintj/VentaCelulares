import { HeadphoneBadge } from "@/components/store/HeadphoneBadge"
import { displayModel, fullModel } from "@/utils/headphones"
import { ConditionBadge, Icon, StatusBadge } from "@/components/ui"
import { AirPodsAvailability } from "@/components/store/AirPodsAvailability"
import { productPath } from "@/config/store-pages"
import { storeHref } from "@/lib/store-navigation"
import type { Product } from "@/types/models"
import { getAirPodsAvailability } from "@/utils/airpods-availability"
import { normalizeCondition } from "@/utils/products"
import { ProductImage } from "@/components/ProductImage"
import { ProductPrice } from "@/components/store/ProductPrice"

export function ProductCard({
  product,
  catalogProducts = [product],
}: {
  product: Product
  catalogProducts?: readonly Product[]
}) {
  const href = storeHref(productPath(product.id))
  const condition = normalizeCondition(product.condition)
  const availability = getAirPodsAvailability(product, catalogProducts)
  const isSoldOut = availability?.level === "sold-out"
  const statusClass =
    product.status === "Disponible"
      ? "is-available"
      : product.status === "Reservado"
        ? "is-reserved"
        : product.status === "Vendido"
          ? "is-sold"
          : ""
  const availabilityClass = availability
    ? availability.level === "sold-out"
      ? "is-sold-out"
      : availability.level === "low"
        ? "is-low-stock"
        : "is-in-stock"
    : ""
  return (
    <article className={`product-card ${statusClass} ${availabilityClass}`.trim()}>
      <a
        className="product-image"
        href={href}
        aria-label={
          availability
            ? `Ver detalles de ${fullModel(product)}. ${availability.label}`
            : `Ver detalles de ${fullModel(product)}`
        }
      >
        <ProductImage src={product.image} kind={product.imageKind} />
        <StatusBadge status={product.status} />
        {product.deviceType === "airpods" && <ConditionBadge condition={condition} />}
        {isSoldOut && (
          <span className="airpods-sold-out-flag">AGOTADO</span>
        )}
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
        {availability && <AirPodsAvailability availability={availability} />}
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
        {isSoldOut && (
          <button
            type="button"
            className="btn btn-secondary product-request-btn"
            disabled
            aria-label={`Solicitud no disponible: ${fullModel(product)} está agotado`}
          >
            Solicitud no disponible
          </button>
        )}
      </div>
    </article>
  )
}
