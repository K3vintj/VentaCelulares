import { useTurnstile } from "@/components/Turnstile"
import { HeadphoneBadge } from "@/components/store/HeadphoneBadge"
import { displayModel, fullModel } from "@/utils/headphones"
import type { Navigation } from "@/components/store/FlowLayout"
import { Brand, FooterLinks } from "@/components/store/FlowLayout"
import { Button, Field } from "@/components/ui"
import { useData } from "@/hooks/useData"
import { canRequest } from "@/utils/availability"
import { api, ApiError } from "@/services/api"
import type { OrderConfirmation, Product } from "@/types/models"
import type { FormEvent } from "react"
import { useCallback, useEffect, useRef, useState } from "react"
import { errorMessage } from "@/utils/errors"
import { LegalLink } from "@/components/legal/LegalLink"
import { ProductImage } from "@/components/ProductImage"
import { ProductPrice } from "@/components/store/ProductPrice"
import { AirPodsAvailability } from "@/components/store/AirPodsAvailability"
import { getAirPodsAvailability } from "@/utils/airpods-availability"

type CheckoutProps = Navigation & {
  product: Product
  products?: Product[]
  onBack: () => void
  onComplete: (data: OrderConfirmation) => void
}

export function Checkout({ product: selected, products = [selected], onInventoryChange, ...props }: CheckoutProps & {
  onInventoryChange: () => void
}) {
  const load = useCallback(() => api.product(selected.id), [selected.id])
  const { data, loading, error, reload } = useData(load)
  const [unavailable, setUnavailable] = useState(false)
  const product = data?.product
  const stale = unavailable || (product && product.status !== selected.status)
  const airPodsAvailability = product ? getAirPodsAvailability(product, products) : null
  const airPodsBlocked = Boolean(airPodsAvailability && !airPodsAvailability.canRequest)
  useEffect(() => {
    if (stale) onInventoryChange()
  }, [stale, onInventoryChange])
  if (loading || error || unavailable || !product || !canRequest(product) || airPodsBlocked) {
    return (
      <main id="main-content" tabIndex={-1} className="catalog page-enter">
        <div className="empty-state" role="status">
          {loading ? <p>Verificando disponibilidad…</p> : <>
            <h1>{error || (airPodsBlocked ? "Este AirPod está agotado" : "Este equipo ya no acepta solicitudes")}</h1>
            {error && <Button onClick={() => void reload()}>Reintentar</Button>}
            <Button onClick={props.onOpenCatalog}>Volver al catálogo</Button>
          </>}
        </div>
      </main>
    )
  }
  return <CheckoutForm {...props} product={product} products={products} onUnavailable={() => setUnavailable(true)} />
}

