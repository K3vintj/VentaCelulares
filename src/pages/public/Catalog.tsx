import { catalogOffers } from "@/utils/airpods-availability"
import { fullModel } from "@/utils/headphones"
import { CatalogGridSkeleton } from "@/components/skeletons/CatalogGridSkeleton"
import { CatalogFilters } from "@/components/store/CatalogFilters"
import { ProductCard } from "@/components/store/ProductCard"
import { StoreFooter } from "@/components/store/StoreFooter"
import { StoreHeader } from "@/components/store/StoreHeader"
import { Button, Icon } from "@/components/ui"
import type { DeviceCondition, Product } from "@/types/models"
import { getConditionLabel, normalizeCondition } from "@/utils/products"
import { catalogOrder } from "@/utils/availability"
import { useEffect, useMemo, useState } from "react"

const compactQuery = "(max-width: 1020px)"

export function Catalog({
  products,
  onOpenNotices,
  onOpenContact,
  loading = false,
  loadError = "",
  onRetry,
}: {
  products: Product[]
  onOpenNotices: () => void
  onOpenContact: () => void
  loading?: boolean
  loadError?: string
  onRetry?: () => void
}) {
  const [query, setQuery] = useState("")
  const [category, setCategory] = useState("Todos")
  const [status, setStatus] = useState("Todos")
  const [conditionFilter, setConditionFilter] =
    useState<"Todos" | DeviceCondition>("Todos")
  const [sort, setSort] = useState("Recientes")
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [compact, setCompact] = useState(
    () => window.matchMedia(compactQuery).matches,
  )
  useEffect(() => {
    const media = window.matchMedia(compactQuery)
    const update = () => {
      setCompact(media.matches)
      setFiltersOpen(false)
    }
    media.addEventListener("change", update)
    return () => media.removeEventListener("change", update)
  }, [])
  const activeFilterCount =
    (category !== "Todos" ? 1 : 0) +
    (status !== "Todos" ? 1 : 0) +
    (conditionFilter !== "Todos" ? 1 : 0)
  const publishedProducts = useMemo(
    () => products.filter((p) => p.isPublished && !p.isArchived),
    [products],
  )
  const filtered = useMemo(() => {
    const result = publishedProducts.filter(
      (p) =>
        (category === "Todos" ||
          category.toLowerCase() === (p.deviceType ?? "iphone")) &&
        (status === "Todos" || p.status === status) &&
        (conditionFilter === "Todos" ||
          normalizeCondition(p.condition) === conditionFilter) &&
        `${fullModel(p)} ${p.storage} ${p.color} ${getConditionLabel(p.condition)}`
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    return catalogOffers(result.sort(catalogOrder(sort)))
  }, [publishedProducts, category, query, status, conditionFilter, sort])
  const handleClearFilters = () => {
    setCategory("Todos")
    setStatus("Todos")
    setConditionFilter("Todos")
    setSort("Recientes")
  }
  const hasCatalogError = Boolean(loadError) && !publishedProducts.length
  const isCatalogEmpty =
    !loading && !hasCatalogError && !publishedProducts.length
  const isFilterEmpty =
    !loading &&
    !hasCatalogError &&
    publishedProducts.length > 0 &&
    !filtered.length
  return (
    <main id="main-content" tabIndex={-1} className="catalog page-enter">
      <StoreHeader
        goCatalog={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        goContact={onOpenContact}
        goNotices={onOpenNotices}
      />
      <section className="catalog-hero" aria-labelledby="catalog-hero-title">
        <div className="catalog-hero-primary">
          <h1 id="catalog-hero-title">
            iPhone y AirPods
            <br />
            <em>en Coatzacoalcos.</em>
          </h1>
        </div>
        <aside className="catalog-hero-support">
          <span className="catalog-hero-accent" aria-hidden="true" />
          <h2 className="catalog-hero-support-title">
            iPhone nuevos y seminuevos
          </h2>
          <p className="catalog-hero-support-text">
            Compara precios y condiciones. En la ficha de cada iPhone puedes
            consultar la capacidad, la salud de la batería y la garantía.
          </p>
        </aside>
      </section>
      <section className="catalog-tools" aria-label="Búsqueda y filtros">
        <label className="search-box">
          <Icon name="search" />
          <span className="sr-only">Buscar equipos</span>
          <input
            type="search"
            placeholder={
              compact
                ? "Buscar equipos"
                : "Buscar por modelo, color, capacidad o estuche"
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Buscar por modelo, color, capacidad o estuche"
            disabled={loading || hasCatalogError || isCatalogEmpty}
          />
        </label>
        {compact && (
          <Button
            variant="secondary"
            className={`catalog-filters-toggle${filtersOpen ? " is-open" : ""}${
              activeFilterCount > 0 ? " has-active" : ""
            }`}
            onClick={() => setFiltersOpen(!filtersOpen)}
            aria-expanded={filtersOpen}
            aria-controls="catalog-filter-strip"
            aria-label={
              activeFilterCount > 0
                ? `Filtros, ${activeFilterCount} activos`
                : "Filtros"
            }
            disabled={loading || hasCatalogError || isCatalogEmpty}
          >
            <Icon name="sliders" size={18} />
            <span className="catalog-filters-toggle-label">Filtros</span>
            {activeFilterCount > 0 && (
              <span className="filter-count">{activeFilterCount}</span>
            )}
          </Button>
        )}
      </section>
      <div className="catalog-controls">
        <div className="category-switch" role="group" aria-label="Categoría">
          {["Todos", "iPhone", "AirPods"].map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={category === name}
              onClick={() => setCategory(name)}
            >
              {name}
            </button>
          ))}
        </div>
        <CatalogFilters
          open={!compact || filtersOpen}
          status={status}
          conditionFilter={conditionFilter}
          sort={sort}
          activeFilterCount={activeFilterCount}
          onStatusChange={setStatus}
          onConditionChange={setConditionFilter}
          onSortChange={setSort}
          onClearFilters={handleClearFilters}
        />
      </div>
      <p className="sr-only filter-results-live" aria-live="polite">
        {loading
          ? "Cargando equipos"
          : `${filtered.length} ${
              filtered.length === 1
                ? "equipo encontrado"
                : "equipos encontrados"
            }`}
      </p>
      {loading ? (
        <div aria-busy="true" aria-live="polite">
          <span className="sr-only">Cargando catálogo</span>
          <CatalogGridSkeleton count={6} />
        </div>
      ) : (
        <section className="product-grid">
          {filtered.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              catalogProducts={publishedProducts}
            />
          ))}
        </section>
      )}
      {hasCatalogError && (
        <div className="empty-state" role="alert">
          <Icon name="info" size={34} />
          <h3>No se pudo cargar el catálogo</h3>
          <p>
            {loadError ||
              "Revisa la conexión con el servidor e intenta de nuevo."}
          </p>
          {onRetry && (
            <Button
              onClick={onRetry}
              aria-label="Reintentar carga del catálogo"
            >
              Reintentar
            </Button>
          )}
        </div>
      )}
      {isCatalogEmpty && (
        <div className="empty-state" role="status">
          <Icon name="grid" size={34} />
          <h3>Por ahora no hay equipos disponibles</h3>
          <p>
            El inventario se actualizará cuando haya unidades publicadas. Vuelve
            pronto o contáctanos por WhatsApp.
          </p>
        </div>
      )}
      {isFilterEmpty && (
        <div className="empty-state" role="status">
          <Icon name="search" size={34} />
          <h3>No encontramos coincidencias</h3>
          <p>Prueba con otro modelo o elimina los filtros.</p>
        </div>
      )}
      <StoreFooter
        onOpenNotices={onOpenNotices}
        onOpenContact={onOpenContact}
        onOpenCatalog={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      />
    </main>
  )
}
