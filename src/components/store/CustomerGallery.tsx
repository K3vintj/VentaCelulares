import { Icon } from "@/components/ui"
import { useData } from "@/hooks/useData"
import { api } from "@/services/api"
import { useRef, useState } from "react"

export function CustomerGallery() {
  const { data } = useData(api.gallery)
  const dialog = useRef<HTMLDialogElement>(null)
  const [index, setIndex] = useState(0)
  const photos = data?.photos
  if (!photos?.length) return null
  const move = (step: number) => setIndex((i) => (i + step + photos.length) % photos.length)

  return (
    <section aria-labelledby="gallery-title" className={`mx-auto max-w-[1400px] border-t border-[var(--line)] px-[clamp(20px,4vw,56px)] py-10 ${photos.length === 1 ? "flex items-center justify-between gap-4" : ""}`}>
      <div>
        <span className="eyebrow">Referencias</span>
        <h2 id="gallery-title" className="mt-3 text-2xl font-medium tracking-tight sm:text-3xl">Nuestros clientes</h2>
      </div>
      <div className={photos.length === 1 ? "grid w-28 shrink-0 sm:w-44" : "mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4"}>
        {photos.map((photo, i) => (
          <button key={photo.id} type="button" aria-label={`Ampliar referencia ${i + 1}`}
            className="group relative aspect-square overflow-hidden rounded-2xl border border-[var(--line)] bg-black hover:border-[var(--gold)]"
            onClick={() => { setIndex(i); dialog.current?.showModal() }}>
            <img src={photo.url} loading="lazy" alt="" className="size-full object-contain motion-safe:transition-transform motion-safe:group-hover:scale-105" />
            <span className="absolute right-3 bottom-3 grid size-9 place-items-center rounded-full bg-black/75 text-[var(--gold)]"><Icon name="arrow" size={16} /></span>
          </button>
        ))}
      </div>
      <dialog ref={dialog} className="fixed inset-0 m-auto max-w-[94vw] rounded-2xl border border-[var(--line)] bg-[var(--background)] text-[var(--paper)] backdrop:bg-black/85"
        aria-label="Referencias de clientes" onKeyDown={(e) => {
          if (e.key === "ArrowRight") move(1)
          if (e.key === "ArrowLeft") move(-1)
        }}>
        <div className="flex items-center justify-between gap-3 px-3 py-2">
          <span className="text-sm" aria-live="polite">{index + 1} de {photos.length}</span>
          <div className="flex">
            {photos.length > 1 && <>
              <button className="grid size-11 rotate-180 place-items-center" aria-label="Anterior" onClick={() => move(-1)}><Icon name="chevron" /></button>
              <button className="grid size-11 place-items-center" aria-label="Siguiente" onClick={() => move(1)}><Icon name="chevron" /></button>
            </>}
            <button className="grid size-11 place-items-center" aria-label="Cerrar" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
          </div>
        </div>
        <img className="max-h-[75dvh] max-w-full object-contain" src={photos[index].url} alt={`Referencia de cliente ${index + 1}`} />
      </dialog>
    </section>
  )
}
