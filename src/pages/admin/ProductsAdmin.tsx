import { fullModel } from "@/utils/headphones"
import { AirPodsLotDialog, type LotAction } from "@/components/admin/AirPodsLotDialog"
import { PhotoManager } from "@/components/PhotoManager"
import { createPortal } from "react-dom"
import { ProductImage } from "@/components/ProductImage"
import { ReferenceSelector } from "@/components/admin/ReferenceSelector"
import { Button, ConditionBadge, Field, Icon, PageTitle, StatusBadge } from "@/components/ui"
import { commercialConfig } from "@/config/commercial"
import { api, ApiError } from "@/services/api"
import type { Product } from "@/types/models"
import type { ProductFormErrors, ProductFormValues } from "@/types/product-form"
import { mxn } from "@/utils/format"
import { buildEmptyProductForm, parseBatteryValue, productToForm } from "@/utils/product-form"
import { adminProductGroups, airPodsQuantity, createAirPodsBatch } from "@/utils/airpods-batch"
import { saveProductWithPhotos } from "@/utils/save-product-with-photos"
import { CONDITION_LABELS, createProductDefaults, DEVICE_CONDITIONS, normalizeCondition } from "@/utils/products"
import { ProductPrice } from "@/components/store/ProductPrice"
import type { ChangeEvent, FormEvent } from "react"
import { useRef, useState } from "react"

