import { airPodsInventory } from "@/utils/airpods-availability"
import { adminProductGroups, lotCode } from "@/utils/airpods-batch"
import { mxn } from "@/utils/format"
import { fullModel } from "@/utils/headphones"
import { catalogOrder } from "@/utils/availability"
import { Button, Icon, PageTitle, StatusBadge } from "@/components/ui"
import { ReservationDialog } from "@/components/admin/ReservationDialog"
import { api } from "@/services/api"
import type { Order, Product } from "@/types/models"
import { useState } from "react"
import { ProductImage } from "@/components/ProductImage"

export function Inventory({
  products,
  onChanged,
  onOpenOrder,
}: {
  products: Product[]
  onChanged: () => Promise<void>
  onOpenOrder: (order: Pick<Order, "id" | "folio">) => void
}) {
  const offers = airPodsInventory(products)
  const [error, setError] = useState("")
  const [query, setQuery] = useState("")
  const [selection, setSelection] = useState<Record<string, string>>({})
  const groups = adminProductGroups(products.filter(p =>
    `${p.id} ${fullModel(p)} ${p.storage} ${p.linkedOrder?.folio ?? ""}`
      .toLowerCase().includes(query.trim().toLowerCase())
  ).sort(catalogOrder("Recientes")))
  const [busy, setBusy] = useState(false)
  const [target, setTarget] = useState<Product | null>(null)
  const cancelReservation = async (product: Product) => {
    if (busy || !confirm(product.linkedOrder ? `¿Cancelar ${product.linkedOrder.folio} y liberar este equipo?` : "¿Liberar este equipo reservado sin pedido asociado?")) return
    setBusy(true)
    setError("")
    try {
      if (product.linkedOrder) await api.orderStatus(product.linkedOrder.id, "cancelada")
      else await api.productStatus(product.id, "Disponible", "Reservado")
      await onChanged()
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No se pudo actualizar el inventario",
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="admin-content page-enter">
      <PageTitle
        eyebrow="Control de unidades"
        title="Inventario"
        description="Actualiza la disponibilidad. Los cambios se reflejan en el catálogo público."
        action={<Button variant="secondary" disabled={busy} onClick={() => void onChanged()}>Actualizar inventario</Button>}
      />
      {error && (
        <p className="form-banner-error" role="alert">
          {error}
        </p>
      )}
      <p className="inventory-note">
        Cada reserva queda vinculada a un cliente y un pedido. Registra la venta y da seguimiento a la entrega desde Pedidos.
      </p>
      <div className="stat-grid compact">
        {[
          ["Total de unidades", products.length],
          [
            "Disponibles",
            products.filter((p) => p.status === "Disponible").length,
          ],
          [
            "Reservadas",
            products.filter((p) => p.status === "Reservado").length,
          ],
          ["Vendidas", products.filter((p) => p.status === "Vendido").length],
        ].map((x) => (
          <article className="stat-card" key={x[0]}>
            <span>{x[0]}</span>
            <strong>{x[1]}</strong>
          </article>
        ))}
      </div>
      {offers.length > 0 && (
        <article className="table-card inventory-table inventory-stock">
          <div className="card-title">
            <div>
              <h3>Existencias de AirPods</h3>
              <p>Incluye borradores. El catálogo solo muestra las unidades publicadas.</p>
            </div>
          </div>
          <div className="table-scroll">
            <table aria-label="Existencias de AirPods">
              <thead>
                <tr><th>Modelo y estuche</th><th>Condición y garantía</th><th>Precio</th>
                  <th>Disponibles</th><th>Reservados</th><th>Vendidos</th></tr>
              </thead>
              <tbody>
                {offers.map(({ product, available, reserved, sold }) => (
                  <tr key={product.id}>
                    <td><strong>{fullModel(product)}</strong><small>{product.storage}</small></td>
                    <td>{product.conditionNote || product.condition}<small>{product.warrantyDays} días de garantía</small></td>
                    <td><strong>{mxn(product.salePrice ?? product.price)}</strong></td>
                    <td data-label="Disponibles">{available}</td>
                    <td data-label="Reservados">{reserved}</td>
                    <td data-label="Vendidos">{sold}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      )}
      <article className="table-card inventory-table inventory-units">
        <div className="card-title">
          <div>
            <h3>Unidades registradas</h3>
            <p>Reservas, clientes y seguimiento</p>
          </div>
          <label className="search-box">
            <Icon name="search" />
            <input
              placeholder="Buscar unidad..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>
        <div className="table-scroll">
          <table aria-label="Unidades registradas">
            <thead>
              <tr>
                <th>Equipo</th>
                <th>Código</th>
                <th>Batería / lote</th>
                <th>Estado actual</th>
                <th>Pedido / acciones</th>
              </tr>
            </thead>
            <tbody>
              {groups.map(units => {
                const first = units[0]
                const grouped = units.length > 1
                const available = units.filter(u => u.status === "Disponible")
                const tracked = units.filter(u => u.status !== "Disponible")
                const p = tracked.find(u => u.id === selection[first.id]) ?? available[0] ?? first
                return (
                  <tr key={first.id}>
                    <td>
                      <div className="table-product">
                        <ProductImage src={p.image} kind={p.imageKind} />
                        <div>
                          <strong>{fullModel(p)}</strong>
                          <small>{p.storage}{grouped && ` · ${mxn(p.salePrice ?? p.price)}`}</small>
                        </div>
                      </div>
                    </td>
                    <td data-label="Código">
                      {grouped && !tracked.length ? "Asignación automática" : grouped ? (
                        <select className="inventory-code" value={p.id}
                          aria-label={`Seguimiento de ${fullModel(p)}, lote ${lotCode(first.id)}`}
                          onChange={event => setSelection({ ...selection, [first.id]: event.target.value })}>
                          {available.length > 0 && <option value={available[0].id}>Asignación automática</option>}
                          {tracked.map(unit => (
                            <option key={unit.id} value={unit.id}>
                              {unit.linkedOrder?.folio ?? unit.id} · {unit.status}
                            </option>
                          ))}
                        </select>
                      ) : p.id}
                    </td>
                    <td data-label={grouped ? "Lote" : "Batería"}>
                      {grouped ? <><strong>{available.length} de {units.length}</strong><small>disponibles</small></> : p.battery}
                    </td>
                    <td>
                      <StatusBadge status={p.status} />
                    </td>
                    <td>
                      <div className="inventory-actions">
                        {p.linkedOrder && <><strong>{p.linkedOrder.folio}</strong><span>{p.linkedOrder.customerName}</span><Button variant="secondary" disabled={busy} onClick={() => onOpenOrder(p.linkedOrder!)}>Ver pedido</Button></>}
                        {p.status === "Disponible" && <Button variant="gold" disabled={busy} onClick={() => setTarget(p)}>Reservar equipo</Button>}
                        {p.status === "Reservado" && !p.linkedOrder && <><span className="inventory-warning">Reserva sin pedido asociado</span><Button variant="secondary" disabled={busy} onClick={() => setTarget(p)}>Completar reserva</Button></>}
                        {p.status === "Reservado" && <button className="text-link" type="button" disabled={busy} onClick={() => void cancelReservation(p)}>{p.linkedOrder ? "Cancelar reserva" : "Liberar equipo"}</button>}
                        {p.status === "Vendido" && !p.linkedOrder && <span>Venta sin pedido asociado</span>}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </article>
      {target && <ReservationDialog product={target} onClose={() => setTarget(null)} onSaved={(order) => { setTarget(null); onOpenOrder(order); void onChanged() }} />}
    </div>
  )
}
