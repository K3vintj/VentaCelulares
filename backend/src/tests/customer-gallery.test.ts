import test from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { addReference, galleryBytes, galleryLimit, listGallery, removeReference } from "../catalog/customer-gallery.js"

function galleryFixture() {
  const keys = new Set<string>()
  const bucket = {
    list: async (folder: string) => {
      assert.equal(folder, "customer-gallery")
      return { data: [...keys].map((path) => ({ name: path.slice(folder.length + 1) })) }
    },
    getPublicUrl: (path: string) => ({ data: { publicUrl: "https://example.invalid/" + path } }),
    upload: async (path: string) => {
      assert.match(path, /^customer-gallery\/[a-f0-9-]+\.jpg$/)
      keys.add(path)
      return {}
    },
    remove: async ([key]: string[]) => {
      assert.ok(keys.delete(key!))
      return {}
    },
  }
  return bucket as unknown as Parameters<typeof listGallery>[0]
}

test("gallery publishes and removes only its own files", async () => {
  const bucket = galleryFixture()
  const photo = await readFile(new URL("../../../public/logo-alexxzino.jpg", import.meta.url))
  const { id } = await addReference(bucket, "image/jpeg", photo)
  assert.deepEqual((await listGallery(bucket)).photos, [{ id, url: "https://example.invalid/customer-gallery/" + id }])
  await assert.rejects(removeReference(bucket, "../product/" + id), { status: 400 })
  await removeReference(bucket, id)
  assert.equal((await listGallery(bucket)).photos.length, 0)
})

test("gallery rejects invalid images, oversize uploads and a full gallery", async () => {
  const bucket = galleryFixture()
  const photo = await readFile(new URL("../../../public/logo-alexxzino.jpg", import.meta.url))
  await assert.rejects(addReference(bucket, "image/svg+xml", photo), { status: 400 })
  await assert.rejects(addReference(bucket, "image/jpeg", Buffer.from("invalid image")), { status: 400 })
  await assert.rejects(addReference(bucket, "image/jpeg", Buffer.concat([photo, Buffer.alloc(galleryBytes), photo])), { status: 413 })
  for (let i = 0; i < galleryLimit; i++) await addReference(bucket, "image/jpeg", photo)
  await assert.rejects(addReference(bucket, "image/jpeg", photo), { status: 409 })
})
