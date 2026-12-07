import { createRemoteJWKSet, jwtVerify } from "jose"
import worker from "./worker"

type StagingEnv = Parameters<typeof worker.fetch>[1] & {
  STAGING_ACCESS_AUD: string
  STAGING_ACCESS_ISSUER: string
  STAGING_PROJECT_REF?: string
}

let accessKeys: ReturnType<typeof createRemoteJWKSet> | undefined
let accessIssuer: string | undefined

export default {
  async fetch(request: Request, env: StagingEnv): Promise<Response> {
    const headers = new Headers({
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    })
    const url = new URL(request.url)
    const issuer = env.STAGING_ACCESS_ISSUER
    const audience = env.STAGING_ACCESS_AUD
    if (url.protocol !== "https:" || !audience || !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer)) {
      return new Response("Entorno de pruebas no disponible", { status: 503, headers })
    }

    // The Static Assets router does not pass ctx.access to the Worker.
    const token = request.headers.get("Cf-Access-Jwt-Assertion")
    if (!token) return new Response("Inicia sesión en Cloudflare Access", { status: 403, headers })

    try {
      if (!accessKeys || accessIssuer !== issuer) {
        accessKeys = createRemoteJWKSet(new URL("/cdn-cgi/access/certs", issuer))
        accessIssuer = issuer
      }
      await jwtVerify(token, accessKeys, { issuer, audience, algorithms: ["RS256"], requiredClaims: ["exp"] })
    } catch {
      return new Response("Acceso al entorno de pruebas denegado", { status: 403, headers })
    }

    if (url.pathname.startsWith("/api/") && (
      !env.STAGING_PROJECT_REF ||
      env.STORE_API_URL !== `https://${env.STAGING_PROJECT_REF}.supabase.co/functions/v1/store-api`
    )) {
      return Response.json({ error: "La API de pruebas no está configurada" }, { status: 503, headers })
    }

    const forwarded = new Request(request)
    forwarded.headers.delete("Authorization")
    forwarded.headers.delete("Cf-Access-Jwt-Assertion")
    const response = await worker.fetch(forwarded, env)
    const outgoing = new Response(response.body, response)
    for (const [name, value] of headers) outgoing.headers.set(name, value)
    return outgoing
  },
}
