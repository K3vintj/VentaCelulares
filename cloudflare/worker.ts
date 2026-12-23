import { serveSearchPage } from "./store-search.ts"

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> }
  STORE_API_URL: string
  STORE_GATEWAY_SECRET: string
  TURNSTILE_SECRET: string
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (request.method === "GET" || request.method === "HEAD") {
      const response = await serveSearchPage(url, env.ASSETS, (path) => {
        const searchRequest = new Request(new URL(path, url), {
          headers: { "CF-Connecting-IP": request.headers.get("CF-Connecting-IP") || "unknown" },
        })
        return fetchApi(searchRequest, env)
      })
      if (response) return request.method === "HEAD" ? new Response(null, response) : response
    }
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request)
    return fetchApi(request, env)
  },
}

async function fetchApi(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const fail = (status: number, error: string) => Response.json({ error }, {
      status, headers: { "Cache-Control": "no-store" },
    })
    const method = request.method
    if (!["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"].includes(method)) {
      return fail(405, "Método no permitido")
    }
    if (!["GET", "HEAD"].includes(method) && (
      request.headers.get("Origin") !== url.origin ||
      request.headers.get("X-Requested-With") !== "VentaCelulares"
    )) return fail(403, "Origen no permitido")
    const path = url.pathname.replace(/\/$/, "")
    const action = path === "/api/auth/login" ? "login" : path === "/api/orders" ? "order" : null
    if (method === "POST" && action) {
      const token = request.headers.get("X-Turnstile-Token")
      if (!token || token.length > 2048) return fail(403, "Actualiza la página para verificar tu solicitud.")
      const unavailable = () => fail(503, "No pudimos validar el intento anterior. Espera a que termine la nueva verificación y vuelve a enviar el formulario.")
      if (!env.TURNSTILE_SECRET?.trim()) {
        console.error("turnstile", action, "missing-secret")
        return unavailable()
      }
      const key = crypto.randomUUID()
      let verified = false
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const verification = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
            method: "POST",
            body: new URLSearchParams({
              secret: env.TURNSTILE_SECRET, response: token, idempotency_key: key,
            }),
            signal: AbortSignal.timeout(4000),
            redirect: "error",
          })
          if (!verification.ok) {
            console.warn("turnstile", action, attempt, verification.status)
            if (attempt === 1 && verification.status >= 500) continue
            return unavailable()
          }
          const result = await verification.json() as {
            success: boolean; hostname?: string; action?: string; "error-codes"?: string[]
          }
          if (typeof result?.success !== "boolean") {
            console.warn("turnstile", action, attempt, "malformed-response")
            return unavailable()
          }
          const codes = result["error-codes"] ?? []
          if (result.success !== true) {
            if (codes.includes("invalid-input-secret") || codes.includes("missing-input-secret")) {
              console.error("turnstile", action, "secret-rejected")
              return unavailable()
            }
            if (codes.includes("internal-error")) {
              console.warn("turnstile", action, attempt, "internal-error")
              if (attempt === 1) continue
              return unavailable()
            }
          }
          if (result.success !== true || result.hostname !== url.hostname || result.action !== action)
            return fail(403, "Verificación inválida o vencida. Intenta nuevamente.")
          verified = true
          break
        } catch (error) {
          const reason = error instanceof Error ? error.name : "unknown"
          console.warn("turnstile", action, attempt, reason)
          if (attempt === 2 || !["TimeoutError", "AbortError", "TypeError"].includes(reason))
            return unavailable()
        }
      }
      if (!verified) return unavailable()
    }
    try {
      const upstream = new URL(env.STORE_API_URL)
      if (upstream.protocol !== "https:" || !/^[a-z0-9]+\.supabase\.co$/.test(upstream.hostname) ||
        upstream.port || upstream.username || upstream.password || upstream.pathname !== "/functions/v1/store-api" ||
        !env.STORE_GATEWAY_SECRET || env.STORE_GATEWAY_SECRET.length < 32) {
        return fail(503, "La conexión con la tienda no está configurada")
      }
      upstream.pathname += url.pathname
      upstream.search = url.search
      const headers = new Headers()
      for (const name of ["Content-Type", "Idempotency-Key"]) {
        const value = request.headers.get(name)
        if (value) headers.set(name, value)
      }
      const session = request.headers.get("Cookie")?.split(";").map((part) => part.trim())
        .find((part) => part.startsWith("__Host-vc_auth="))
      if (session) headers.set("Cookie", session)
      headers.set("X-Store-Gateway", env.STORE_GATEWAY_SECRET)
      headers.set("X-Store-Client-IP", request.headers.get("CF-Connecting-IP") || "unknown")
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 18_000)
      let result: Response
      try {
        result = await fetch(upstream.href, {
          method, headers, ...(request.body ? { body: request.body } : {}),
          redirect: "manual", signal: controller.signal,
        })
      } finally { clearTimeout(timeout) }
      if (result.status >= 300 && result.status < 400) {
        return fail(502, "El servidor de la tienda respondió con una redirección inesperada")
      }
      const outgoing = new Headers(result.headers)
      outgoing.delete("Access-Control-Allow-Origin")
      outgoing.set("X-Content-Type-Options", "nosniff")
      return new Response(result.body, { status: result.status, headers: outgoing })
    } catch (error) {
      console.error("store gateway", error instanceof Error ? error.name : "unknown")
      return fail(502, "No se pudo conectar con la tienda")
    }
}
