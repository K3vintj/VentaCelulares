import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import sharp from "sharp";

const models = JSON.parse(await readFile("backend/src/catalog/iphone-library.json", "utf8"));
const { assets } = JSON.parse(await readFile("docs/product-library/sources.json", "utf8"));
const airPods = JSON.parse(await readFile("backend/src/catalog/airpods-library.json", "utf8"));
assert.equal(models.length, 28);
assert.equal(assets.length, 126);
const variantIds = new Set(), paths = new Set();
let bytes = 0;
for (const model of models) {
  assert(model.colors.length && model.storage.length, model.id);
  for (const color of model.colors) {
    const id = `${model.id}/${color.id}`;
    assert(!variantIds.has(id), `Duplicate variant: ${id}`);
    variantIds.add(id);
    const source = assets.find((item) => item.variantId === id);
    assert(source && source.sourceUrl === color.sourceImageUrl && source.assetUrl === color.imageUrl, id);
    assert.equal(new URL(source.sourceUrl).hostname, "www.apple.com");
    assert.equal(source.opaquePixelChanges, 0);
    await checkPhoto(color.imageUrl, source);
  }
}
const photoIds = new Set(airPods.photos.map((photo) => photo.id));
assert.equal(photoIds.size, airPods.photos.length);
const usedPhotos = new Set();
for (const model of airPods.models) {
  assert(model.variants.length > 0, model.name);
  assert.equal(new Set(model.variants.map((variant) => variant.chargingCase)).size, model.variants.length);
  for (const variant of model.variants) {
    const variantId = `${model.id}/${variant.id}`;
    assert(!variantIds.has(variantId), `Duplicate variant: ${variantId}`);
    assert(photoIds.has(variant.photo), `Missing AirPods photo: ${variantId}`);
    variantIds.add(variantId);
    usedPhotos.add(variant.photo);
  }
}
assert.deepEqual(usedPhotos, photoIds);
for (const photo of airPods.photos) {
  assert.equal(new URL(photo.sourcePage).hostname, "support.apple.com");
  assert.equal(new URL(photo.sourceUrl).hostname, "cdsassets.apple.com");
  await checkPhoto(photo.imageUrl, photo);
}
assert.equal((await readdir("public/product-library")).filter((file) => file.endsWith(".webp")).length, paths.size);
console.log(`Verified library: ${models.length + airPods.models.length} models, ${variantIds.size} variants and ${paths.size} photos, ${(bytes / 1024 / 1024).toFixed(1)} MiB. All hashes, formats and provenance match.`);

async function checkPhoto(imageUrl, source) {
  assert.match(imageUrl, /^\/product-library\/[a-z0-9-]+-v\d+\.webp$/);
  assert(!paths.has(imageUrl), `Duplicate photo path: ${imageUrl}`);
  paths.add(imageUrl);
  const data = await readFile(`public${imageUrl}`);
  assert.equal(createHash("sha256").update(data).digest("hex"), source.assetSha256, `Photo changed: ${imageUrl}`);
  assert.equal(data.length, source.bytes);
  const metadata = await sharp(data).metadata();
  assert.equal(metadata.format, "webp");
  assert(metadata.hasAlpha && metadata.width === source.width && metadata.height === source.height, imageUrl);
  bytes += data.length;
}