function CheckoutForm({
  product,
  products = [product],
  onBack,
  onComplete,
  onUnavailable,
  ...navigation
}: CheckoutProps & {
  onUnavailable: () => void
}) {
  const [mode, setMode] = useState<"local" | "envio">("local")
  const challenge = useTurnstile("order")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const attempt = useRef<{ key: string; body: string } | null>(null)
  const inFlight = useRef(false)
  const availability = getAirPodsAvailability(product, products)
  const canRequestAirPods = availability ? availability.canRequest : true
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!challenge.ready || inFlight.current || !canRequest(product) || !canRequestAirPods) return
    const data = new FormData(event.currentTarget)
    const body = {
      productId: product.dbId || product.id,
      customerName: String(data.get("name")),
      customerPhone: String(data.get("phone")),
      consentAccepted: data.get("consent") === "on",
      deliveryMode: mode,
      ...(mode === "envio"
        ? { shippingDestination: String(data.get("destination")) }
        : {}),
    }
    const fingerprint = JSON.stringify(body)
    if (!attempt.current || attempt.current.body !== fingerprint)
      attempt.current = { key: crypto.randomUUID(), body: fingerprint }
    inFlight.current = true
    setBusy(true)
    setError("")
    try {
      onComplete(await api.createOrder(body, attempt.current.key, challenge.token))
    } catch (e) {
      challenge.reset()
      if (e instanceof ApiError && (e.status === 404 || e.status === 409)) {
        // A conflict can also refer to the idempotency key. Check the unit again.
        const current = await api.product(product.id).catch((failure) =>
          failure instanceof ApiError && failure.status === 404 ? null : undefined,
        )
        if (current === null || (current && !canRequest(current.product))) {
          onUnavailable()
          return
        }
      }
      setError(
        e instanceof ApiError && e.fields
          ? `${e.message}. ${Object.values(e.fields).flat().join(". ")}`
          : errorMessage(e),
      )
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }
  return (
    <main id="main-content" tabIndex={-1} className="checkout page-enter">
      <nav className="simple-nav">
        <button className="text-link" onClick={onBack}>
          ← Volver
        </button>
        <Brand onClick={navigation.onOpenCatalog} />
      </nav>
      <section className="checkout-layout">
        <div className="checkout-intro">
          <span className="eyebrow">Solicitud de compra</span>
          <h1>Estás a un paso.</h1>
          <p>
            Déjanos tus datos para confirmar disponibilidad y coordinar la
            entrega.
          </p>
          <div className="mini-product">
            <ProductImage src={product.image} kind={product.imageKind} alt={fullModel(product)} />
            <div>
              <span>{product.id}</span>
              <h3>{displayModel(product)}</h3>
            <HeadphoneBadge product={product}  />
              <p>
                {product.storage} · {product.color}
              </p>
              <ProductPrice product={product} />
              {availability && <AirPodsAvailability availability={availability} />}
            </div>
          </div>
          <div className="request-note">
            <p>
              El precio es de referencia. Enviar esta solicitud no cobra ni
              reserva el equipo automáticamente. La disponibilidad y el costo de
              entrega se confirman con el negocio.
            </p>
          </div>
        </div>
        <form className="checkout-form" onSubmit={submit}>
          <div className="form-heading">
            <span>01</span>
            <div>
              <h2>Datos de contacto</h2>
              <p>Campos con * obligatorios.</p>
            </div>
          </div>
          <div className="form-grid">
            <Field label="Nombre completo *">
              <input
                name="name"
                autoComplete="name"
                required
                minLength={2}
                maxLength={120}
              />
            </Field>
            <Field label="Teléfono / WhatsApp *">
              <input
                name="phone"
                type="tel"
                autoComplete="tel"
                required
                minLength={10}
                maxLength={25}
              />
            </Field>
            <Field label="Método de entrega *">
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as typeof mode)}
              >
                <option value="local">Entrega local</option>
                <option value="envio">Envío</option>
              </select>
            </Field>
          </div>
          {mode === "envio" && (
            <Field label="Destino del envío *">
              <textarea
                name="destination"
                autoComplete="street-address"
                required
                minLength={8}
                maxLength={600}
                rows={3}
                placeholder="Dirección, ciudad, estado y código postal"
              />
            </Field>
          )}
          <div className="checkout-privacy-note">
            <p>Usaremos tu nombre, teléfono y, si corresponde, destino para atender esta solicitud y coordinar la entrega. <LegalLink document="privacy" className="text-link">Consultar aviso de privacidad</LegalLink>.</p>
            <label className="check-row">
              <input name="consent" type="checkbox" required />
              <span>He leído la información de privacidad y autorizo el uso de mis datos para atender esta solicitud. Entiendo que está sujeta a confirmación.</span>
            </label>
            <button className="text-link" type="button" onClick={navigation.onOpenNotices}>Consultar condiciones comerciales</button>
          </div>
          {challenge.widget}
          {error && (
            <p role="alert" className="form-banner-error">
              {error}
            </p>
          )}
          {availability && !canRequestAirPods && (
            <p role="alert" className="form-banner-error">
              Este AirPod está agotado. La solicitud de compra no está disponible.
            </p>
          )}
          <button className="btn btn-gold wide" disabled={busy || !challenge.ready || !canRequestAirPods} type="submit">
            {busy ? "Guardando solicitud…" : canRequestAirPods ? "Enviar solicitud" : "AGOTADO"}
          </button>
        </form>
      </section>
      <FooterLinks {...navigation} />
    </main>
  )
}
