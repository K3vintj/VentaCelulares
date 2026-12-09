import { productIdAtPath, storePaths } from "@/config/store-pages"
import type { PublicView } from "@/types/navigation"
import type { MouseEvent } from "react"

export type StoreRoute = {
  view: PublicView | "admin-login" | "not-found"
  productId?: string
  confirmationKey?: string
}

export const storeHref = (path: string) => `${import.meta.env.BASE_URL}${path.slice(1)}`

export function readStoreRoute(): StoreRoute {
  const { pathname, hash, search } = window.location
  const base = import.meta.env.BASE_URL
  const path = (pathname.startsWith(base) ? `/${pathname.slice(base.length)}` : pathname).replace(/\/$/, "") || "/"
  if (path === storePaths.admin || hash === "#admin") return { view: "admin-login" }
  if (path === storePaths.notices || (path === "/" && hash === "#condiciones")) return { view: "notices" }
  if (path === storePaths.contact || (path === "/" && hash === "#contacto")) return { view: "contact" }
  const detailId = productIdAtPath(path)
  if (detailId) return { view: "detail", productId: detailId }
  if (path === storePaths.catalog || (path === "/" && hash === "#catalogo")) {
    const parameters = new URLSearchParams(search)
    const productId = parameters.get("equipo")
    const confirmationKey = window.history.state?.confirmationKey
    if (typeof confirmationKey === "string") return { view: "success", confirmationKey }
    if (productId) return { view: parameters.get("paso") === "solicitud" ? "checkout" : "detail", productId }
    return { view: "catalog" }
  }
  return { view: path === "/" ? "welcome" : "not-found" }
}

export function followStoreLink(event: MouseEvent<HTMLAnchorElement>, navigate: () => void) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  navigate()
}