export function ProductsAdmin({
  products,
  refresh,
}: {
  products: Product[]
  refresh: () => Promise<void>
}) {
  const [saving, setSaving] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [pendingPhotos, setPendingPhotos] = useState<File[]>([])
  const [query, setQuery] = useState("")
  const [lot, setLot] = useState<LotAction | null>(null)
  const [modal, setModal] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const initialSalePrice = useRef<number | null>(null)
  const [form, setForm] = useState<ProductFormValues>(() =>
    buildEmptyProductForm(
      `VC-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    ),
  )
  const [errors, setErrors] = useState<ProductFormErrors>({})
  const [toast, setToast] = useState("")
  const [toastTone, setToastTone] = useState<"ok" | "error">("ok")
  const isEditing = Boolean(editingId)
  const isAirPods = form.deviceType === "airpods"
  const [quantityInput, setQuantityInput] = useState("1")
  const [batchMessage, setBatchMessage] = useState("")
  const [progress, setProgress] = useState(0)
  const submitting = useRef(false)
  const quantity = airPodsQuantity(form.deviceType, isEditing, quantityInput)
  const batch = quantity !== null && quantity > 1
  const editedProduct = products.find((p) => p.id === editingId)
  const hasUnitPhoto = editedProduct?.photos?.some((photo) => photo.kind === "unit")
  const showToast = (message: string, tone: "ok" | "error" = "ok") => {
    setToastTone(tone)
    setToast(message)
    setTimeout(() => setToast(""), 2800)
  }
  const handleCloseModal = () => {
    if (saving || photoBusy) return
    setModal(false)
    setEditingId(null)
    setErrors({})
    setPendingPhotos([])
  }
  const handleOpenCreate = () => {
    setQuantityInput("1")
    setBatchMessage("")
    initialSalePrice.current = null
    setPendingPhotos([])
    setEditingId(null)
    setErrors({})
    setForm(
      buildEmptyProductForm(
        `VC-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      ),
    )
    setModal(true)
  }
  const handleOpenEdit = (product: Product) => {
    initialSalePrice.current = product.salePrice ?? null
    setPendingPhotos([])
    setEditingId(product.id)
    setErrors({})
    setForm(productToForm(product))
    setModal(true)
  }
  const handleFieldChange = (
    event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
  ) => {
    const { name, value, type } = event.target
    const checked =
      type === "checkbox" && "checked" in event.target
        ? (event.target as HTMLInputElement).checked
        : undefined
    setForm((current) => ({
      ...current,
      [name]: checked === undefined ? value : checked,
    }))
    setErrors((current) => {
      if (!current[(name as keyof ProductFormErrors)] && !current.form)
        return current
      const next = { ...current }
      delete next[(name as keyof ProductFormErrors)]
      delete next.form
      return next
    })
  }
  const updateReference = (patch: Partial<ProductFormValues>) => {
    if (patch.deviceType && patch.deviceType !== form.deviceType) setQuantityInput("1")
    setForm((current) => ({ ...current, ...patch, sameFunctionsVerified: false }))
    setErrors((current) => {
      const next = { ...current }
      for (const key of ["name", "color", "storage", "referenceVariantId", "headphoneOrigin", "form"] as const) delete next[key]
      return next
    })
  }
  const validateForm = (publish: boolean) => {
    const nextErrors: ProductFormErrors = {}
    if (isAirPods && !form.headphoneOrigin) nextErrors.headphoneOrigin = "Selecciona el tipo de audífonos"
    if (!form.name.trim()) nextErrors.name = "El modelo es obligatorio"
    if (!form.storage.trim())
      nextErrors.storage = "Selecciona el almacenamiento"
    if (!form.color.trim()) nextErrors.color = "El color es obligatorio"
    if (!isAirPods && !form.referenceVariantId) nextErrors.referenceVariantId = "Selecciona un modelo y color de la biblioteca"
    if (!/^[A-Z0-9-]{3,40}$/.test(form.id))
      nextErrors.id = "Usa de 3 a 40 letras mayúsculas, números o guiones"
    if (!isAirPods && !form.screenCondition.trim())
      nextErrors.screenCondition = "Indica el estado de la pantalla"
    if (!form.cameraStatus.trim())
      nextErrors.cameraStatus = isAirPods ? "Indica el funcionamiento del audio y micrófonos" : "Indica el funcionamiento de las cámaras"
    if (!isAirPods && !form.battery.trim()) nextErrors.battery = "Indica la salud de batería"
    if (!form.condition) nextErrors.condition = "Selecciona la condición"
    if (!form.physicalCondition.trim())
      nextErrors.physicalCondition = "Indica el estado físico"
    if (!isAirPods && !form.unlockStatus.trim())
      nextErrors.unlockStatus = "Indica el estado de liberación"
    const price = Number(form.price)
    if (!Number.isInteger(price) || price < 1 || price > 10_000_000) {
      nextErrors.price = "Indica un precio entero entre 1 y 10,000,000 pesos"
    }
    if (form.salePrice.trim()) {
      const offer = Number(form.salePrice)
      if (!Number.isInteger(offer) || offer < 1 || offer >= price)
        nextErrors.salePrice = "Indica un precio entero positivo menor que el precio regular"
    }
    const warranty = Number(form.warrantyDays)
    if (
      !form.warrantyDays.trim() ||
      !Number.isFinite(warranty) ||
      warranty <= 0
    )
      nextErrors.warrantyDays = "Indica los días de garantía (mínimo 1)"
    if (form.battery.trim()) {
      const battery = parseBatteryValue(form.battery)
      if (battery === null || Number.isNaN(battery))
        nextErrors.battery = "Salud de batería inválida"
      else if (battery < 0 || battery > 100)
        nextErrors.battery = "La batería debe estar entre 0 y 100"
    }
    if (publish) {
      if (!form.techInfoVerified)
        nextErrors.techInfoVerified =
          "Confirma la revisión técnica antes de publicar"
      if (!form.verifiedNotRefurbished)
        nextErrors.verifiedNotRefurbished =
          "Debes confirmar que no es reacondicionado"
      if (!form.verifiedNoReplacedParts)
        nextErrors.verifiedNoReplacedParts =
          "Debes confirmar que no tiene piezas reemplazadas"
      if (
        !form.verifiedNotRefurbished ||
        !form.verifiedNoReplacedParts ||
        !form.techInfoVerified
      )
        nextErrors.form =
          "No se puede publicar hasta completar las verificaciones comerciales obligatorias"
      if (isAirPods && !form.referenceVariantId && !pendingPhotos.length && !hasUnitPhoto) {
        nextErrors.form = "Selecciona un estuche con imagen de referencia o agrega una foto real antes de publicar"
      }
    }
    if (quantity === null) nextErrors.form = "Indica una cantidad entera de 1 a 100."
    if (batch && form.id.length > 36) nextErrors.id = "Usa hasta 36 caracteres para dejar espacio al número de unidad."
    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }
  const buildProductFromForm = (publish: boolean): Product => {
    const batteryNumber = parseBatteryValue(form.battery)
    const batteryLabel =
      batteryNumber === null || Number.isNaN(batteryNumber)
        ? ""
        : `${Math.round(batteryNumber)}%`
    const salePrice = form.salePrice.trim() ? Number(form.salePrice) : null
    return {
      ...createProductDefaults(),
      deviceType: form.deviceType,
      id:
        form.id.trim() || `VC-${String(products.length + 1).padStart(3, "0")}`,
      name: form.name.trim(),
      sameFunctionsVerified: isAirPods && form.headphoneOrigin === "replica" && form.techInfoVerified && form.sameFunctionsVerified,
      headphoneOrigin: isAirPods ? form.headphoneOrigin : null,
      storage: form.storage,
      color: form.color.trim(),
      referenceVariantId: form.referenceVariantId,
      battery: batteryLabel || "N/D",
      price: Number(form.price),
      salePrice: isEditing && salePrice === initialSalePrice.current ? undefined : salePrice,
      status: form.status,
      condition: normalizeCondition(form.condition),
      conditionNote: form.conditionNote.trim() || undefined,
      warrantyDays: Number(form.warrantyDays),
      physicalCondition: form.physicalCondition.trim(),
      screenCondition: form.screenCondition.trim(),
      cameraStatus: form.cameraStatus.trim(),
      biometric: form.biometric,
      unlockStatus: form.unlockStatus.trim(),
      repairHistory: form.repairHistory.trim(),
      accessories: form.accessories.trim(),
      observations: form.observations.trim(),
      image: form.image,
      description:
        form.description.trim() ||
        `${form.name.trim()} · ${CONDITION_LABELS[normalizeCondition(form.condition)]}`,
      verifiedNotRefurbished: form.verifiedNotRefurbished,
      verifiedNoReplacedParts: form.verifiedNoReplacedParts,
      techInfoVerified: form.techInfoVerified,
      isPublished: publish,
    }
  }
  const handleSave = async (publish: boolean) => {
    if (submitting.current || saving || photoBusy || !validateForm(publish)) return
    submitting.current = true
    setProgress(0)
    setSaving(true)
    let persisted = false
    try {
      const nextProduct = buildProductFromForm(publish)
      if (quantity !== null && quantity > 1) {
        const { codes, incomplete } = await createAirPodsBatch(nextProduct, quantity, pendingPhotos, api, setProgress)
        setEditingId(null)
        setModal(false)
        setPendingPhotos([])
        const summary = codes.length + " AirPods registrados (" + codes[0] + " a " + codes[codes.length - 1] + ")."
        setBatchMessage(incomplete
          ? summary + " La carga de fotos se interrumpió. Revisa las últimas " + incomplete + " unidades desde " + codes[codes.length - incomplete] + " antes de publicar. No repitas el lote."
          : summary + (publish ? " Publicados en el catálogo." : " Guardados como borradores."))
        await refresh()
        return
      }
      const product = await saveProductWithPhotos(nextProduct, isEditing, pendingPhotos, api,
        (saved) => {
          persisted = true
          initialSalePrice.current = saved.salePrice ?? null
          setEditingId(saved.id)
          setForm(productToForm(saved))
        },
        (file) => setPendingPhotos((current) => {
          const index = current.indexOf(file)
          return current.filter((_, i) => i !== index)
        }),
        Boolean(editedProduct?.isPublished && (!isAirPods || hasUnitPhoto || form.referenceVariantId)),
      )
      await refresh()
      if (!isEditing && !publish) {
        setEditingId(product.id)
        setForm(productToForm(product))
        showToast(
          "Borrador y fotos guardados. Puedes seguir completando el equipo.",
        )
      } else {
        showToast(publish ? "Producto publicado" : "Borrador guardado")
        setModal(false)
        setEditingId(null)
        setErrors({})
        setPendingPhotos([])
      }
    } catch (error) {
      const detail =
        error instanceof Error
          ? error.message
          : "No se pudo guardar el producto"
      const uncertainBatch = batch && error instanceof ApiError && (error.status === 0 || error.status >= 500)
      if (uncertainBatch || (batch && error instanceof ApiError && error.status === 409))
        await refresh().catch(() => {})
      const message = uncertainBatch
        ? detail + " Revisa los códigos en Productos antes de reintentar. Conserva el mismo código base para evitar duplicados."
        : persisted
        ? `Los cambios guardados se conservaron. ${detail}. Revisa el formulario y vuelve a guardar para completar la operación.`
        : detail
      if (persisted) await refresh().catch(() => { /* Keep the saved product and pending uploads available for retry. */ })
      const fields =
        error instanceof ApiError && error.fields
          ? Object.fromEntries(
              Object.entries(error.fields).map(([key, values]) => [
                key === "sku" ? "id" : key,
                values.join(". "),
              ]),
            )
          : {}
      setErrors({ ...fields, form: message })
      showToast(message, "error")
    } finally {
      submitting.current = false
      setSaving(false)
    }
  }
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void handleSave(true)
  }
  const remove = async (id: string) => {
    if (
      !confirm(
        "¿Archivar este producto y retirarlo del catálogo? Su historial se conserva.",
      )
    )
      return
    try {
      await api.archiveProduct(id)
      await refresh()
      showToast("Producto archivado")
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "No se pudo archivar",
        "error",
      )
    }
  }
  const unitActions = (p: Product) => (
    <div className="table-actions">
      <button title="Editar" onClick={() => handleOpenEdit(p)} aria-label={`Editar ${fullModel(p)} ${p.id}`}>
        <Icon name="edit" size={17} />
      </button>
      <button title="Archivar" onClick={() => remove(p.id)} aria-label={`Archivar ${fullModel(p)} ${p.id}`}>
        <Icon name="trash" size={17} />
      </button>
    </div>
  )
  return (
    <div className="admin-content page-enter">
      <PageTitle
        eyebrow="Catálogo"
        title="Productos"
        description={`${products.length} equipos registrados · ${products.filter((p) => p.isPublished).length} publicados`}
        action={
          <Button icon="plus" onClick={handleOpenCreate}>
            Agregar producto
          </Button>
        }
      />
      {batchMessage && <p role="status">{batchMessage}</p>}
      <div className="admin-toolbar">
        <label className="search-box">
          <Icon name="search" />
          <input
            placeholder="Buscar producto..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      <article className="table-card product-list">
        {adminProductGroups(products).filter(units => units.some((p) =>
          `${p.id} ${fullModel(p)} ${p.color} ${p.storage}`.toLowerCase().includes(query.trim().toLowerCase())
        )).map((units) => {
          const p = units[0]
          const grouped = units.length > 1
          const available = units.filter(u => u.status === "Disponible").length
          const published = units.filter(u => u.isPublished).length
          return (
            <section key={p.id} className="product-list-item">
              <div className="product-overview">
                <div className="table-product">
                  <ProductImage src={p.image} kind={p.imageKind} />
                  <div>
                    <strong>{fullModel(p)}</strong>
                    <small>{p.storage} · {p.color}</small>
                    <small>{grouped ? "Lote " + p.id.slice(0, -4) : p.id}</small>
                  </div>
                </div>
                <div>
                  <ConditionBadge condition={normalizeCondition(p.condition)} />
                  <small>{p.warrantyDays} días de garantía</small>
                </div>
                <ProductPrice product={p} />
                <div>
                  {grouped ? <strong>{available} de {units.length} disponibles</strong> : <StatusBadge status={p.status} />}
                  <small>{grouped ? `${published} publicadas` : p.isPublished ? "Publicado" : "Borrador"}</small>
                </div>
                {!grouped && unitActions(p)}
              </div>
              {p.deviceType === "airpods" && p.headphoneOrigin && /-\d{3}$/.test(p.id) && (
                <div className="lot-actions">
                  <Button variant="secondary" disabled={!available} onClick={() => setLot({units, mode:"price"})}>Editar precio</Button>
                  <Button variant="secondary" disabled={!available} onClick={() => setLot({units, mode:"discount"})}>{p.salePrice == null ? "Aplicar descuento" : "Editar descuento"}</Button>
                  <Button variant="gold" onClick={() => setLot({units, mode:"stock"})}>Agregar existencias</Button>
                </div>
              )}
              {grouped && (
                <details className="product-batch">
                  <summary>Ver unidades ({units.length})</summary>
                  <div className="product-batch-scroll">
                    {units.map(unit => (
                      <div className="product-unit" key={unit.id}>
                        <strong>{unit.id}</strong>
                        <StatusBadge status={unit.status} />
                        <span>{unit.isPublished ? "Publicado" : "Borrador"}</span>
                        {unitActions(unit)}
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </section>
          )
        })}
      </article>
      {lot && <AirPodsLotDialog action={lot} close={() => setLot(null)} saved={message => {
        setLot(null)
        setBatchMessage(message)
        void refresh().catch(() => showToast("Actualiza la lista para ver los cambios.", "error"))
      }} />}
      {modal && createPortal(
        <div className="modal-backdrop" onMouseDown={handleCloseModal}>
          <div
            className="product-modal product-modal-wide"
            role="dialog"
            aria-modal="true"
            aria-label={isEditing ? "Editar producto" : "Agregar producto"}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <header>
              <div>
                <span className="eyebrow">
                  {isEditing ? "Edición de unidad" : "Nuevo registro"}
                </span>
                <h2>{isEditing ? "Editar producto" : "Agregar producto"}</h2>
                <p>
                  Completa la información por unidad. Condición y disponibilidad
                  son independientes.
                </p>
              </div>
              <button
                className="modal-close"
                disabled={saving || photoBusy}
                onClick={handleCloseModal}
                aria-label="Cerrar formulario"
              >
                <Icon name="close" />
              </button>
            </header>
            <form onSubmit={handleSubmit}>
              <fieldset className="product-form-fields" disabled={saving || photoBusy}>
              {errors.form && (
                <div className="form-banner-error" role="alert">
                  <Icon name="info" size={16} />
                  <span>{errors.form}</span>
                </div>
              )}
              <section className="form-section">
                <h3>Información general</h3>
                <div className="form-grid">
                  <ReferenceSelector form={form} errors={errors} onChange={updateReference} />
                  {isAirPods && !isEditing && (
                    <Field label="Cantidad de AirPods" required>
                      <input type="number" name="quantity" min={1} max={100} step={1} required
                        inputMode="numeric" value={quantityInput} aria-describedby="batch-info"
                        onChange={(event) => setQuantityInput(event.target.value)} />
                      <small id="batch-info">
                        {batch ? "Se crearán unidades individuales de " + form.id + "-001 a " + form.id + "-" +
                          String(quantity).padStart(3, "0") + ". El precio y las fotos se aplicarán a cada unidad."
                          : "De 1 a 100 unidades iguales por registro."}
                      </small>
                    </Field>
                  )}
                  <Field
                    label={batch ? "Código base" : "Código interno"}
                    error={errors.id}
                    name="id"
                    value={form.id}
                    onChange={handleFieldChange}
                  >
                    <input
                      name="id"
                      value={form.id}
                      onChange={handleFieldChange}
                      readOnly={isEditing}
                      maxLength={batch ? 36 : 40}
                    />
                  </Field>
                  {batch && <p className="col-span-full text-sm text-zinc-400">
                    El código base se genera automáticamente. Puedes dejarlo como está.
                  </p>}
                </div>
              </section>
              <section className="form-section">
                <h3>Condición y garantía</h3>
                <div className="form-grid">
                  <Field
                    label="Condición comercial"
                    required
                    error={errors.condition}
                  >
                    <select
                      name="condition"
                      value={form.condition}
                      onChange={handleFieldChange}
                      required
                    >
                      {DEVICE_CONDITIONS.map((item) => (
                        <option value={item} key={item}>
                          {CONDITION_LABELS[item]}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field
                    label="Nota de condición (opcional)"
                    name="conditionNote"
                    placeholder="Ej. Excelente"
                    value={form.conditionNote}
                    onChange={handleFieldChange}
                  />
                  <Field
                    label="Garantía comercial (días)"
                    name="warrantyDays"
                    type="number"
                    min={1}
                    required
                    value={form.warrantyDays}
                    onChange={handleFieldChange}
                    error={errors.warrantyDays}
                  />
                  <Field
                    label="Estado físico"
                    name="physicalCondition"
                    placeholder="Ej. Excelente"
                    required
                    value={form.physicalCondition}
                    onChange={handleFieldChange}
                    error={errors.physicalCondition}
                  />
                </div>
              </section>
              <section className="form-section">
                <h3>Información comercial</h3>
                <div className="form-grid">
                  <Field
                    label="Precio regular (MXN)"
                    name="price"
                    type="number"
                    min={1}
                    step="1"
                    placeholder="0"
                    required
                    value={form.price}
                    onChange={handleFieldChange}
                    error={errors.price}
                  />
                  <Field
                    label="Precio de oferta (MXN, opcional)"
                    name="salePrice"
                    type="number"
                    min={1}
                    step="1"
                    placeholder="Sin oferta"
                    value={form.salePrice}
                    onChange={handleFieldChange}
                    error={errors.salePrice}
                  />
                  <p className="form-section-copy">
                    {form.salePrice.trim() && Number(form.salePrice) > 0 && Number(form.salePrice) < Number(form.price)
                      ? `El cliente verá un ahorro de ${mxn(Number(form.price) - Number(form.salePrice))}. `
                      : ""}
                    Deja vacío el precio de oferta para mostrar solo el precio regular.
                  </p>
                  <p>
                    Disponibilidad: {form.status}. Administra reservas desde
                    Inventario y ventas desde Pedidos.
                  </p>
                </div>
              </section>
              <section className="form-section">
                <h3>Revisión técnica</h3>
                <div className="form-grid">
                  <Field
                    label={isAirPods ? "Salud de batería (%, opcional)" : "Salud de batería (%)"}
                    name="battery"
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    required={!isAirPods}
                    value={form.battery}
                    onChange={handleFieldChange}
                    error={errors.battery}
                  />
                  {!isAirPods && (
                    <>
                      <Field label="Identificación biométrica">
                        <select name="biometric" value={form.biometric} onChange={handleFieldChange}>
                          <option>Face ID</option>
                          <option>Touch ID</option>
                          <option>No aplica</option>
                        </select>
                      </Field>
                      <Field
                        label="Estado de pantalla"
                        error={errors.screenCondition}
                        name="screenCondition"
                        placeholder="Ej. Original · Sin detalles"
                        value={form.screenCondition}
                        onChange={handleFieldChange}
                      />
                    </>
                  )}
                  <Field
                    label={isAirPods ? "Audio y micrófonos" : "Funcionamiento de cámaras"}
                    error={errors.cameraStatus}
                    name="cameraStatus"
                    placeholder="Ej. Funcionamiento correcto"
                    value={form.cameraStatus}
                    onChange={handleFieldChange}
                  />
                  {!isAirPods && <Field
                    label="Estado de liberación"
                    name="unlockStatus"
                    required
                    value={form.unlockStatus}
                    onChange={handleFieldChange}
                    error={errors.unlockStatus}
                  />}
                  <Field
                    label="Accesorios incluidos"
                    name="accessories"
                    placeholder="Ej. Cable USB-C"
                    value={form.accessories}
                    onChange={handleFieldChange}
                  />
                </div>
                <Field
                  label="Historial conocido de reparaciones o piezas"
                  name="repairHistory"
                  value={form.repairHistory}
                  onChange={handleFieldChange}
                >
                  <textarea
                    name="repairHistory"
                    rows={3}
                    value={form.repairHistory}
                    onChange={handleFieldChange}
                    placeholder="Describe reparaciones conocidas o indica que no hay historial"
                  />
                </Field>
                <label className="check-row form-check">
                  <input
                    type="checkbox"
                    name="techInfoVerified"
                    checked={form.techInfoVerified}
                    onChange={handleFieldChange}
                  />
                  <span>
                    La información técnica de este equipo está verificada. Si no
                    se marca, se mostrará como no verificada en la ficha.
                  </span>
                </label>
                {isAirPods && form.headphoneOrigin === "replica" && (
                  <label className="check-row form-check">
                    <input type="checkbox" name="sameFunctionsVerified"
                      checked={form.techInfoVerified && form.sameFunctionsVerified}
                      disabled={!form.techInfoVerified} onChange={handleFieldChange} />
                    <span>Comprobé que esta unidad ofrece todas las funciones que el modelo original. Mostrar esta información en la ficha.</span>
                  </label>
                )}
              </section>
              <section className="form-section">
                <h3>Verificación comercial obligatoria</h3>
                <p className="form-section-copy">
                  {commercialConfig.policies.notRefurbishedText}{" "}
                  {commercialConfig.policies.noReplacedPartsText} Confirma ambas
                  condiciones por unidad antes de publicar.
                </p>
                <label
                  className={`check-row form-check${
                    errors.verifiedNotRefurbished ? " field-error" : ""
                  }`}
                >
                  <input
                    type="checkbox"
                    name="verifiedNotRefurbished"
                    checked={form.verifiedNotRefurbished}
                    onChange={handleFieldChange}
                  />
                  <span>Verificado: este equipo no es reacondicionado.</span>
                </label>
                {errors.verifiedNotRefurbished && (
                  <em className="field-error-msg">
                    {errors.verifiedNotRefurbished}
                  </em>
                )}
                <label
                  className={`check-row form-check${
                    errors.verifiedNoReplacedParts ? " field-error" : ""
                  }`}
                >
                  <input
                    type="checkbox"
                    name="verifiedNoReplacedParts"
                    checked={form.verifiedNoReplacedParts}
                    onChange={handleFieldChange}
                  />
                  <span>
                    Verificado: este equipo no tiene piezas reemplazadas.
                  </span>
                </label>
                {errors.verifiedNoReplacedParts && (
                  <em className="field-error-msg">
                    {errors.verifiedNoReplacedParts}
                  </em>
                )}
              </section>
              <section className="form-section">
                <h3>Descripción y observaciones</h3>
                <Field
                  label="Descripción"
                  name="description"
                  value={form.description}
                  onChange={handleFieldChange}
                >
                  <textarea
                    name="description"
                    rows={3}
                    value={form.description}
                    onChange={handleFieldChange}
                    placeholder="Resumen comercial del equipo"
                  />
                </Field>
                <Field
                  label="Observaciones"
                  name="observations"
                  value={form.observations}
                  onChange={handleFieldChange}
                >
                  <textarea
                    name="observations"
                    rows={3}
                    value={form.observations}
                    onChange={handleFieldChange}
                    placeholder="Notas internas o para el cliente"
                  />
                </Field>
              </section>
              <section className="form-section">
                <h3>Fotos reales del equipo (opcional)</h3>
                <PhotoManager
                  product={editedProduct}
                  onChanged={refresh}
                  files={pendingPhotos}
                  onFilesChange={setPendingPhotos}
                  disabled={saving}
                  onBusyChange={setPhotoBusy}
                />
              </section>
              <footer className="product-form-actions">
                <Button
                  variant="secondary"
                  type="button"
                  onClick={handleCloseModal}
                >
                  Cancelar
                </Button>
                <Button
                  variant="secondary"
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave(false)}
                >
                  Guardar borrador
                </Button>
                <Button type="submit" variant="gold" disabled={saving}>
                  {saving
                    ? batch && pendingPhotos.length ? "Fotos completadas " + progress + " de " + quantity : "Guardando…"
                    : isEditing
                      ? "Guardar y publicar"
                      : batch ? "Publicar " + quantity + " AirPods" : "Crear y publicar"}
                </Button>
              </footer>
              </fieldset>
            </form>
          </div>
        </div>,
        document.body,
      )}
      {toast && (
        <div className={`toast toast-${toastTone}`}>
          <Icon name={toastTone === "ok" ? "check" : "info"} />
          {toast}
        </div>
      )}
    </div>
  )
}
