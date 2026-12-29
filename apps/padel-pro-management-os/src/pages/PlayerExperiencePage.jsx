import BookingPromoSection from '../components/player-experience/BookingPromoSection'
import FacilitiesGridSection from '../components/player-experience/FacilitiesGridSection'
import FinalCtaSection from '../components/player-experience/FinalCtaSection'
import ImmersiveExperienceSection from '../components/player-experience/ImmersiveExperienceSection'
import PlayerHeroSection from '../components/player-experience/PlayerHeroSection'
import SocialPlaySection from '../components/player-experience/SocialPlaySection'
import TestimonialsSection from '../components/player-experience/TestimonialsSection'

function PlayerExperiencePage() {
  const heroImage =
    'https://lh3.googleusercontent.com/aida-public/AB6AXuCCdPJbUzNGCdngZaQlHjvdnuMv0otckR4Tl0h5FAU9iKGD9Wb9QzYEp9dn8DBswEl8Svwtim-wIMOhcBdGtryvQUEQ1eIOxUCYxbLgOnBk9e0cboGaunXhJGeopOO-xTmCB7xvy65sk1AATkPpa_2Xhk8GxAQmyD3S3ZbS5mB3qvIiSyP15UcnXfX78N38qqM3zvcqA8ROx8UuzFgkhxeVadoz21fg4Lq_R4k0uIVvZ_oBk7zfY-AnM1a8JOHELF8GJ-_FFUFU_Q'
  const smashImage =
    'https://lh3.googleusercontent.com/aida-public/AB6AXuAvN2HRB7cjKxpptPV_ANRLLjR8feg6uah01F590IZqnUF-QtUgBuADXacR7sKuZ1lQVOr3Ks9T_PEdI-eNfvFgzHrphZFXpgS4soop_ZcgeMG_lX8wqqxz3IaoM1fvbR-5eWX_h5ifuzOHwUPYUTUqWtS8VCYhpdC3ZlV6tFi0ZbuNNsRPkvrXP0O9uoN2erYuKDIZGr1lBjDxB32FzjD8umqoXEaiTx5W33i84Rnh_4eiDOeMeeuzQAHqUSHsSKW_EdKew_0Jcw'
  const rallyImage =
    'https://lh3.googleusercontent.com/aida-public/AB6AXuDi_4GWXdlkfFAFC9if4zfIYYMm1xhFvcgz1KuSaCeHgPEQcfyhJSpB3ytIIzoWDMgCFvUlvtX01I1MpGvnWxrgd8xA04nW-eE-Qen9SMhb-FiniHDYzXy9V6IiHQC0qVgzkhdNfxTxL6j3Gi5UGOkjui0xDj7T7hQImPARgQlgqdq5j7EqcU30EJgwbtuO-Lef-g4c7fiXBE2psRaE717KjAL3mfcEbmDo7P6EmeKxFalXJ1J9wSl3WJDq-IvVm3fcw-J1tZ8CPw'
  const socialCards = [
    {
      title: 'Community Hub',
      image:
        'https://lh3.googleusercontent.com/aida-public/AB6AXuAHK57zM0c49gyNMBQWza7ES5vXVT7_cwbw2QaNUd0X-o9zYfWMa0uYJ9DT9W8mgTjpe3lvKVQc0uSGgmMVs4XMoNyFm0kZEeRKpbL6Iigm9t4vwRpigqXcO0pIOZHHV27NlYdUBNMmmX9a5isNVXPCoOH3bpbY9Mprc77H423ibLgmFqiim89pcj3_hMAxatBXGcYcNhbF-T2dCG5mBKSPrX0E4otOSbCE1aVW2xfQLTnq5PO3laH92VSFRH8A--saJVbBGwYrWQ',
    },
    {
      title: 'The Lounge',
      image:
        'https://lh3.googleusercontent.com/aida-public/AB6AXuBHVzorI13BLFxjUvZ9r1leUvFvu1eTfUgXRwF41z75mXUGAjXl_teubica8TmZrIiScTmNfcYc5HZgXxaM86UoeXznQQG3Tc-7eQhYAVJD5dFrw4qQHirhD3TDacgrKsDn_gV2WiSZ0XgjeMSASZOMhg-G02x7QQmjGmXZisNmG1E3uI82SaK5ivYRDGpwjTrFPJQ6wU6uUvH4GlUushmZqVKDrkHPEkeO0rTyn0_gJqMTylADWdYPiJ94SI1OcAXq694wpXVrrA',
    },
    {
      title: 'Pro Shop',
      image:
        'https://lh3.googleusercontent.com/aida-public/AB6AXuAgD1-hx2zfZPcRkazirsA11LlXcOSIx_owgtz5-FYD54R9tZpjW_evBw8M29b6q7AIL3-EsLJdJ73aJlIbt4wsBMprhBe7Qnvz12YO8lGZv2Ie7MS8gxvW3sWLEY-Upbh89T9bNv_1StLboKz-NY0lK1mzJPFPxE72iKN_i1bUInj7JvMpnlTuJRZMhUzvRgroO7UI4hRvSXAW_BJzqgqViiZ2-S_pEaRbnkd4ET1Cjecm_o_T4lWo2iJg8A5yZHJBWdxCZ4PoCQ',
    },
  ]

  return (
    <>
      <PlayerHeroSection heroImage={heroImage} />
      <ImmersiveExperienceSection smashImage={smashImage} rallyImage={rallyImage} />
      <SocialPlaySection cards={socialCards} />
      <BookingPromoSection />
      <FacilitiesGridSection />
      <TestimonialsSection />
      <FinalCtaSection />
    </>
  )
}

export default PlayerExperiencePage
