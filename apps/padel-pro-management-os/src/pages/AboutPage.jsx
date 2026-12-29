import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import SEO from '../components/shared/SEO'
import logoImage from '../assets/padel-logo-nobg.png'
import padelCourtImage from '../assets/padel-court.png'
import { motion } from 'framer-motion'
import { getFileContentUrl } from '../api/client'
import { useAppData } from '../context/AppDataContext.jsx'

const values = [
  { titleKey: 'valuePlayerFirstTitle', bodyKey: 'valuePlayerFirstBody' },
  { titleKey: 'valuePremiumFacilitiesTitle', bodyKey: 'valuePremiumFacilitiesBody' },
  { titleKey: 'valueCommunityTitle', bodyKey: 'valueCommunityBody' },
]

const milestones = [
  { labelKey: 'highlightBookingExperience', valueKey: 'highlightBookingValue' },
  { labelKey: 'highlightCourtTypes', valueKey: 'highlightCourtTypesValue' },
  { labelKey: 'highlightAvailability', valueKey: 'highlightAvailabilityValue' },
  { labelKey: 'highlightPlayFormats', valueKey: 'highlightPlayFormatsValue' },
]

const FALLBACK_FACILITY_IMAGES = [
  'https://images.unsplash.com/photo-1721099163762-344c8549620f?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1200&q=80',
  padelCourtImage,
]

const fallbackFacilityItems = (t) => [
  {
    id: 'fallback-locker',
    title: t('fallbackLockerTitle'),
    image: FALLBACK_FACILITY_IMAGES[0],
    description: t('fallbackLockerBody'),
  },
  {
    id: 'fallback-cafe',
    title: t('fallbackCafeTitle'),
    image: FALLBACK_FACILITY_IMAGES[1],
    description: t('fallbackCafeBody'),
  },
  {
    id: 'fallback-other',
    title: t('fallbackOtherTitle'),
    image: FALLBACK_FACILITY_IMAGES[2],
    description: t('fallbackOtherBody'),
  },
]

const inViewConfig = { once: true, amount: 0.4 }

function mapApiFacility(row, index) {
  const imageFileId = row?.imageFileId ? String(row.imageFileId) : null
  const imageUrl = row?.imageUrl ? String(row.imageUrl) : null
  let image = FALLBACK_FACILITY_IMAGES[index % FALLBACK_FACILITY_IMAGES.length]
  if (imageFileId) {
    image = getFileContentUrl(imageFileId)
  } else if (imageUrl?.startsWith('http')) {
    image = imageUrl
  } else if (imageUrl) {
    image = imageUrl
  }
  return {
    id: row?.id ? String(row.id) : `facility-${index}`,
    title: String(row?.title ?? ''),
    description: String(row?.description ?? ''),
    image,
  }
}

const FACILITY_CAROUSEL_INTERVAL_MS = 4000

function useFacilityCardsPerPage() {
  const [cardsPerPage, setCardsPerPage] = useState(1)

  useEffect(() => {
    const mqSm = window.matchMedia('(min-width: 640px)')
    const mqLg = window.matchMedia('(min-width: 1024px)')

    const update = () => {
      if (mqLg.matches) setCardsPerPage(3)
      else if (mqSm.matches) setCardsPerPage(2)
      else setCardsPerPage(1)
    }

    update()
    mqSm.addEventListener('change', update)
    mqLg.addEventListener('change', update)
    return () => {
      mqSm.removeEventListener('change', update)
      mqLg.removeEventListener('change', update)
    }
  }, [])

  return cardsPerPage
}

function chunkFacilityItems(items, size) {
  const pages = []
  for (let i = 0; i < items.length; i += size) {
    pages.push(items.slice(i, i + size))
  }
  return pages
}

