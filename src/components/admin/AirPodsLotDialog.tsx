import { useEffect, useRef, useState, type FormEvent } from "react"
import { createPortal } from "react-dom"
import { Button, Field, Icon } from "@/components/ui"
import { api } from "@/services/api"
import { mxn } from "@/utils/format"
import { fullModel } from "@/utils/headphones"
import { lotCode } from "@/utils/airpods-batch"
import type { Product } from "@/types/models"

export type LotAction = { units: Product[]; mode: "price" | "discount" | "stock" }

export function AirPodsLotDialog({ action, close, saved }: {
  action: LotAction
  close: () => void
  saved: (message: string) => void
}) {
  const { units, mode } = action
  const available = units.filter(u => u.status === "Disponible")
  const item = available[0] ?? units[0]
  const stock = mode === "stock"
  const [price, setPrice] = useState(String(item.price))
  const [kind, setKind] = useState(item.salePrice != null ? "final" : mode === "discount" ? "percent" : "none")
  const [amount, setAmount] = useState(String(item.salePrice ?? ""))
  const [quantity, setQuantity] = useState("1")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])
  const base = Number(price)
  const n = Number(amount)
  const offer = kind === "none" ? null : kind === "percent" ? Math.round(base * (100 - n) / 100)
    : kind === "fixed" ? base - n : n
  const valid = stock ? Number.isInteger(+quantity) && +quantity >= 1 && +quantity <= 100 :
    available.length > 0 && Number.isInteger(base) && base > 0 && base <= 10000000 &&
    (offer === null || (Number.isInteger(n) && n > 0 && offer > 0 && offer < base))
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!valid || busy) return
    setBusy(true)
    try {
      const { changed } = await api.manageAirPodsBatch(units, base, offer, stock ? +quantity : undefined)
      saved(stock ? `Unidades agregadas al lote: ${changed}.` : `Unidades actualizadas: ${changed}. Precio final: ${mxn(offer ?? base)}.`)
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo actualizar el lote.")
      setBusy(false)
    }
  }

  return createPortal(
    <dialog ref={dialog} className="product-modal discount-dialog lot-dialog" aria-labelledby="lot-title"
      onCancel={e => { e.preventDefault(); if (!busy) close() }}>
      <header>
        <h2 id="lot-title">{stock ? "Agregar existencias" : mode === "price" ? "Editar precio del lote" : "Descuento del lote"}</h2>
        <button type="button" disabled={busy} className="modal-close" aria-label="Cerrar" onClick={close}><Icon name="close" /></button>
      </header>
      <form onSubmit={submit}>
        <div className="reservation-summary">
          <strong>{fullModel(item)} · {item.storage}</strong>
          <span>Lote {lotCode(item.id)} · {available.length} disponibles · {mxn(item.salePrice ?? item.price)} por unidad</span>
        </div>
        {stock ? <>
          <Field label="Unidades a agregar">
            <input type="number" min={1} max={100} required value={quantity} onChange={e => setQuantity(e.target.value)} />
          </Field>
          <p>Se crearán unidades {item.isPublished ? "publicadas" : "en borrador"} con el precio, descuento y foto de biblioteca de esta oferta. Cada una tendrá su propio código.</p>
        </> : <>
          <Field label="Precio regular (MXN)">
            <input type="number" min={1} max={10000000} required value={price} readOnly={mode === "discount"} onChange={e => setPrice(e.target.value)} />
          </Field>
          <Field label="Descuento">
            <select value={kind} onChange={e => { setKind(e.target.value); setAmount("") }}>
              <option value="none">Sin descuento</option>
              <option value="percent">Porcentaje</option>
              <option value="fixed">Monto a descontar (MXN)</option>
              <option value="final">Precio final (MXN)</option>
            </select>
          </Field>
          {kind !== "none" && <Field label={kind === "percent" ? "Porcentaje (%)" : kind === "fixed" ? "Ahorro por unidad" : "Precio de oferta"}>
            <input type="number" min={1} max={kind === "percent" ? 99 : base - 1} required value={amount} onChange={e => setAmount(e.target.value)} />
          </Field>}
          <p>Solo se actualizan las unidades disponibles. Las reservadas y vendidas conservan su precio.</p>
        </>}
        <strong className="discount-savings" aria-live="polite">{valid
          ? stock ? `Disponibles después: ${available.length + Number(quantity)}` : `Precio final por unidad: ${mxn(offer ?? base)}`
          : stock ? "Indica de 1 a 100 unidades." : "Revisa el precio y el descuento."}</strong>
        {error && <p role="alert" className="form-banner-error">{error}</p>}
        <div className="admin-actions discount-dialog-actions">
          <Button type="button" variant="secondary" disabled={busy} onClick={close}>Cancelar</Button>
          <Button type="submit" variant="gold" disabled={!valid || busy}>{busy ? "Guardando…" : stock ? "Agregar unidades" : `Aplicar a ${available.length} unidades`}</Button>
        </div>
      </form>
    </dialog>, document.body)
}
