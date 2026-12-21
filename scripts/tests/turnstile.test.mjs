import test from "node:test"
import assert from "node:assert/strict"
import worker from "../../cloudflare/worker.ts"

const origin = "https://example.com"
const env = {
  STORE_API_URL: "https://test.supabase.co/functions/v1/store-api",
  STORE_GATEWAY_SECRET: "x".repeat(32),
  TURNSTILE_SECRET: "test-secret",
}

for (const [path, action] of [["auth/login", "login"], ["orders", "order"]]) {
  test("Turnstile " + action, async (t) => {
    function submit(token, suffix = "") {
      return worker.fetch(new Request(origin + "/api/" + path + suffix, {
        method: "POST",
        headers: { Origin: origin, "X-Requested-With": "VentaCelulares", "X-Turnstile-Token": token },
      }), env)
    }
    let forwarded = 0
    const valid = { success: true, hostname: "example.com", action }
    let result
    const mock = t.mock.method(globalThis, "fetch", async (url, options) => {
      if (url === "https://challenges.cloudflare.com/turnstile/v0/siteverify") {
        assert.equal(options.body.get("response"), "test")
        if (!result) throw new Error("timeout")
        return Response.json(result)
      }
      forwarded++
      assert.equal(options.headers.has("X-Turnstile-Token"), false)
      return Response.json({ ok: true })
    })
    assert.equal((await submit("")).status, 403)
    assert.equal((await submit("x".repeat(2049), "/")).status, 403)
    assert.equal(mock.mock.callCount(), 0)
    assert.equal((await submit("test")).status, 503)
    for (const mismatch of [{ success: false }, { hostname: "other.example.com" }, { action: "other" }]) {
      result = { ...valid, ...mismatch }
      assert.equal((await submit("test")).status, 403)
    }
    assert.equal(forwarded, 0)
    result = valid
    assert.equal((await submit("test")).status, 200)
    assert.equal(forwarded, 1)
  })
}
