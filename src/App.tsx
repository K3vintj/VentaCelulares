import { SkipLink } from "@/components/a11y/SkipLink"
import { StoreFooter } from "@/components/store/StoreFooter"
import { Button } from "@/components/ui"
import { applyBusinessConfig } from "@/config/commercial"
import { productPath, storePaths } from "@/config/store-pages"
import { useViewFocus } from "@/hooks/use-view-focus"
import { followStoreLink, readStoreRoute, storeHref } from "@/lib/store-navigation"
import { AdminLogin } from "@/pages/admin/AdminLogin"
import { AdminShell } from "@/pages/admin/AdminShell"
import { AuditPage } from "@/pages/admin/AuditPage"
import { ConfigPage } from "@/pages/admin/ConfigPage"
import { Finance } from "@/pages/admin/Finance"
import { Dashboard } from "@/pages/admin/Dashboard"
import { DiscountsAdmin } from "@/pages/admin/DiscountsAdmin"
import { Inventory } from "@/pages/admin/Inventory"
import { OrdersPage } from "@/pages/admin/OrdersPage"
import { ProductsAdmin } from "@/pages/admin/ProductsAdmin"
import { Catalog } from "@/pages/public/Catalog"
import { Checkout } from "@/pages/public/Checkout"
import { ContactPage } from "@/pages/public/ContactPage"
import { Detail } from "@/pages/public/Detail"
import { IntroFlow } from "@/pages/public/IntroFlow"
import { LegalPage } from "@/pages/public/LegalPage"
import { legalDocumentAtPath } from "@/config/legal"
import { Notices } from "@/pages/public/Notices"
import { Success } from "@/pages/public/Success"
import { api, ApiError } from "@/services/api"
import type { Admin, BusinessConfig, Order, OrderConfirmation, Product } from "@/types/models"
import type { AdminView } from "@/types/navigation"
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"

const withA11yShell = (viewKey: string, node: ReactNode) => (
  <>
    <SkipLink />
    <ViewFocus key={viewKey} viewKey={viewKey} />
    {node}
  </>
)

const ViewFocus = ({ viewKey }: { viewKey: string }) => {
  useViewFocus(viewKey)
  return null
}

