import worker from "./worker"

type StagingEnv = Parameters<typeof worker.fetch>[1] & {
  STAGING_PASSWORD: string
  STAGING_PROJECT_REF?: string
}

const encoder = new TextEncoder()
const subtle = crypto.subtle as SubtleCrypto & {
  timingSafeEqual(left: ArrayBuffer, right: ArrayBuffer): boolean
}

export default {
  async fetch(request: Request, env: StagingEnv): Promise<Response> {
    const headers = new Headers({
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    })
    const url = new URL(request.url)
    if (url.protocol !== "https:" || !env.STAGING_PASSWORD) {
      return new Response("Entorno de pruebas no disponible", { status: 503, headers })
    }

    const provided = request.headers.get("Authorization") ?? ""
    const expected = `Basic ${btoa(`pruebas:${env.STAGING_PASSWORD}`)}`
    const [providedHash, expectedHash] = await Promise.all([
      subtle.digest("SHA-256", encoder.encode(provided)),
      subtle.digest("SHA-256", encoder.encode(expected)),
    ])
    if (!subtle.timingSafeEqual(providedHash, expectedHash)) {
      headers.set("WWW-Authenticate", 'Basic realm="VentaCelulares pruebas", charset="UTF-8"')
      return new Response("Acceso al entorno de pruebas", { status: 401, headers })
    }

    if (url.pathname.startsWith("/api/") && (
      !env.STAGING_PROJECT_REF ||
      env.STORE_API_URL !== `https://${env.STAGING_PROJECT_REF}.supabase.co/functions/v1/store-api`
    )) {
      return Response.json({ error: "La API de pruebas no está configurada" }, { status: 503, headers })
    }

    const forwarded = new Request(request)
    forwarded.headers.delete("Authorization")
    const response = await worker.fetch(forwarded, env)
    const outgoing = new Response(response.body, response)
    for (const [name, value] of headers) outgoing.headers.set(name, value)
    return outgoing
  },
}
