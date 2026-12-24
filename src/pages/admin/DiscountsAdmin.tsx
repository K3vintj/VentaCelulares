import { ProductImage } from "@/components/ProductImage"
import { Button, Field, Icon, PageTitle, StatusBadge } from "@/components/ui"
import { api, ApiError } from "@/services/api"
import type { Product } from "@/types/models"
import { mxn } from "@/utils/format"
import { useEffect, useRef, useState, type FormEvent } from "react"
import { createPortal } from "react-dom"
import { adminProductGroups, lotCode } from "@/utils/airpods-batch"
import { fullModel } from "@/utils/headphones"
import { AirPodsLotDialog, type LotAction } from "@/components/admin/AirPodsLotDialog"

type DiscountUpdate = { price: number; salePrice: number | null }
const pageSize = 12

export function DiscountsAdmin({ products, loading, onRefresh, onSaved }: {
  products: Product[]
  loading: boolean
  onRefresh: () => Promise<void>
  onSaved: (id: string, prices: DiscountUpdate) => void
}) {
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState("all")
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Product | null>(null)
  const [lot, setLot] = useState<LotAction | null>(null)
  const [feedback, setFeedback] = useState("")
  const discountedCount = products.filter((product) => product.salePrice != null).length
  const search = query.trim().toLowerCase()
  const results = adminProductGroups(products).filter(units => units.some((product) => {
    const onSale = product.salePrice != null
    return (filter === "all" || (filter === "with" ? onSale : !onSale))
      && `${product.id} ${product.name} ${product.storage} ${product.color}`.toLowerCase().includes(search)
  }))
  const pages = Math.max(1, Math.ceil(results.length / pageSize))
  const currentPage = Math.min(page, pages)
  const visible = results.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  return (
    <div className="admin-content page-enter">
      <PageTitle
        eyebrow="Administración"
        title="Descuentos"
        description="Agrega, edita o quita el precio de oferta de cada artículo."
        action={<Button variant="secondary" disabled={loading} onClick={() => void onRefresh()}>Actualizar lista</Button>}
      />
      <div aria-live="polite">
        {feedback && <p className="discount-feedback">{feedback}</p>}
      </div>
      <section className="table-card discount-card" aria-label="Precios por artículo" aria-busy={loading}>
        <div className="discount-toolbar">
          <div>
            <h2>Precios por artículo</h2>
            <p>{discountedCount} de {products.length} con descuento</p>
          </div>
          <div className="discount-controls">
            <label className="search-box">
              <Icon name="search" />
              <span className="sr-only">Buscar artículo</span>
              <input type="search" value={query} placeholder="Buscar modelo o código…"
                onChange={(event) => { setQuery(event.target.value); setPage(1) }} />
            </label>
            <label className="field discount-filter">
              <span className="sr-only">Mostrar</span>
              <select value={filter} onChange={(event) => { setFilter(event.target.value); setPage(1) }}>
                <option value="all">Todos los artículos</option>
                <option value="with">Con descuento</option>
                <option value="without">Sin descuento</option>
              </select>
            </label>
          </div>
        </div>
        {loading && !products.length ? (
          <p className="discount-empty" role="status">Cargando artículos…</p>
        ) : (
          <>
            <ul className="discount-list" role="list">
              {visible.map((units) => {
                const product = units[0]
                const grouped = units.length > 1
                const available = units.filter(p => p.status === "Disponible").length
                const offer = product.salePrice
                const action = offer == null ? "Agregar descuento" : "Editar descuento"
                return (
                  <li className="discount-row" key={product.id}>
                    <div className="table-product discount-product">
                      <ProductImage src={product.image} kind={product.imageKind} />
                      <div>
                        <strong>{fullModel(product)} · {product.storage}</strong>
                        <small className="cell-subline">{grouped ? "Lote " + lotCode(product.id) : product.id} · {product.color}</small>
                        <small className="cell-subline">{grouped ? `${available} disponibles` : product.isPublished ? <StatusBadge status={product.status} /> : "Borrador"}</small>
                      </div>
                    </div>
                    <div className="discount-amount"><span>Precio regular</span><strong>{mxn(product.price)}</strong></div>
                    <div className="discount-amount">
                      {offer != null ? <><span>Precio de oferta</span><strong className="discount-offer">{mxn(offer)}</strong><small>Ahorro de {mxn(product.price - offer)}</small></> : <span>Sin descuento</span>}
                    </div>
                    <Button variant="secondary" disabled={loading || product.price <= 1 || !available} aria-label={`${action} de ${product.name} ${product.id}`}
                      onClick={() => { setFeedback(""); if (grouped) setLot({units, mode:"discount"}); else setSelected(product) }}>{action}</Button>
                  </li>
                )
              })}
            </ul>
            {!visible.length && <p className="discount-empty" role="status">
              {products.length ? "No hay artículos que coincidan con la búsqueda y el filtro." : "Agrega artículos en Productos para gestionar sus descuentos."}
            </p>}
          </>
        )}
      </section>
      {results.length > pageSize && (
        <nav className="audit-pagination discount-pagination" aria-label="Páginas de descuentos">
          <span>Página {currentPage} de {pages}</span>
          <div className="admin-actions">
            <Button variant="secondary" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Anterior</Button>
            <Button variant="secondary" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}>Siguiente</Button>
          </div>
        </nav>
      )}
      {lot && <AirPodsLotDialog action={lot} close={() => setLot(null)} saved={message => {
        setLot(null)
        setFeedback(message)
        void onRefresh()
      }} />}
      {selected && <DiscountDialog
        product={selected}
        onClose={() => setSelected(null)}
        onSaved={(prices) => {
          onSaved(selected.id, prices)
          setFeedback(prices.salePrice === null ? "Descuento retirado." : "Precio de oferta guardado.")
          setSelected(null)
        }}
        onStale={() => {
          setFeedback("El precio cambió. Selecciona el artículo de nuevo para revisar los importes.")
          setSelected(null)
          void onRefresh()
        }}
      />}
    </div>
  )
}