function CarouselChevron({ direction }) {
  const path = direction === 'left' ? 'M15 18l-6-6 6-6' : 'M9 18l6-6-6-6'
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d={path} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function FacilityCard({ item, index }) {
  return (
    <motion.article
      className="flex h-full min-w-0 flex-col rounded-2xl border border-[var(--kc-outline)] bg-[var(--kc-surface)] p-5"
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={inViewConfig}
      transition={{ duration: 0.35, ease: 'easeOut', delay: index * 0.05 }}
    >
      <div className="overflow-hidden rounded-xl border border-[var(--kc-outline)]">
        <img
          src={item.image}
          alt={item.title}
          className="aspect-[16/10] w-full object-cover sm:aspect-[4/3]"
          loading="lazy"
        />
      </div>
      <h3 className="mt-4 break-words font-display text-lg font-black uppercase tracking-tight text-[var(--kc-text)]">
        {item.title}
      </h3>
      <p className="mt-3 break-words text-sm leading-relaxed text-[var(--kc-text-variant)] [overflow-wrap:anywhere]">
        {item.description}
      </p>
    </motion.article>
  )
}

function FacilityCardSkeleton() {
  return (
    <article className="rounded-2xl border border-[var(--kc-outline)] bg-[var(--kc-surface)] p-4 animate-pulse sm:p-5">
      <div className="aspect-[16/10] w-full rounded-xl bg-[var(--kc-outline)]/40 sm:aspect-[4/3]" />
      <div className="mt-4 h-5 w-2/3 rounded bg-[var(--kc-outline)]/50" />
      <div className="mt-3 space-y-2">
        <div className="h-3 w-full rounded bg-[var(--kc-outline)]/30" />
        <div className="h-3 w-5/6 rounded bg-[var(--kc-outline)]/30" />
      </div>
    </article>
  )
}

function facilityGridColsClass(cardsPerPage) {
  if (cardsPerPage >= 3) return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
  if (cardsPerPage === 2) return 'grid-cols-1 sm:grid-cols-2'
  return 'grid-cols-1'
}

function FacilityCardsCarousel({ items, cardsPerPage }) {
  const { t } = useTranslation('about')
  const pages = useMemo(() => chunkFacilityItems(items, cardsPerPage), [items, cardsPerPage])
  const [activePage, setActivePage] = useState(0)
  const pageCount = pages.length
  const canNavigate = pageCount > 1

  useEffect(() => {
    setActivePage(0)
  }, [items, cardsPerPage])

  useEffect(() => {
    setActivePage((prev) => Math.min(prev, Math.max(pageCount - 1, 0)))
  }, [pageCount])

  const goPrev = useCallback(() => {
    setActivePage((prev) => (prev - 1 + pageCount) % pageCount)
  }, [pageCount])

  const goNext = useCallback(() => {
    setActivePage((prev) => (prev + 1) % pageCount)
  }, [pageCount])

  useEffect(() => {
    if (!canNavigate) return undefined
    const timer = window.setInterval(goNext, FACILITY_CAROUSEL_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [canNavigate, goNext])

  if (items.length === 0) return null

  return (
    <div className="relative min-w-0 px-10 sm:px-12 lg:px-14">
      {canNavigate && (
        <>
          <button
            type="button"
            onClick={goPrev}
            className="absolute left-0 top-1/2 z-10 -translate-y-1/2 rounded-full border border-[var(--kc-outline)] bg-[var(--kc-surface)] p-2 text-[var(--kc-text)] shadow-md transition hover:border-[var(--kc-primary)] hover:text-[var(--kc-primary)] sm:p-2.5"
            aria-label={t('ariaPreviousFacilities')}
          >
            <CarouselChevron direction="left" />
          </button>
          <button
            type="button"
            onClick={goNext}
            className="absolute right-0 top-1/2 z-10 -translate-y-1/2 rounded-full border border-[var(--kc-outline)] bg-[var(--kc-surface)] p-2 text-[var(--kc-text)] shadow-md transition hover:border-[var(--kc-primary)] hover:text-[var(--kc-primary)] sm:p-2.5"
            aria-label={t('ariaNextFacilities')}
          >
            <CarouselChevron direction="right" />
          </button>
        </>
      )}

      <div className="min-w-0 overflow-hidden">
        <div
          className="flex transition-transform duration-500 ease-out"
          style={{ transform: `translateX(-${activePage * 100}%)` }}
        >
          {pages.map((pageItems, pageIndex) => (
            <div
              key={`facility-page-${pageIndex}`}
              className={`grid w-full shrink-0 gap-4 ${facilityGridColsClass(cardsPerPage)}`}
            >
              {pageItems.map((item, index) => (
                <FacilityCard
                  key={item.id ?? `${item.title}-${pageIndex}-${index}`}
                  item={item}
                  index={index}
                />
              ))}
            </div>
          ))}
        </div>
      </div>

      {canNavigate && (
        <div className="mt-5 flex items-center justify-center gap-2">
          {pages.map((_, index) => (
            <button
              key={`facility-dot-${index}`}
              type="button"
              onClick={() => setActivePage(index)}
              className={`h-2 rounded-full transition-all ${
                index === activePage
                  ? 'w-6 bg-[var(--kc-primary)]'
                  : 'w-2 bg-[var(--kc-outline)] hover:bg-[var(--kc-primary-soft)]'
              }`}
              aria-label={t('ariaFacilityPage', { page: index + 1 })}
              aria-current={index === activePage ? 'true' : undefined}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function AboutPage() {
  const { t } = useTranslation('about')
  const { facilities, facilitiesLoading } = useAppData()
  const facilityCardsPerPage = useFacilityCardsPerPage()

  const facilityItems = useMemo(() => {
    if (Array.isArray(facilities) && facilities.length > 0) {
      return facilities.map((row, index) => mapApiFacility(row, index))
    }
    return fallbackFacilityItems(t)
  }, [facilities, t])

  return (
    <div className="py-10 sm:py-14">
      <SEO
        title={t('seoTitle')}
        description={t('seoDescription')}
        canonicalPath="/about"
        image={logoImage}
      />

      <div className="section-shell space-y-8 sm:space-y-12">
        <motion.section
          className="glass-panel rounded-3xl border border-[var(--kc-outline)] p-7 sm:p-10"
          initial={{ opacity: 0, y: 36 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={inViewConfig}
          transition={{ duration: 0.55, ease: 'easeOut' }}
        >
          <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[var(--kc-primary-soft)]">{t('eyebrow')}</p>
          <h1 className="mt-3 font-display text-4xl font-black uppercase tracking-tight text-[var(--kc-text)] sm:text-5xl">
            {t('title')}
          </h1>
          <p className="mt-4 max-w-3xl text-sm text-[var(--kc-text-variant)] sm:text-base">
            {t('intro')}
          </p>
        </motion.section>

        <section className="grid gap-5 md:grid-cols-3">
          {values.map((value) => (
            <motion.article
              key={value.titleKey}
              className="kc-card p-6 sm:p-7"
              initial={{ opacity: 0, x: -28 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={inViewConfig}
              transition={{ duration: 0.45, ease: 'easeOut' }}
            >
              <h2 className="font-display text-xl font-bold uppercase tracking-tight text-[var(--kc-text)]">{t(value.titleKey)}</h2>
              <p className="mt-3 text-sm text-[var(--kc-text-variant)]">{t(value.bodyKey)}</p>
            </motion.article>
          ))}
        </section>

        <motion.section
          className="kc-card p-6 sm:p-8"
          initial={{ opacity: 0, y: 28 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={inViewConfig}
          transition={{ duration: 0.5, ease: 'easeOut' }}
        >
          <h2 className="font-display text-2xl font-bold uppercase tracking-tight text-[var(--kc-text)] sm:text-3xl">
            {t('highlightsTitle')}
          </h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {milestones.map((item, index) => (
              <motion.div
                key={item.labelKey}
                className="flex min-h-[120px] flex-col rounded-2xl border border-[var(--kc-outline)] bg-[var(--kc-surface)] p-4"
                initial={{ opacity: 0, scale: 0.92, y: 14 }}
                whileInView={{ opacity: 1, scale: 1, y: 0 }}
                viewport={inViewConfig}
                transition={{ duration: 0.35, ease: 'easeOut', delay: index * 0.06 }}
              >
                <p className="font-display text-3xl font-black leading-tight text-[var(--kc-primary)]">{t(item.valueKey)}</p>
                <p className="mt-auto pt-2 text-[10px] uppercase tracking-[0.2em] text-[var(--kc-text-variant)]">{t(item.labelKey)}</p>
              </motion.div>
            ))}
          </div>
        </motion.section>

        <motion.section
          className="kc-card min-w-0 overflow-hidden p-5 sm:p-8"
          initial={{ opacity: 0, y: 28 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={inViewConfig}
          transition={{ duration: 0.5, ease: 'easeOut' }}
        >
          <h2 className="font-display text-xl font-bold uppercase tracking-tight text-[var(--kc-text)] sm:text-3xl">
            {t('facilitiesTitle')}
          </h2>
          <div className="mt-5 min-w-0 sm:mt-6">
            {facilitiesLoading ? (
              <div className={`grid gap-4 ${facilityGridColsClass(facilityCardsPerPage)}`}>
                {Array.from({ length: facilityCardsPerPage }).map((_, i) => (
                  <FacilityCardSkeleton key={i} />
                ))}
              </div>
            ) : (
              <FacilityCardsCarousel items={facilityItems} cardsPerPage={facilityCardsPerPage} />
            )}
          </div>
        </motion.section>
      </div>
    </div>
  )
}

export default AboutPage
