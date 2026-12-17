import { test } from "node:test"
import assert from "node:assert/strict"
import { periodRange, summarize } from "../../src/utils/finance.ts"

test("month boundaries use Mexico time, voids and missing costs never inflate profit", () => {
  const sale = { soldAt:"2026-12-01T05:59:59Z", finalPrice:1000, unitCost:700 }
  const results = summarize([sale, {...sale, unitCost:null}, {...sale,voidedAt:"2026-12-02"},
    {...sale,soldAt:"2026-12-01T06:00:00Z"}],"2026-11-01","2026-11-30")
  assert.equal(results.revenue,2000)
  assert.equal(results.profit,300)
  assert.equal(results.missing,1)
  assert.equal(results.voids,1)
  assert.deepEqual(results.groups,[["2026-11-30",2000]])
})
test("weeks start on Monday even across years", () => {
  assert.deepEqual(periodRange("Semana","2027-01-03"), { from:"2026-12-28",to:"2027-01-03" })
})
