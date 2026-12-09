import type { Plugin } from "vite"
import { storeIdentity, storeOrigin, storePages } from "../src/config/store-pages.ts"

const escapeMarkup = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

type SearchPage = { title: string; description?: string; path?: string }

function renderSearchPage(shell: string, page: SearchPage, indexable: boolean) {
  const title = escapeMarkup(page.title)
  const url = page.path && indexable ? `${storeOrigin}${page.path}` : undefined
  const metadata = [
    `<title>${title}</title>`,
    `<meta property="og:title" content="${title}">`,
  ]
  if (page.description) {
    const description = escapeMarkup(page.description)
    metadata.push(`<meta name="description" content="${description}">`, `<meta property="og:description" content="${description}">`)
  }
  if (url) {
    metadata.push(`<link rel="canonical" href="${url}">`, `<meta property="og:url" content="${url}">`, `<meta property="og:site_name" content="${escapeMarkup(storeIdentity.name)}">`)
  } else {
    metadata.push('<meta name="robots" content="noindex, nofollow">')
  }
  if (page.path === "/" && indexable) {
    const home = `${storeOrigin}/`
    const businessId = `${home}#tienda`
    const site = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebSite",
          "@id": `${home}#sitio`,
          url: home,
          name: storeIdentity.name,
          alternateName: storeIdentity.alternateNames,
          publisher: { "@id": businessId },
        },
        {
          "@type": "OnlineStore",
          "@id": businessId,
          url: home,
          name: storeIdentity.name,
          alternateName: storeIdentity.alternateNames[0],
          areaServed: storeIdentity.areaServed,
          sameAs: Object.values(storeIdentity.social),
        },
      ],
    }
    metadata.push(`<script type="application/ld+json">${JSON.stringify(site)}</script>`)
  }
  return shell.replace("</head>", `  ${metadata.join("\n    ")}\n  </head>`)
}

export function storeSearchFiles(indexable: boolean): Plugin {
  return {
    name: "store-search-files",
    apply: "build",
    generateBundle: {
      order: "post",
      handler(_, bundle) {
        const index = bundle["index.html"]
        if (index?.type !== "asset" || typeof index.source !== "string") {
          throw new Error("La compilación no generó index.html para las páginas de la tienda")
        }
        const shell = index.source
          .replace(/<title>[\s\S]*?<\/title>/i, "")
          .replace(/<meta\s+(?:name="(?:description|robots)"|property="og:(?:title|description)")[^>]*>/gi, "")
        for (const page of storePages) {
          const source = renderSearchPage(shell, page, indexable)
          if (page.path === "/") index.source = source
          else this.emitFile({ type: "asset", fileName: `${page.path.slice(1)}.html`, source })
        }
        for (const [fileName, title] of [["admin.html", `Administración | ${storeIdentity.name}`], ["404.html", `Página no encontrada | ${storeIdentity.name}`]]) {
          this.emitFile({ type: "asset", fileName, source: renderSearchPage(shell, { title }, false) })
        }
        if (indexable) {
          const urls = storePages.map(({ path }) => `  <url><loc>${storeOrigin}${path}</loc></url>`)
          this.emitFile({ type: "asset", fileName: "sitemap.xml", source: ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...urls, '</urlset>', ''].join("\n") })
          this.emitFile({ type: "asset", fileName: "robots.txt", source: `User-agent: *\nAllow: /\nDisallow: /api/admin/\n\nSitemap: ${storeOrigin}/sitemap.xml\n` })
        }
      },
    },
  }
}
