import { useState, type FormEvent } from "react"
import { State, Title } from "@/components/admin/AdminUi"
import { OrderDialog } from "@/components/admin/OrderDialog"
import { Field } from "@/components/ui"
import { useData } from "@/hooks/useData"
import { api } from "@/services/api"
import type { FinancialSale, SaleChange } from "@/types/models"
import { formatDate, mxn } from "@/utils/format"
import { mexicoTime, periodRange, summarize } from "@/utils/finance"

export function SaleEditor({
  sale,
  close,
  saved,
}: {
  sale: FinancialSale
  close: () => void
  saved: () => void
}) {
  const [voiding, setVoiding] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const reason = String(form.get("reason")).trim()
    if (reason.length < 3)
      return setError("Escribe un motivo de al menos tres caracteres.")
    const base = { id: sale.id, revision: sale.revision, reason }
    const change: SaleChange = voiding
      ? { ...base, op: "void", recovered: form.has("recovered") }
      : {
          ...base,
          op: "correct",
          paymentMethod: String(form.get("method")),
          finalPrice: Number(form.get("amount")),
          unitCost: form.get("cost") ? Number(form.get("cost")) : null,
          soldAt:
            form.get("day") === mexicoTime(sale.soldAt).slice(0, 16)
              ? sale.soldAt
              : String(form.get("day")) + ":00-06:00",
        }
    setBusy(true)
    setError("")
    try {
      await api.adjustSale(change)
      saved()
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo ajustar la venta.")
      setBusy(false)
    }
  }
  return (
    <OrderDialog
      title={voiding ? "Anular venta" : "Corregir venta"}
      onClose={() => {
        if (!busy) close()
      }}
    >
      <form className="admin-inline-form" onSubmit={submit}>
        <div>
          <strong>
            {sale.product.name} · {sale.product.sku}
          </strong>
          <p>
            {formatDate(sale.soldAt)} · {mxn(sale.finalPrice)} ·{" "}
            {sale.paymentMethod}
          </p>
        </div>
        {voiding ? (
          <>
            <p>
              Se descontarán {mxn(sale.finalPrice)} de los ingresos del periodo
              original y el equipo quedará disponible.{" "}
              {sale.order?.folio &&
                "Se cancelará el pedido " +
                  sale.order.folio +
                  " y se archivará su entrega."}{" "}
              Esta acción queda registrada y no devuelve dinero al cliente.
            </p>
            <label>
              <input type="checkbox" required name="recovered" /> Confirmo que
              tengo el equipo y puede volver a venderse.
            </label>
          </>
        ) : (
          <div className="form-grid">
            <Field label="Importe final (MXN)">
              <input
                type="number"
                name="amount"
                min={1}
                max={10000000}
                required
                defaultValue={sale.finalPrice}
              />
            </Field>
            <Field label="Costo de adquisición (MXN)">
              <input
                type="number"
                name="cost"
                min={0}
                max={10000000}
                defaultValue={sale.unitCost ?? ""}
                placeholder="Sin registrar"
              />
            </Field>
            <Field label="Fecha y hora de venta (CDMX)">
              <input
                type="datetime-local"
                name="day"
                required
                min="2023-01-01T00:00"
                max={mexicoTime(new Date()).slice(0, 16)}
                defaultValue={mexicoTime(sale.soldAt).slice(0, 16)}
              />
            </Field>
            <Field label="Método de pago">
              <select name="method" defaultValue={sale.paymentMethod}>
                <option>Efectivo</option>
                <option>Transferencia</option>
              </select>
            </Field>
          </div>
        )}
        <Field label="Motivo del ajuste">
          <input
            required
            name="reason"
            minLength={3}
            maxLength={500}
            placeholder="Ej. Se registró el importe equivocado"
          />
        </Field>
        {error && (
          <p role="alert" className="form-banner-error">
            {error}
          </p>
        )}
        <div className="admin-actions">
          <button className="btn btn-gold" disabled={busy}>
            {busy
              ? "Guardando…"
              : voiding
                ? "Confirmar anulación"
                : "Guardar corrección"}
          </button>
          <button
            className="btn btn-secondary"
            type="button"
            disabled={busy}
            onClick={close}
          >
            Cancelar
          </button>
          <button
            className="text-link"
            type="button"
            disabled={busy}
            onClick={() => {
              setVoiding(!voiding)
              setError("")
            }}
          >
            {voiding ? "Volver a corregir" : "Anular venta"}
          </button>
        </div>
      </form>
    </OrderDialog>
  )
}

