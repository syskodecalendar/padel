import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { navigateToBooking } from '../../utils/authReturnTo'

function CinematicCtaSection() {
  const navigate = useNavigate()
  const { t } = useTranslation('home')

  return (
    <section className="relative overflow-hidden py-32 sm:py-44">
      <div className="absolute inset-0 z-0">
        <div className="absolute inset-0 z-10 bg-[#101415]/80 backdrop-blur-sm" />
        <img
          src="https://lh3.googleusercontent.com/aida-public/AB6AXuAdpMx3zHigRPRl82gpbAIG1dZwGz5IG5iUU_C6jPW5UjBY8JwNFF0yaxNmVnHmzR-TwJcsTmwZAbvKefbDoi8LLDXRt1VhO_mz-5kIJ-LpnTHf_bpv0Sw8ZFoq11HbnvZ2h-D-qeAqAOBpqwppMBY8_a5fdtcrf3fhSqAYPxl2_4RzUC8gRAB7gG3HQ84jCF-4Zqs8cZmdyCmTqoA9YyLDkzXS5bjsNH_uAGIjKUFPSWnMRxH2ybdTyXIE5K_nTEmdAb0rbUfHbmI"
          alt={t('ctaImageAlt')}
          className="h-full w-full object-cover"
          loading="lazy"
        />
      </div>
      <div className="section-shell relative z-20 text-center">
        <h2 className="font-display text-5xl font-black uppercase tracking-[-0.04em] text-white sm:text-7xl">
          {t('ctaTitle')}
        </h2>
        <p className="mx-auto mt-5 max-w-2xl font-body text-xl text-white/65">
          {t('ctaBody')}
        </p>
        <button
          type="button"
          className="mt-10 rounded-full bg-[var(--kc-primary)] px-10 py-5 text-xl font-black uppercase tracking-[0.18em] text-[#261a00] shadow-[0_0_28px_rgba(250,189,0,0.28)] transition hover:scale-105"
          onClick={() => navigateToBooking(navigate)}
        >
          {t('ctaBookNow')}
        </button>
      </div>
    </section>
  )
}

export default CinematicCtaSection
