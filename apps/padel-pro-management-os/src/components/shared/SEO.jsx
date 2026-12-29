import { useEffect } from 'react'

const SITE_NAME = 'Padel Tour Club'
const DEFAULT_DESCRIPTION =
  'Book premium padel courts, choose your slot, and confirm your match in minutes. Our club offers modern facilities, flexible durations, and seamless booking.'
const DEFAULT_KEYWORDS =
  'padel court booking, book padel court, padel club, indoor padel, outdoor padel, padel booking online, sports facility booking'

function upsertMeta({ name, property, content }) {
  if (!content) return
  const selector = name ? `meta[name="${name}"]` : `meta[property="${property}"]`
  let tag = document.head.querySelector(selector)
  if (!tag) {
    tag = document.createElement('meta')
    if (name) tag.setAttribute('name', name)
    if (property) tag.setAttribute('property', property)
    document.head.appendChild(tag)
  }
  tag.setAttribute('content', content)
}

function removeCanonical() {
  document.head.querySelector('link[rel="canonical"]')?.remove()
}

function removeJsonLd() {
  document.head.querySelector('#seo-json-ld')?.remove()
}

function SEO({
  title = 'Padel Court Booking and Club Experience',
  description = DEFAULT_DESCRIPTION,
  keywords = DEFAULT_KEYWORDS,
  canonicalPath = window.location.pathname,
  image,
  type = 'website',
  noindex = false,
}) {
  useEffect(() => {
    const pageTitle = `${title} | ${SITE_NAME}`
    document.title = pageTitle

    upsertMeta({
      name: 'robots',
      content: noindex ? 'noindex, nofollow' : 'index, follow',
    })
    upsertMeta({
      name: 'googlebot',
      content: noindex ? 'noindex, nofollow' : 'index, follow',
    })

    if (noindex) {
      removeCanonical()
      removeJsonLd()
      return () => {
        upsertMeta({ name: 'robots', content: 'index, follow' })
        upsertMeta({ name: 'googlebot', content: 'index, follow' })
      }
    }

    const canonicalUrl = `${window.location.origin}${canonicalPath}`
    const imageUrl =
      typeof image === 'string' && image
        ? image.startsWith('http://') || image.startsWith('https://')
          ? image
          : `${window.location.origin}${image.startsWith('/') ? image : `/${image}`}`
        : undefined

    upsertMeta({ name: 'description', content: description })
    upsertMeta({ name: 'keywords', content: keywords })
    upsertMeta({ property: 'og:title', content: pageTitle })
    upsertMeta({ property: 'og:description', content: description })
    upsertMeta({ property: 'og:type', content: type })
    upsertMeta({ property: 'og:url', content: canonicalUrl })
    upsertMeta({ property: 'twitter:card', content: 'summary_large_image' })
    upsertMeta({ property: 'twitter:title', content: pageTitle })
    upsertMeta({ property: 'twitter:description', content: description })
    if (imageUrl) {
      upsertMeta({ property: 'og:image', content: imageUrl })
      upsertMeta({ property: 'twitter:image', content: imageUrl })
    }

    let canonicalTag = document.head.querySelector('link[rel="canonical"]')
    if (!canonicalTag) {
      canonicalTag = document.createElement('link')
      canonicalTag.setAttribute('rel', 'canonical')
      document.head.appendChild(canonicalTag)
    }
    canonicalTag.setAttribute('href', canonicalUrl)

    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'SportsActivityLocation',
      name: SITE_NAME,
      description,
      url: canonicalUrl,
      sport: 'Padel',
      makesOffer: {
        '@type': 'Offer',
        name: 'Padel Court Booking',
        description: 'Reserve padel courts by date, time, and duration.',
      },
    }

    let script = document.head.querySelector('#seo-json-ld')
    if (!script) {
      script = document.createElement('script')
      script.setAttribute('id', 'seo-json-ld')
      script.setAttribute('type', 'application/ld+json')
      document.head.appendChild(script)
    }
    script.textContent = JSON.stringify(jsonLd)
  }, [canonicalPath, description, image, keywords, noindex, title, type])

  return null
}

export default SEO
