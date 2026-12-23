import test from "node:test"
import assert from "node:assert/strict"
import worker from "../../cloudflare/worker.ts"

const origin = "https://shop.example"
const valid = { success: true, hostname: "shop.example", action: "login" }
const timeout = new DOMException("timeout", "TimeoutError")
const rejected = code => ({ success: false, "error-codes": [code] })
for (const [name, responses, status, action = "login"] of [
  ["missing secret", [], 503],
  ["timeout then success", [timeout, valid], 200],
  ["two timeouts", [timeout, timeout], 503],
  ["temporary outage", [502, valid], 200],
  ["persistent outage", [503, 503], 503],
  ["internal error", [rejected("internal-error"), valid], 200],
  ["bad secret", [rejected("invalid-input-secret")], 503],
  ["expired", [rejected("timeout-or-duplicate")], 403],
  ["wrong hostname", [{ ...valid, hostname: "other.example" }], 403],
  ["wrong action", [valid], 403, "order"],
  ["order", [{ ...valid, action: "order" }], 200, "order"],
  ["login", [valid], 200],
  ["malformed", [{}], 503],
  ["provider rejection", [400], 503],
  ["invalid token after timeout", [timeout, rejected("invalid-input-response")], 403],
  ["order retry", [502, { ...valid, action: "order" }], 200, "order"],
  ["network error", [new TypeError("network"), valid], 200],
  ["secret missing at provider", [rejected("missing-input-secret")], 503],
]) {
  test(name, async t => {
    const keys = []
    let forwarded = 0
    const endpoint = "https://example.supabase.co/functions/v1/store-api"
    t.mock.method(globalThis, "fetch", async (url, options) => {
      if (url.startsWith(endpoint + "/")) {
        forwarded++
        return Response.json({ ok: true })
      }
      const reply = responses[keys.length]
      keys.push(options.body.get("idempotency_key"))
      if (reply instanceof Error) throw reply
      if (typeof reply === "number") return new Response(null, { status: reply })
      return Response.json(reply)
    })
    const path = action === "login" ? "/api/auth/login" : "/api/orders"
    const response = await worker.fetch(new Request(origin + path, {
      method: "POST",
      headers: { Origin: origin, "X-Requested-With": "VentaCelulares", "X-Turnstile-Token": "test" },
    }), {
      TURNSTILE_SECRET: responses.length ? "fake" : "",
      STORE_API_URL: endpoint, STORE_GATEWAY_SECRET: "x".repeat(32),
    })
    assert.equal(response.status, status)
    assert.equal(keys.length, responses.length)
    if (keys.length) assert.ok(keys[0] && keys.every(key => key === keys[0]))
    assert.equal(forwarded, status === 200 ? 1 : 0)
  })
}