function DiscountDialog({ product, onClose, onSaved, onStale }: {
  product: Product
  onClose: () => void
  onSaved: (prices: DiscountUpdate) => void
  onStale: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [value, setValue] = useState(product.salePrice?.toString() ?? "")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const amount = Number(value)
  const validPrice = Number.isInteger(amount) && amount >= 1 && amount < product.price
  useEffect(() => {
    const element = dialog.current
    const overflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    element?.showModal()
    return () => { element?.close(); document.body.style.overflow = overflow }
  }, [])

  const save = async (salePrice: number | null) => {
    if (busy) return
    setBusy(true)
    setError("")
    try {
      onSaved(await api.productDiscount(product, salePrice))
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) onStale()
      else setError(e instanceof Error ? e.message : "No se pudo actualizar el descuento")
    } finally {
      setBusy(false)
    }
  }
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (validPrice) void save(amount)
    else setError("El precio de oferta debe ser entero, positivo y menor que el precio regular.")
  }

  return createPortal(
    <dialog ref={dialog} className="product-modal discount-dialog" aria-labelledby="discount-title"
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose() }}>
      <header>
        <div><h2 id="discount-title">{product.salePrice == null ? "Agregar descuento" : "Editar descuento"}</h2></div>
        <button type="button" className="modal-close" disabled={busy} onClick={onClose} aria-label="Cerrar descuento">
          <Icon name="close" />
        </button>
      </header>
      <form onSubmit={submit}>
        <div className="reservation-summary">
          <strong>{product.name} · {product.storage}</strong>
          <span>{product.id} · Precio regular {mxn(product.price)}</span>
        </div>
        <Field label="Precio de oferta (MXN)" required>
          <input type="number" min={1} max={product.price - 1} step={1} required disabled={busy}
            value={value} onChange={(event) => { setValue(event.target.value); setError("") }} />
        </Field>
        {validPrice && <p className="discount-savings">Ahorro de {mxn(product.price - amount)}</p>}
        {error && <p className="form-banner-error" role="alert">{error}</p>}
        <footer className="discount-dialog-actions">
          {product.salePrice != null && <Button variant="danger" disabled={busy} onClick={() => void save(null)}>Quitar descuento</Button>}
          <Button variant="secondary" disabled={busy} onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="gold" disabled={busy}>{busy ? "Guardando…" : "Guardar descuento"}</Button>
        </footer>
      </form>
    </dialog>, document.body,
  )
}
