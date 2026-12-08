export const AIRPODS_MODELS = [
  { name: "AirPods 3", cases: ["Lightning", "MagSafe (Lightning)"] },
  { name: "AirPods Pro 2", cases: ["MagSafe (Lightning)", "MagSafe (USB-C)"] },
] as const

export function getAirPodsModel(name: string) {
  return AIRPODS_MODELS.find((model) => model.name.toLowerCase() === name.trim().toLowerCase())
}
