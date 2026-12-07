import { Icon, Logo } from "@/components/ui"
import { commercialConfig, getWarrantyLabel } from "@/config/commercial"
import { storePaths } from "@/config/store-pages"
import { followStoreLink, storeHref } from "@/lib/store-navigation"
import type { CSSProperties } from "react"

export function Notices({
  onContinue,
  embedded = false,
}: {
  onContinue: () => void
  onBack?: () => void
  embedded?: boolean
  enabled?: boolean
}) {
  const warrantyLink = commercialConfig.policies.warrantyTermsHref
  const notices = commercialConfig.notices.items
  const featured = notices.find((item) => item.featured)
  const rest = notices.filter((item) => !item.featured)
  const Root = embedded ? "section" : "main"
  const Heading = embedded ? "h2" : "h1"
  return (
    <Root
      id={embedded ? undefined : "main-content"}
      className={`notices${embedded ? " notices--embedded" : " page-enter"}`}
      aria-label={embedded ? "Condiciones comerciales" : undefined}
    >
      <div className="ambient ambient-one" aria-hidden="true" />
      <nav className="simple-nav simple-nav--brand" aria-label="Navegación de condiciones">
        <Logo onClick={onContinue} />
      </nav>
      <section className="notices-inner">
        <div className="section-heading notice-reveal-item">
          <span className="eyebrow">{commercialConfig.notices.eyebrow}</span>
          <Heading>
            {commercialConfig.notices.titleLead}
            <br />
            <em>{commercialConfig.notices.titleAccent}</em>
          </Heading>
          <p>{commercialConfig.notices.subtitle}</p>
        </div>
        <div className="notice-list">
          {featured && (
            <article className="notice-card notice-featured notice-reveal-item">
              <div
                className="notice-icon notice-icon-positive"
                aria-hidden="true"
              >
                <Icon name={featured.icon} size={22} />
              </div>
              <div>
                <span className="notice-badge">Destacado</span>
                <h3>{featured.title}</h3>
                <p>{featured.text}</p>
              </div>
            </article>
          )}
          <div className="notice-grid">
            {rest.map((item, index) => (
              <article
                className={`notice-card notice-reveal-item${
                  item.positive ? " notice-positive" : ""
                }`}
                style={{ "--reveal-index": index + 1 } as CSSProperties}
                key={item.id}
              >
                <div
                  className={`notice-icon${
                    item.positive ? " notice-icon-positive" : ""
                  }`}
                  aria-hidden="true"
                >
                  <Icon name={item.icon} size={18} />
                </div>
                <div>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </div>
              </article>
            ))}
          </div>
          <div className="notice-disclaimer notice-reveal-item">
            <Icon name="info" size={18} />
            <p>
              {commercialConfig.notices.disclaimer} Garantía vigente:{" "}
              {getWarrantyLabel(commercialConfig.policies.warrantyDays)}.
            </p>
          </div>
          {warrantyLink ? (
            <a
              className="notice-guarantee-link notice-reveal-item"
              href={warrantyLink}
              target="_blank"
              rel="noopener noreferrer"
            >
              Condiciones completas de garantía
              <Icon name="arrow" size={16} />
            </a>
          ) : (
            <p className="notice-guarantee-pending notice-reveal-item">
              Condiciones completas de garantía · Espacio reservado para enlace
              verificado
            </p>
          )}
          <a
            href={storeHref(storePaths.catalog)}
            onClick={(event) => followStoreLink(event, onContinue)}
            className="btn btn-gold wide-mobile notice-reveal-item"
          >
            <span>Explorar iPhones</span>
            <Icon name="arrow" size={18} />
          </a>
        </div>
      </section>
    </Root>
  )
}
