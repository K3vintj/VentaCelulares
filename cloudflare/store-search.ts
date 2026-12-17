import { fullModel } from "../src/utils/headphones.ts"
import { productIdAtPath, productPath, productPathPrefix, storeIdentity, storeOrigin, storePages, storePaths } from "../src/config/store-pages.ts"
import type { Product } from "../src/types/models.ts"

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[character]!)

const sitemapPageSize = 500
const sitemapProductsPath = (page: number) => `/sitemap-productos-${page}.xml`
const sitemapPagesPath = "/sitemap-paginas.xml"
const currency = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 })

type FetchApi = (path: string) => Promise<Response>
type Assets = { fetch(request: Request): Promise<Response> }

const searchError = (status: 404 | 503) => {
  const message = status === 404 ? "Esta página ya no está disponible" : "No se pudo cargar la página. Inténtalo de nuevo."
  const headers = new Headers({
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
  })
  if (status === 404) headers.set("X-Robots-Tag", "noindex")
  else headers.set("Retry-After", "60")
  return new Response(`<!doctype html><html lang="es"><meta charset="utf-8"><title>${message}</title><main><h1>${message}</h1><a href="${storePaths.catalog}">Ver catálogo</a></main></html>`, { status, headers })
}

function sitemapXml(paths: string[], index = false) {
  const container = index ? "sitemapindex" : "urlset"
  const entry = index ? "sitemap" : "url"
  const locations = paths.map((path) => `  <${entry}><loc>${escapeHtml(storeOrigin + path)}</loc></${entry}>`)
  return new Response([
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<${container} xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
    ...locations,
    `</${container}>`,
    "",
  ].join("\n"), { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=300" } })
}

async function serveSitemap(path: string, fetchApi: FetchApi) {
  const pages = storePages.map((page) => page.path)
  if (path === sitemapPagesPath) return sitemapXml(pages)
  const match = /^\/sitemap-productos-([1-9]\d{0,4})\.xml$/.exec(path)
  if (path !== "/sitemap.xml" && !match) return searchError(404)
  const page = match ? Number(match[1]) : 1
  const response = await fetchApi(`/api/products?page=${page}&limit=${sitemapPageSize}`)
  if (!response.ok) return searchError(503)
  const { products, total } = await response.json() as { products: Product[]; total: number }
  if (match && !products.length) return searchError(404)
  if (!match && total > sitemapPageSize) {
    return sitemapXml([
      sitemapPagesPath,
      ...Array.from({ length: Math.ceil(total / sitemapPageSize) }, (_, index) => sitemapProductsPath(index + 1)),
    ], true)
  }
  const productPaths = products.filter((product) => product.isPublished && !product.isArchived)
    .map((product) => productPath(product.id))
  return sitemapXml(match ? productPaths : [...pages, ...productPaths])
}

function renderProduct(shell: string, product: Product) {
  const canonical = storeOrigin + productPath(product.id)
  const name = `${fullModel(product)} ${product.storage}`.trim()
  const title = `${name} ${product.condition} | ${storeIdentity.name}`
  const description = `${name} en color ${product.color}, condición ${product.condition}. Consulta el precio y coordina entrega en Coatzacoalcos o envío dentro de México.`
  const price = product.salePrice ?? product.price
  const imageUrl = URL.parse(product.image, storeOrigin)
  const image = imageUrl?.protocol === "https:" && !imageUrl.username && !imageUrl.password
    && imageUrl.pathname !== "/favicon.svg" ? imageUrl.href : undefined
  const schema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name,
    description: product.deviceType === "airpods" ? description : product.description || description,
    image,
    sku: product.id,
    color: product.color,
    url: canonical,
    offers: {
      "@type": "Offer",
      url: canonical,
      price,
      priceCurrency: "MXN",
      availability: product.status === "Disponible" ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: product.condition === "nuevo" ? "https://schema.org/NewCondition" : "https://schema.org/UsedCondition",
    },
  }
  const head = [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}">`,
    `<meta property="og:title" content="${escapeHtml(title)}">`,
    `<meta property="og:description" content="${escapeHtml(description)}">`,
    `<link rel="canonical" href="${canonical}">`,
    `<meta property="og:url" content="${canonical}">`,
    ...(image ? [`<meta property="og:image" content="${escapeHtml(image)}">`] : []),
    `<script type="application/ld+json">${JSON.stringify(schema).replace(/</g, "\\u003c")}</script>`,
  ]
  const content = `<main class="detail"><div class="breadcrumb"><a href="${storePaths.catalog}">Catálogo</a></div>
    <section class="detail-layout">
      ${image ? `<div class="main-photo"><div class="product-media${product.imageKind === "reference" ? " is-reference" : ""}"><img src="${escapeHtml(image)}" alt="${escapeHtml(fullModel(product))}"></div></div>` : ""}
      <div class="detail-copy">
        <div class="detail-title"><h1>${escapeHtml(name)}</h1><p>${escapeHtml(product.condition)} · ${escapeHtml(product.color)} · ${escapeHtml(product.status)}</p>
          <div class="product-price-display"><strong>${currency.format(price)} <small>MXN</small></strong></div>
        </div>
        <p class="detail-description">${escapeHtml(product.description || description)}</p>
        <a href="${storePaths.contact}">Contactar por WhatsApp</a>
      </div>
    </section></main>`
  return shell
    .replace(/<title>[\s\S]*?<\/title>|<meta\s+(?:name="description"|property="og:(?:title|description|url|image)")[^>]*>|<link\s+rel="canonical"[^>]*>/gi, "")
    .replace("</head>", () => `${head.join("\n")}\n</head>`)
    .replace('<div id="root"></div>', () => `<div id="root">${content}</div>`)
}