export function Finance({ onChanged }: { onChanged: () => Promise<void> }) {
  const { data, loading, error, reload } = useData(api.finance)
  const today = mexicoTime(new Date()).slice(0, 10)
  const [period, setPeriod] = useState("Mes")
  const [range, setRange] = useState(() => periodRange("Mes", today))
  const [selected, setSelected] = useState<FinancialSale | null>(null)
  const [page, setPage] = useState(1)
  const [message, setMessage] = useState("")
  const invalid = !range.from || !range.to || range.from > range.to
  const stats = summarize(data?.sales ?? [], range.from, range.to)
  const max = Math.max(1, ...stats.groups.map(([, v]) => v))
  const pages = Math.max(1, Math.ceil(stats.items.length / 12))
  const current = Math.min(page, pages)
  return (
    <div className="admin-content page-enter">
      <Title
        title="Finanzas"
        text="Ventas en pesos mexicanos por fecha de venta, hora de Ciudad de México."
      />
      <div className="finance-tools">
        <div
          className="category-switch"
          role="group"
          aria-label="Periodo actual"
        >
          {["Hoy", "Semana", "Mes", "Año"].map((name) => (
            <button
              key={name}
              aria-pressed={period === name}
              onClick={() => {
                setRange(periodRange(name, today))
                setPeriod(name)
                setPage(1)
              }}
            >
              {name}
            </button>
          ))}
        </div>
        {(["from", "to"] as const).map((key) => (
          <Field key={key} label={key === "from" ? "Desde" : "Hasta"}>
            <input
              type="date"
              value={range[key]}
              max={today}
              onChange={(e) => {
                setRange({ ...range, [key]: e.target.value })
                setPeriod("")
                setPage(1)
              }}
            />
          </Field>
        ))}
        <button
          className="btn btn-secondary"
          disabled={loading}
          onClick={() => void reload()}
        >
          Actualizar
        </button>
      </div>
      <State error={error} loading={loading} retry={reload} />
      {message && <p role="status">{message}</p>}
      {invalid ? (
        <p role="alert">Selecciona un rango válido de fechas.</p>
      ) : (
        data &&
        !loading &&
        !error && (
          <>
            <div className="stat-grid finance-stats">
              {[
                ["Ingresos", mxn(stats.revenue)],
                [
                  stats.missing ? "Ganancia bruta parcial" : "Ganancia bruta",
                  stats.missing && stats.missing === stats.count
                    ? "Pendiente"
                    : mxn(stats.profit),
                ],
                ["Ventas vigentes", stats.count],
                ["Anuladas", stats.voids],
              ].map(([title, value]) => (
                <article key={title} className="stat-card">
                  <span>{title}</span>
                  <strong>{value}</strong>
                </article>
              ))}
            </div>
            {stats.missing > 0 && (
              <p>
                Ventas sin costo registrado: {stats.missing}. Solo se calcula la
                ganancia de las ventas con costo.
              </p>
            )}
            {stats.groups.length > 0 && (
              <article className="chart-card finance-chart">
                <h3>
                  Ingresos por {stats.groups[0][0].length === 7 ? "mes" : "día"}{" "}
                  con ventas
                </h3>
                <div>
                  {stats.groups.map(([day, value]) => (
                    <div key={day}>
                      <span>{day.split("-").reverse().join("/")}</span>
                      <meter min={0} max={max} value={value} aria-label={day} />
                      <strong>{mxn(value)}</strong>
                    </div>
                  ))}
                </div>
              </article>
            )}
            <article className="finance-table">
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Venta",
                        "Equipo",
                        "Pago",
                        "Importe",
                        "Costo",
                        "Ganancia bruta",
                        "Acción",
                      ].map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {stats.items
                      .slice((current - 1) * 12, current * 12)
                      .map((s) => (
                        <tr key={s.id}>
                          <td>
                            {formatDate(s.soldAt)}
                            <small className="cell-subline">
                              {s.order?.folio || "Sin pedido"}
                            </small>
                          </td>
                          <td>
                            {s.product.name}
                            <small className="cell-subline">
                              {s.product.sku}
                            </small>
                          </td>
                          <td>{s.paymentMethod}</td>
                          <td>
                            {s.voidedAt ? (
                              <s>{mxn(s.finalPrice)}</s>
                            ) : (
                              mxn(s.finalPrice)
                            )}
                          </td>
                          <td>
                            {s.unitCost == null ? "Pendiente" : mxn(s.unitCost)}
                          </td>
                          <td>
                            {s.unitCost == null || s.voidedAt
                              ? "—"
                              : mxn(s.finalPrice - s.unitCost)}
                          </td>
                          <td>
                            {s.voidedAt ? (
                              <details>
                                <summary>Anulada</summary>
                                {formatDate(s.voidedAt)} · {s.reason}
                              </details>
                            ) : (
                              <button
                                className="btn btn-secondary"
                                onClick={() => setSelected(s)}
                              >
                                Corregir o anular
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              {!stats.items.length && (
                <p className="p-6">Sin ventas en este periodo.</p>
              )}
            </article>
            {pages > 1 && (
              <nav className="orders-pagination">
                <span>
                  Página {current} de {pages}
                </span>
                <div>
                  <button
                    className="btn btn-secondary"
                    disabled={current === 1}
                    onClick={() => setPage(current - 1)}
                  >
                    Anterior
                  </button>
                  <button
                    className="btn btn-secondary"
                    disabled={current === pages}
                    onClick={() => setPage(current + 1)}
                  >
                    Siguiente
                  </button>
                </div>
              </nav>
            )}
          </>
        )
      )}
      {selected && (
        <SaleEditor
          sale={selected}
          close={() => setSelected(null)}
          saved={() => {
            setMessage(
              "Ajuste guardado. El desglose usa las fechas seleccionadas.",
            )
            setSelected(null)
            void reload()
            void onChanged()
          }}
        />
      )}
    </div>
  )
}
