export const storeOrigin = "https://alexxzinostore.com"

export const storePaths = {
  welcome: "/",
  catalog: "/catalogo",
  contact: "/contacto",
  notices: "/condiciones",
  privacy: "/privacidad",
  cookies: "/cookies",
  admin: "/admin",
} as const

export const storePages = [
  { path: storePaths.welcome, title: "iPhones nuevos y seminuevos | Alexxziño Store", description: "Encuentra iPhones nuevos y seminuevos en Alexxziño Store. Consulta modelos y garantía, con entrega en Coatzacoalcos y envíos dentro de México." },
  { path: storePaths.catalog, title: "Catálogo de iPhone y AirPods | Alexxziño Store", description: "Compara modelos de iPhone y AirPods, precios y estado de cada equipo. Consulta la disponibilidad y solicita información de compra por WhatsApp." },
  { path: storePaths.contact, title: "Contacto y entregas | Alexxziño Store", description: "Contacta a Alexxziño Store por WhatsApp, Instagram o TikTok. Conoce las opciones de entrega en Coatzacoalcos y de envío nacional." },
  { path: storePaths.notices, title: "Garantía y condiciones de compra | Alexxziño Store", description: "Consulta la garantía comercial, las verificaciones de los equipos y las condiciones de compra y entrega de Alexxziño Store." },
  { path: storePaths.privacy, title: "Aviso de privacidad | Alexxziño Store", description: "Conoce qué datos solicita Alexxziño Store y cómo se utilizan para atender las solicitudes de compra." },
  { path: storePaths.cookies, title: "Política de cookies | Alexxziño Store", description: "Consulta qué cookies y datos guarda la tienda en tu navegador." },
] as const