export async function serveSearchPage(url: URL, assets: Assets, fetchApi: FetchApi) {
  const path = url.pathname.replace(/\/$/, "")
  if (path.startsWith(productPathPrefix) || url.pathname === productPathPrefix) {
    const id = productIdAtPath(path)
    if (!id) return searchError(404)
    try {
      const result = await fetchApi(`/api/products/${encodeURIComponent(id)}`)
      if (!result.ok) return searchError(result.status === 404 ? 404 : 503)
      const { product } = await result.json() as { product: Product }
      if (!product.isPublished || product.isArchived) return searchError(404)
      const canonicalPath = productPath(product.id)
      if (url.pathname !== canonicalPath) return Response.redirect(new URL(canonicalPath, url), 301)
      const shell = await assets.fetch(new Request(new URL(storePaths.catalog, url)))
      if (!shell.ok) return searchError(503)
      const headers = new Headers(shell.headers)
      for (const name of ["Content-Length", "Content-Encoding", "Accept-Ranges", "ETag", "Last-Modified"]) headers.delete(name)
      headers.set("Cache-Control", "no-store")
      return new Response(renderProduct(await shell.text(), product), { headers })
    } catch {
      return searchError(503)
    }
  }
  if (path === "/sitemap.xml" || /^\/sitemap-.*\.xml$/.test(path)) {
    try { return await serveSitemap(path, fetchApi) }
    catch { return searchError(503) }
  }
  const legacyId = url.searchParams.get("equipo")
  if (path !== storePaths.catalog || !legacyId) return
  if (url.searchParams.get("paso") === "solicitud") {
    const shell = await assets.fetch(new Request(new URL(storePaths.catalog, url)))
    const headers = new Headers(shell.headers)
    headers.set("X-Robots-Tag", "noindex")
    headers.set("Cache-Control", "no-store")
    return new Response(shell.body, { status: shell.status, headers })
  }
  const destination = productPath(legacyId)
  return productIdAtPath(destination) ? Response.redirect(new URL(destination, url), 301) : searchError(404)
}
