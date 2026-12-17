import type { FinancialSale } from "../types/models"

const clock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Mexico_City",
  dateStyle: "short",
  timeStyle: "medium",
})
export function mexicoTime(value: string | Date) {
  return clock.format(new Date(value)).replace(" ", "T")
}

export function periodRange(period: string, today: string) {
  const current = new Date(today + "T00:00:00Z")
  if (period === "Semana")
    current.setUTCDate(current.getUTCDate() - ((current.getUTCDay() + 6) % 7))
  if (period === "Mes") current.setUTCDate(1)
  if (period === "Año") current.setUTCMonth(0, 1)
  return { from: current.toISOString().slice(0, 10), to: today }
}

export function summarize(sales: FinancialSale[], from: string, to: string) {
  const items = sales.filter((s) => {
    const day = mexicoTime(s.soldAt).slice(0, 10)
    return day >= from && day <= to
  })
  let revenue = 0,
    profit = 0,
    missing = 0,
    voids = 0
  const groups = new Map<string, number>()
  for (const sale of items) {
    if (sale.voidedAt) {
      voids++
      continue
    }
    revenue += sale.finalPrice
    if (sale.unitCost == null) missing++
    else profit += sale.finalPrice - sale.unitCost
    const key = mexicoTime(sale.soldAt).slice(
      0,
      from.slice(0, 7) === to.slice(0, 7) ? 10 : 7,
    )
    groups.set(key, (groups.get(key) ?? 0) + sale.finalPrice)
  }
  return {
    items,
    revenue,
    profit,
    missing,
    voids,
    count: items.length - voids,
    groups: [...groups].sort(([a], [b]) => a.localeCompare(b)),
  }
}
