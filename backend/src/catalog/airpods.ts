import library from "./airpods-library.json" with { type: "json" }

const photos = new Map(library.photos.map((photo) => [photo.id, photo.imageUrl]))
export const AIRPODS_MODELS = library.models.map((model) => ({
  id: model.id,
  name: model.name,
  cases: model.variants.map((variant) => variant.chargingCase),
  variants: model.variants.map((variant) => ({
    id: `${model.id}/${variant.id}`,
    chargingCase: variant.chargingCase,
    imageUrl: photos.get(variant.photo)!,
  })),
}))

export function getAirPodsModel(name: string) {
  return AIRPODS_MODELS.find((model) => model.name.toLowerCase() === name.trim().toLowerCase())
}

export function resolveAirPodsReference(id: string) {
  const model = AIRPODS_MODELS.find((item) => item.id === id.split("/")[0])
  const variant = model?.variants.find((item) => item.id === id)
  if (!model || !variant) return null
  return {
    id,
    model: { name: model.name, storage: [variant.chargingCase] },
    color: { name: "Blanco" },
    url: variant.imageUrl,
  }
}
