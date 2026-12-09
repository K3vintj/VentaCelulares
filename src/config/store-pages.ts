export const storeOrigin = "https://alexxzinostore.com"

export const storeIdentity = {
  name: "Alexxziño Store",
  alternateNames: ["Alexxzino Store", "alexxzinostore.com"],
  areaServed: "Coatzacoalcos, Veracruz",
  social: {
    instagram: "https://www.instagram.com/alexxzino_store/",
    tiktok: "https://www.tiktok.com/@alexxzinostore",
  },
} as const

export const storePaths = {
  welcome: "/",
  catalog: "/catalogo",
  contact: "/contacto",
  notices: "/condiciones",
  privacy: "/privacidad",
  cookies: "/cookies",
  admin: "/admin",
} as const

export const productPathPrefix = `${storePaths.catalog}/equipo/`
export const productPath = (id: string) => `${productPathPrefix}${encodeURIComponent(id)}`
export const productIdAtPath = (path: string) => {
  if (!path.startsWith(productPathPrefix)) return null
  const segment = path.slice(productPathPrefix.length).replace(/\/$/, "")
  try {
    const id = decodeURIComponent(segment)
    return /^[a-z0-9-]{1,80}$/i.test(id) ? id : null
  } catch {
    return null
  }
}

export const storePages = [
  { path: storePaths.welcome, title: `Venta de celulares en Coatzacoalcos | ${storeIdentity.name}`, description: "Consulta precios y disponibilidad para comprar un iPhone en Coatza. Coordina tu compra por WhatsApp, con entrega local o envío dentro de México." },
  { path: storePaths.catalog, title: `iPhone nuevos y seminuevos en Coatzacoalcos | ${storeIdentity.name}`, description: "Compara precios de iPhone nuevos y seminuevos en Coatzacoalcos, Veracruz. Revisa la capacidad, la salud de la batería y la garantía de cada equipo." },
  { path: storePaths.contact, title: `Contacto y entregas en Coatzacoalcos | ${storeIdentity.name}`, description: "Coordina por WhatsApp la entrega de tu iPhone en Coatzacoalcos, Veracruz. Si estás en otra ciudad, consulta las opciones de envío dentro de México." },
  { path: storePaths.notices, title: "Garantía y condiciones de compra | Alexxziño Store", description: "Consulta la garantía comercial, las verificaciones de los equipos y las condiciones de compra y entrega de Alexxziño Store." },
  { path: storePaths.privacy, title: "Aviso de privacidad | Alexxziño Store", description: "Conoce qué datos solicita Alexxziño Store y cómo se utilizan para atender las solicitudes de compra." },
  { path: storePaths.cookies, title: "Política de cookies | Alexxziño Store", description: "Consulta qué cookies y datos guarda la tienda en tu navegador." },
] as const
