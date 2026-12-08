import { Field } from "@/components/ui"
import { ProductImage } from "@/components/ProductImage"
import { useData } from "@/hooks/useData"
import { api } from "@/services/api"
import type { LibraryModel } from "@/types/models"
import type { ProductFormErrors, ProductFormValues } from "@/types/product-form"
import { commercialConfig } from "@/config/commercial"

export function ReferenceSelector({ form, errors, onChange }: {
  form: ProductFormValues
  errors: ProductFormErrors
  onChange: (patch: Partial<ProductFormValues>) => void
}) {
  const { data, loading, error, reload } = useData(api.productLibrary)
  const models = data?.models || []
  const airPodsModels = data?.airPods || []
  const airPods = airPodsModels.find((item) => item.name === form.name)
  const isAirPods = form.deviceType === "airpods"
  const model = models.find((item) => item.id === form.referenceVariantId?.split("/")[0])
  const color = model?.colors.find((item) => item.id === form.referenceVariantId?.split("/")[1])
  const selectModel = (selected: LibraryModel) => {
    const selectedColor = selected.colors.find((item) => item.name === form.color) || selected.colors[0]!
    onChange({
      name: selected.name, deviceType: "iphone", color: selectedColor.name, referenceVariantId: `${selected.id}/${selectedColor.id}`,
      storage: selected.storage.includes(form.storage) ? form.storage : selected.storage[0]!,
      ...(isAirPods ? { battery: "", screenCondition: "", cameraStatus: "", unlockStatus: commercialConfig.policies.unlockedStatusLabel, biometric: "Face ID", techInfoVerified: false } : {}),
    })
  }
  return (
    <div className="reference-selector">
      <p className="form-section-copy">{isAirPods
        ? "Selecciona el estuche correspondiente y agrega fotos reales de la unidad al final del formulario."
        : "Los iPhone usan una imagen de biblioteca por modelo y color. Puedes agregar fotos reales al final del formulario."}</p>
      {loading && <p role="status">Cargando modelos y colores verificados…</p>}
      {error && <p className="form-banner-error" role="alert">{error} <button className="text-link" type="button" onClick={() => void reload()}>Reintentar biblioteca</button></p>}
      <div className="form-grid">
        <Field label="Modelo" required error={errors.name}>
            <select required value={isAirPods ? form.name : model?.id || ""} onChange={(event) => {
              const selectedAirPods = airPodsModels.find((item) => item.name === event.target.value)
              if (selectedAirPods) {
                onChange({
                  name: selectedAirPods.name, deviceType: "airpods", color: "Blanco", storage: selectedAirPods.cases[0] || "", referenceVariantId: null,
                  battery: "", screenCondition: "No aplica", cameraStatus: "", unlockStatus: "No aplica", biometric: "No aplica",
                  techInfoVerified: false,
                })
                return
              }
              const selected = models.find((item) => item.id === event.target.value)
              if (selected) selectModel(selected)
            }}>
              <option value="">Selecciona un modelo</option>
              {[12, 13, 14, 15, 16, 17, 18].map((generation) => <optgroup key={generation} label={`Generación ${generation}`}>
                {models.filter((item) => item.generation === generation).map((item) => <option key={item.id} value={item.id} disabled={!item.available}>{item.name}{!item.available ? " · Imagen no disponible" : ""}</option>)}
              </optgroup>)}
              {airPodsModels.length > 0 && <optgroup label="AirPods">
                {airPodsModels.map((item) => <option key={item.name}>{item.name}</option>)}
              </optgroup>}
            </select>
        </Field>
        <Field label="Color" required error={errors.color}>
          <select required disabled={!model} value={isAirPods ? "Blanco" : color?.id || ""} onChange={(event) => {
            const selected = model?.colors.find((item) => item.id === event.target.value)
            if (model && selected) onChange({ color: selected.name, referenceVariantId: `${model.id}/${selected.id}` })
          }}>
            <option value="">Selecciona un color</option>
            {isAirPods && <option>Blanco</option>}
            {model?.colors.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </Field>
        <Field label={isAirPods ? "Estuche de carga" : "Almacenamiento"} required error={errors.storage}>
          <select required disabled={!model && !airPods} value={form.storage} onChange={(event) => onChange({ storage: event.target.value })}>
            {(airPods?.cases || model?.storage || [form.storage]).map((value) => <option key={value}>{value}</option>)}
          </select>
        </Field>
      </div>
      {model && color && (
        <div className="reference-preview">
          <ProductImage src={color.imageUrl} kind="reference" alt={`${model.name}, ${color.name}`} loading="eager" />
          <div>
            <span className="eyebrow">Imagen preestablecida</span>
            <h4>{model.name}</h4>
            <p className="reference-color"><i style={{ backgroundColor: color.hex }} />{color.name}</p>
            <p>{model.cameraLayout} · {model.displayInches} pulgadas</p>
            <p>{model.material}</p>
            <small>Se reutiliza esta imagen sin subir archivos. Las fotos reales de la unidad se pueden agregar como complemento.</small>
          </div>
        </div>
      )}
      {errors.referenceVariantId && <p className="field-error-msg" role="alert">{errors.referenceVariantId}</p>}
    </div>
  )
}
