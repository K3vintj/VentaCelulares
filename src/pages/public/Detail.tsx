import { HeadphoneBadge } from "@/components/store/HeadphoneBadge"
import { displayModel, fullModel } from "@/utils/headphones"
import { AirPodsAvailability } from "@/components/store/AirPodsAvailability"
import { ProductCard } from "@/components/store/ProductCard"
import { CustomerGallery } from "@/components/store/CustomerGallery"
import { ProductPrice } from "@/components/store/ProductPrice"
import { StoreFooter } from "@/components/store/StoreFooter"
import { StoreHeader } from "@/components/store/StoreHeader"
import { Button, ConditionBadge, Icon, StatusBadge } from "@/components/ui"
import { commercialConfig, getProductWarrantyText, openWhatsApp } from "@/config/commercial"
import type { Product } from "@/types/models"
import { catalogOffers, isSameAirPodsOffer, getAirPodsAvailability } from "@/utils/airpods-availability"
import { getConditionLabel, normalizeCondition } from "@/utils/products"
import { canRequest } from "@/utils/availability"
import { useState } from "react"
import { ProductImage } from "@/components/ProductImage"

export function Detail({
  product,
  products,
  onBack,
  onBuy,
  onOpenNotices,
  onOpenContact,
}: {
  product: Product
  products: Product[]
  onBack: () => void
  onBuy: () => void
  onOpenNotices: () => void
  onOpenContact: () => void
}) {
  const [photo, setPhoto] = useState(0)
  const availability = getAirPodsAvailability(product, products)
  const available = canRequest(product) && (availability ? availability.canRequest : true)
  const related = catalogOffers(products.filter((p) =>
    p.id !== product.id && canRequest(p) && !isSameAirPodsOffer(p, product),
  )).slice(0, 3)
  const productPhotos = product.photos?.length
    ? product.photos
    : [{ id: "cover", url: product.image, kind: product.imageKind }]
  const currentPhoto = productPhotos[photo] || productPhotos[0]!
  const condition = normalizeCondition(product.condition)
  const isAirPods = product.deviceType === "airpods"
  const conditionDisplay = product.conditionNote
    ? `${getConditionLabel(condition)} · ${product.conditionNote}`
    : getConditionLabel(condition)
  const batteryLabel = product.techInfoVerified
    ? product.battery
    : `${product.battery} · No verificada`
  const specs = [
    [isAirPods ? "Estuche de carga" : "Capacidad", product.storage],
    ["Color", product.color],
    ...(!isAirPods || product.battery !== "N/D" ? [["Salud de batería", batteryLabel]] : []),
    ["Condición comercial", conditionDisplay],
    ["Estado físico", product.physicalCondition || "No indicado"],
    ...(isAirPods
      ? [["Audio y micrófonos", product.cameraStatus || "No indicado"]]
      : [
          [
            "Estado de pantalla",
            product.techInfoVerified
              ? product.screenCondition || "No indicado"
              : `${product.screenCondition || "No indicado"} · No verificado`,
          ],
          [
            "Cámaras",
            product.techInfoVerified
              ? product.cameraStatus || "No indicado"
              : `${product.cameraStatus || "No indicado"} · No verificado`,
          ],
          ["Face ID / Touch ID", product.biometric],
          ["Liberación", product.unlockStatus || "No indicado"],
          ["Liberación (política)", commercialConfig.policies.unlockedText],
        ]),
    ["Reparaciones / piezas", product.repairHistory || "No indicado"],
    ["Accesorios", product.accessories || "No indicado"],
    ["Garantía comercial", getProductWarrantyText(product.warrantyDays)],
  ]
  return (
    <main id="main-content" tabIndex={-1} className="detail page-enter">
      <StoreHeader
        goCatalog={onBack}
        goContact={onOpenContact}
        goNotices={onOpenNotices}
      />
      <div className="breadcrumb">
        <button onClick={onBack}>Catálogo</button>
        <Icon name="chevron" size={14} />
        <span>{fullModel(product)}</span>
      </div>
      <section className="detail-layout">
        <div className="gallery">
          <div className="main-photo">
            <ProductImage
              key={photo}
              src={currentPhoto.url}
              kind={currentPhoto.kind}
              alt={`${fullModel(product)}, vista ${photo + 1}`}
              loading="eager"
            />
            <span className="photo-caption">{currentPhoto.kind === "reference" ? "Imagen de referencia del modelo y color" : "Fotografía del equipo"}</span>
          </div>
          <div className="thumbnails" role="group" aria-label="Vistas del producto">
            {productPhotos.map((img, i) => (
              <button
                type="button"
                key={img.id}
                className={photo === i ? "active" : ""}
                aria-label={`Vista ${i + 1} de ${productPhotos.length}`}
                aria-pressed={photo === i}
                onClick={() => setPhoto(i)}
              >
                <ProductImage src={img.url} kind={img.kind} />
              </button>
            ))}
          </div>
        </div>
        <div className="detail-copy">
          <div className="detail-title">
            <div className="detail-badges">
              <StatusBadge status={product.status} />
              <ConditionBadge condition={condition} />
            </div>
            <span className="sku">{product.id}</span>
            <h1>{displayModel(product)}</h1>
            <HeadphoneBadge product={product} detail />
            <p>{conditionDisplay}</p>
            <ProductPrice product={product} currency />
            {availability && <AirPodsAvailability availability={availability} />}
          </div>
          <p className="detail-description">{product.description}</p>
          {!product.techInfoVerified && (
            <div className="request-note detail-unverified">
              <Icon name="info" size={18} />
              <p>
                Parte de la información técnica de este equipo está marcada como
                no verificada.
              </p>
            </div>
          )}
          {product.observations && (
            <p className="detail-observations">
              <span>Observaciones</span>
              {product.observations}
            </p>
          )}
          <div className="spec-grid">
            {specs.map(([key, value]) => (
              <div key={key}>
                <span>{key}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          {available ? (
            <div className="detail-actions">
              <Button variant="gold" onClick={onBuy}>Comprar ahora</Button>
              {commercialConfig.contact.whatsapp && (
                <Button
                  variant="whatsapp"
                  icon="phone"
                  onClick={() => openWhatsApp(`Hola, me interesa ${fullModel(product)} (${product.id}).`)}
                >
                  Consultar por WhatsApp
                </Button>
              )}
            </div>
          ) : (
            <div className="detail-actions">
              {availability?.level === "sold-out" && (
                <Button variant="gold" disabled>AGOTADO</Button>
              )}
              <Button variant="secondary" icon="arrow" onClick={onBack}>Volver al catálogo</Button>
            </div>
          )}
          <div className="request-note">
            <Icon name="info" size={18} />
            <p>{available
              ? "Enviar una solicitud no procesa un pago ni garantiza una reserva. Confirmaremos la disponibilidad contigo."
              : availability?.level === "sold-out"
                ? "Este AirPod está agotado y no acepta solicitudes."
                : product.status === "Vendido"
                  ? "Este equipo ya se vendió y no acepta solicitudes."
                  : "Este equipo está reservado y no acepta nuevas solicitudes."}</p>
          </div>
        </div>
      </section>
      {related.length > 0 && <section className="related">
        <div className="related-heading">
          <div>
            <span className="eyebrow">También podrían gustarte</span>
            <h2>Otros equipos disponibles</h2>
          </div>
          <Button variant="ghost" icon="arrow" onClick={onBack}>
            Ver catálogo
          </Button>
        </div>
        <div className="product-grid">
          {related.map((p) => <ProductCard product={p} key={p.id} catalogProducts={products} />)}
        </div>
      </section>}
      {!isAirPods && <CustomerGallery />}
      <StoreFooter
        onOpenNotices={onOpenNotices}
        onOpenContact={onOpenContact}
        onOpenCatalog={onBack}
      />
    </main>
  )
}
