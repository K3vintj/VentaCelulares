import type { SupabaseClient } from "@supabase/supabase-js"

type Bucket = ReturnType<SupabaseClient["storage"]["from"]>
const folder = "customer-gallery"
const photoName = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.jpg$/
export const galleryLimit = 12
export const galleryBytes = 2 * 1024 * 1024

export class GalleryError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

export async function listGallery(bucket: Bucket) {
  const { data, error } = await bucket.list(folder, {
    limit: 100, sortBy: { column: "created_at", order: "desc" },
  })
  if (error) throw new GalleryError(502, "No se pudieron cargar las referencias.")
  const photos = data.filter(({ name }) => photoName.test(name)).map(({ name }) => ({
    id: name,
    url: bucket.getPublicUrl(`${folder}/${name}`).data.publicUrl,
  }))
  return { photos, limit: galleryLimit }
}

export async function addReference(bucket: Bucket, mime: string | undefined, bytes: Uint8Array) {
  if (mime !== "image/jpeg" || !(bytes instanceof Uint8Array) || bytes.length < 12 ||
      bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255 ||
      bytes.at(-2) !== 255 || bytes.at(-1) !== 217) {
    throw new GalleryError(400, "La referencia debe ser una imagen JPEG.")
  }
  if (bytes.length > galleryBytes) throw new GalleryError(413, "La imagen supera los 2 MB.")
  const { photos } = await listGallery(bucket)
  if (photos.length >= galleryLimit) throw new GalleryError(409, "Retira una referencia antes de agregar otra.")
  const id = `${crypto.randomUUID()}.jpg`
  const { error } = await bucket.upload(`${folder}/${id}`, bytes, { contentType: mime, upsert: false })
  if (error) throw new GalleryError(502, "No se pudo publicar la referencia.")
  return { id }
}

export async function removeReference(bucket: Bucket, id: string) {
  if (!photoName.test(id)) throw new GalleryError(400, "Referencia inválida.")
  const { error } = await bucket.remove([`${folder}/${id}`])
  if (error) throw new GalleryError(502, "No se pudo retirar la referencia.")
  return { ok: true }
}
