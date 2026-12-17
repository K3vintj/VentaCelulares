import { State } from "@/components/admin/AdminUi"
import { Button } from "@/components/ui"
import { useData } from "@/hooks/useData"
import { api } from "@/services/api"
import { useEffect, useState } from "react"

// Re-encode pixels only. Camera metadata and the original filename stay on the device.
async function preparePhoto(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024)
    throw new Error("Elige una imagen JPG, PNG o WebP de hasta 10 MB.")
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement("canvas")
  try {
    const scale = Math.min(1, 1440 / Math.max(bitmap.width, bitmap.height))
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext("2d")
    if (!context) throw new Error("No se pudo preparar la foto.")
    context.fillStyle = "#fff"
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  } finally {
    bitmap.close()
  }
  const photo = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85))
  if (!photo || photo.size > 2 * 1024 * 1024) throw new Error("Elige una foto más pequeña.")
  return photo
}

export function GallerySettings() {
  const { data, error, loading, reload } = useData(api.gallery)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const [preview, setPreview] = useState<{ photo: Blob; url: string } | null>(null)
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url) }, [preview])

  async function run(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setMessage("")
    try {
      await action()
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "No se pudo completar la operación.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="settings-card">
      <header className="settings-card-heading">
        <h2>Referencias de clientes</h2>
        <p>Estas fotos se muestran al final de cada ficha de iPhone. Usa solo fotos autorizadas y oculta teléfonos, direcciones y datos de pago antes de subirlas.</p>
      </header>
      <State loading={loading} error={error} retry={reload} />
      {message && <p role="status">{message}</p>}
      {data && !error && <>
        <p className="text-sm text-[var(--muted)]">{data.photos.length} de {data.limit} fotos publicadas</p>
        {data.photos.length > 0 && (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {data.photos.map((item, i) => (
              <div key={item.id} className="grid gap-2">
                <img src={item.url} alt={`Referencia ${i + 1}`} className="aspect-square w-full rounded-xl bg-black object-contain" />
                <Button variant="secondary" disabled={busy || loading} aria-label={`Retirar referencia ${i + 1}`} onClick={() => {
                  if (!window.confirm("¿Retirar esta foto de todas las fichas de iPhone y eliminarla de la galería?")) return
                  void run(async () => {
                    await api.removeReference(item.id)
                    setMessage("Referencia retirada.")
                    await reload()
                  })
                }}>Retirar</Button>
              </div>
            ))}
          </div>
        )}
        {data.photos.length < data.limit && (preview ? (
          <form className="grid gap-4" onSubmit={(event) => {
            event.preventDefault()
            void run(async () => {
              await api.addReference(preview.photo)
              setPreview(null)
              setMessage("Referencia publicada.")
              await reload()
            })
          }}>
            <img src={preview.url} alt="Vista previa de la referencia" className="max-h-80 max-w-full rounded-xl object-contain" />
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" required className="mt-1 accent-[var(--gold)]" />
              Tengo permiso para publicar esta foto y revisé que no exponga datos privados.
            </label>
            <div className="flex flex-wrap gap-3">
              <Button type="submit" disabled={busy || loading}>Publicar referencia</Button>
              <Button variant="secondary" disabled={busy} onClick={() => setPreview(null)}>Cancelar</Button>
            </div>
          </form>
        ) : (
          <label className="grid min-w-0 gap-3 text-sm">
            Agregar foto · JPG, PNG o WebP de hasta 10 MB
            <input type="file" className="max-w-full file:mr-3 file:cursor-pointer file:rounded-lg file:bg-white file:px-4 file:py-3 file:text-black" accept="image/jpeg,image/png,image/webp"
              disabled={busy || loading} onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ""
                if (file) void run(async () => {
                  const photo = await preparePhoto(file)
                  setPreview({ photo, url: URL.createObjectURL(photo) })
                })
              }} />
          </label>
        ))}
      </>}
    </section>
  )
}