export default function App() {
  const [route, setRoute] = useState(readStoreRoute)
  const [adminView, setAdminView] = useState<AdminView>("dashboard")
  const [inventoryOrder, setInventoryOrder] = useState<Pick<Order, "id" | "folio"> | null>(null)
  const [admin, setAdmin] = useState<Admin | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [products, setProducts] = useState<Product[]>([])
  const [adminProducts, setAdminProducts] = useState<Product[]>([])
  const [receipt, setReceipt] = useState<{ key: string; data: OrderConfirmation } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [configRevision, setConfigRevision] = useState(0)
  const latestRefresh = useRef(0)
  const isAdminView = route.view === "admin-login" && admin !== null
  const view = isAdminView ? "admin" : route.view
  const productId = route.productId
  const selected = productId
    ? products.find((product) => product.id === productId || product.dbId === productId)
    : undefined
  const confirmation = receipt && receipt.key === route.confirmationKey ? receipt.data : null
  const navigate = useCallback((path: string, options?: { replace?: boolean; confirmationKey?: string }) => {
    const destination = new URL(storeHref(path), window.location.href)
    if (destination.href !== window.location.href || options?.confirmationKey || window.history.state?.confirmationKey) {
      const state = options?.confirmationKey ? { confirmationKey: options.confirmationKey } : null
      if (options?.replace) window.history.replaceState(state, "", destination)
      else window.history.pushState(state, "", destination)
      setRoute(readStoreRoute())
    }
    window.scrollTo(0, 0)
  }, [])
  const applyConfig = useCallback((config: BusinessConfig) => {
    applyBusinessConfig(config)
    setConfigRevision((n) => n + 1)
  }, [])
  const refresh = useCallback(async () => {
    const revision = ++latestRefresh.current
    setLoading(true)
    setError("")
    try {
      const result = await api.products(isAdminView)
      let items = result.products
      if (!isAdminView && productId && !items.some((item) => item.id === productId || item.dbId === productId)) {
        try {
          const { product } = await api.product(productId)
          items = [...items, product]
        } catch (error) {
          if (!(error instanceof ApiError) || error.status !== 404) throw error
        }
      }
      if (revision !== latestRefresh.current) return
      if (isAdminView) setAdminProducts(result.products)
      else setProducts(items)
    } catch (e) {
      if (revision !== latestRefresh.current) return
      setError(
        e instanceof Error
          ? e.message
          : "No se pudo cargar el catálogo. Revisa la conexión e intenta de nuevo.",
      )
    } finally {
      if (revision === latestRefresh.current) setLoading(false)
    }
  }, [isAdminView, productId])
  useEffect(() => {
    void refresh()
  }, [refresh])
  useEffect(() => {
    if (view !== "detail" && view !== "catalog") return
    const onReturn = () => {
      if (document.visibilityState === "visible") void refresh()
    }
    document.addEventListener("visibilitychange", onReturn)
    return () => document.removeEventListener("visibilitychange", onReturn)
  }, [view, refresh])
  useEffect(() => {
    let live = true
    api
      .me()
      .then(({ admin }) => {
        if (live) setAdmin(admin)
      })
      .catch(() => {})
      .finally(() => {
        if (live) setCheckingSession(false)
      })
    api
      .config()
      .then(({ config }) => {
        if (live) applyConfig(config)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [applyConfig])
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === "a") {
        event.preventDefault()
        navigate(storePaths.admin)
      }
    }
    const sync = () => setRoute(readStoreRoute())
    const expired = () => {
      setAdmin(null)
      setAdminProducts([])
    }
    window.addEventListener("keydown", key)
    window.addEventListener("hashchange", sync)
    window.addEventListener("popstate", sync)
    window.addEventListener("vc:unauthorized", expired)
    return () => {
      window.removeEventListener("keydown", key)
      window.removeEventListener("hashchange", sync)
      window.removeEventListener("popstate", sync)
      window.removeEventListener("vc:unauthorized", expired)
    }
  }, [navigate])
  const goCatalog = () => navigate(storePaths.catalog)
  const openNotices = () => navigate(storePaths.notices)
  const openContact = () => navigate(storePaths.contact)
  const logout = async () => {
    try {
      await api.logout()
      setAdmin(null)
      setAdminProducts([])
      navigate(storePaths.catalog, { replace: true })
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cerrar la sesión")
    }
  }
  const loadState = (
    <div className="data-state" role={error ? "alert" : "status"}>
      {loading ? "Cargando equipos…" : error}
      {error && <Button onClick={() => void refresh()}>Reintentar</Button>}
    </div>
  )
  const legalDocument = legalDocumentAtPath(window.location.pathname)
  if (legalDocument) return withA11yShell(legalDocument, <LegalPage document={legalDocument} />)
  if (view === "not-found")
    return withA11yShell("not-found", <main id="main-content" tabIndex={-1} className="catalog page-enter">
      <div className="empty-state">
        <h1>Página no encontrada</h1>
        <a className="btn btn-primary" href={storeHref(storePaths.catalog)} onClick={(event) => followStoreLink(event, goCatalog)}>Ver catálogo</a>
      </div>
    </main>)
  if (view === "welcome")
    return withA11yShell(
      "intro",
      <IntroFlow
        active="welcome"
        configRevision={configRevision}
        onSkip={goCatalog}
        onContinue={goCatalog}
      />,
    )
  if (view === "notices")
    return withA11yShell(
      "notices",
      <Notices key={configRevision} onContinue={goCatalog} />,
    )
  if (view === "contact")
    return withA11yShell(
      "contact",
      <ContactPage onBack={goCatalog} onOpenNotices={openNotices} />,
    )
  if (view === "admin-login")
    return withA11yShell(
      "admin-login",
      checkingSession ? (
        <main id="main-content" className="data-state" role="status" tabIndex={-1}>
          Verificando sesión…
        </main>
      ) : (
        <AdminLogin
          onLogin={setAdmin}
          onBack={goCatalog}
        />
      ),
    )
  if (view === "admin" && admin)
    return withA11yShell(
      `admin-${adminView}`,
      <AdminShell
        admin={admin}
        active={adminView}
        setActive={(v) => {
          setAdminView(v)
          setInventoryOrder(null)
          setError("")
          window.scrollTo(0, 0)
        }}
        onLogout={() => void logout()}
      >
        {error && loadState}
        {adminView === "dashboard" && <Dashboard openFinance={() => setAdminView("finance")} />}
        {adminView === "finance" && <Finance onChanged={refresh} />}
        {adminView === "audit" && <AuditPage />}
        {adminView === "products" && (
          <>
            {loading && loadState}
            <ProductsAdmin products={adminProducts} refresh={refresh} />
          </>
        )}
        {adminView === "discounts" && (
          <DiscountsAdmin
            products={adminProducts}
            loading={loading}
            onRefresh={refresh}
            onSaved={(id, prices) => setAdminProducts((items) => items.map((item) => item.id === id ? { ...item, ...prices } : item))}
          />
        )}
        {adminView === "inventory" &&
          (loading ? (
            loadState
          ) : (
            <Inventory
              products={adminProducts}
              onChanged={refresh}
              onOpenOrder={(order) => {
                setInventoryOrder(order)
                setAdminView("orders")
                window.scrollTo(0, 0)
              }}
            />
          ))}
        {adminView === "orders" && <OrdersPage products={adminProducts} onChanged={refresh} initialOrder={inventoryOrder} />}
        {(adminView === "settings" || adminView === "notices") && (
          <ConfigPage
            key={adminView}
            notices={adminView === "notices"}
            onChanged={applyConfig}
          />
        )}
      </AdminShell>,
    )
  if ((view === "detail" || view === "checkout") && !selected)
    return withA11yShell("missing-product", <main id="main-content" tabIndex={-1} className="catalog page-enter">
      {loading || error ? loadState : <div className="empty-state" role="status">
        <h1>Este equipo ya no aparece en el catálogo</h1>
        <a className="btn btn-primary" href={storeHref(storePaths.catalog)} onClick={(event) => followStoreLink(event, goCatalog)}>Ver catálogo</a>
      </div>}
    </main>)
  if (view === "detail" && selected)
    return withA11yShell(
      `detail-${selected.id}`,
      <Detail
        key={selected.id}
        product={selected}
        products={products}
        onBack={goCatalog}
        onBuy={() => navigate(`${storePaths.catalog}?equipo=${encodeURIComponent(selected.id)}&paso=solicitud`)}
        onOpenNotices={openNotices}
        onOpenContact={openContact}
      />,
    )
  if (view === "checkout" && selected)
    return withA11yShell(
      `checkout-${selected.id}`,
      <Checkout
        key={selected.id}
        product={selected}
        products={products}
        onInventoryChange={refresh}
        onBack={() => navigate(productPath(selected.id), { replace: true })}
        onComplete={(data) => {
          const key = crypto.randomUUID()
          setReceipt({ key, data })
          navigate(storePaths.catalog, { replace: true, confirmationKey: key })
        }}
        onOpenNotices={openNotices}
        onOpenContact={openContact}
        onOpenCatalog={goCatalog}
        footer={
          <StoreFooter
            onOpenCatalog={goCatalog}
            onOpenNotices={openNotices}
            onOpenContact={openContact}
          />
        }
      />,
    )
  if (view === "success" && confirmation)
    return withA11yShell(
      `success-${confirmation.order.folio}`,
      <Success
        footer={
          <StoreFooter
            onOpenCatalog={goCatalog}
            onOpenNotices={openNotices}
            onOpenContact={openContact}
          />
        }
        confirmation={confirmation}
        onCatalog={goCatalog}
        onOpenNotices={openNotices}
        onOpenContact={openContact}
      />,
    )
  return withA11yShell(
    "catalog",
    <Catalog
      products={products}
      loading={loading}
      loadError={error}
      onRetry={() => void refresh()}
      onOpenNotices={openNotices}
      onOpenContact={openContact}
    />,
  )
}
