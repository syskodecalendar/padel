import KineticCardGrid from '../components/kinetic/KineticCardGrid'
import KineticHero from '../components/kinetic/KineticHero'
import KineticScoreTicker from '../components/kinetic/KineticScoreTicker'
import KineticSplitSection from '../components/kinetic/KineticSplitSection'

const cards = [
  {
    title: 'Prime Courts',
    description: 'Tournament-grade surfaces with high-contrast night lighting.',
    image:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuAa9iLZUCpGItfU_SCs9AO_YQUIHCCSbm-zUr6BmH8HYWrTuz_XHmKN1V2k08FI8nNwmE5EjVRViVscz3pDpjIjwUviADFxS14TNarMBYIdKZa2Tqr717jf-7Oe4V2jenlhYx33D3drJF1VMpZj37r2ymDAvZFWhpiRQaScISz50fTPhB4dtpLX_36UQdDNCJs7pCip4B17EWeR1tP5jHGMj-tSLbXgKD3A8oHRy6PrvFIzcKEHvRWZdIoDNc7MybQa3BOhjCwiwA',
  },
  {
    title: 'Elite Coaching',
    description: 'Performance-focused drills from certified pro trainers.',
    image:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuD7FbPTok0yVKSZRFevMQN5cAc8lGBFJzY3Uj6UiKJAV0d_mandlqv5cYBqryU04b942RpNnUbTORjgPMNnCkUEYGIlspXRyPtTu4DnhkFixZEMlT1_bcAoxIhQynY_MVpURN68DeN2R0MzbOzQcurDx2yawAP1SSE_J2fz1TpnVlLe5HF39SWhQ0TJy6kDkTXjNZkkMmpGueTJSvGhxtF9xMRefsB4jQWERkQFhkPhH3gg6jASBKrAoo5rdTGvWN4usb9TGbtR_A',
  },
  {
    title: 'Recovery Studio',
    description: 'Recovery routines built for high-frequency players.',
    image:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuCrnA10qtt1pJzvsF_YWek4ayyUTB1NiQ-RWlVT1Y5JlDd1ZDmZesPAxota4gNn6vWUkZ8NB0GzMt-IIv-D1xGpEKOpygOm5676E37dnQtcfwS04fNAzqqGFdZhs3lksWEWktggUtknsCWNda0xecKx3Cm4KVsZIgvp6M0sMl_bY8HXZaXi2n4GEgRsWb03bGVQwPtzN-mAi4QKEalp5XjhzWLhbWazRIPADnwPh9OdA5OyNCWSPZIURAHHBTf6KlA2cmssBFf6Ug',
  },
]

function LetsPadelRedesignPage() {
  return (
    <div className="section-shell space-y-12 py-8 sm:space-y-16 sm:py-12">
      {/* Original static HTML render preserved as requested */}
      {/*
      <section className="mx-auto w-full max-w-[1500px] px-3 py-4">
        <iframe src="/stitch/lets-padel-redesign.html" title="Let's Padel Redesign" className="h-[calc(100vh-140px)] w-full rounded-2xl border border-slate-200 bg-white shadow-sm" />
      </section>
      */}
      <KineticHero
        eyebrow="Kinetic Court"
        title="Let's Padel Redesign"
        subtitle="A bold, high-contrast sports experience engineered for speed, clarity, and premium performance."
        image="https://lh3.googleusercontent.com/aida-public/AB6AXuCCdPJbUzNGCdngZaQlHjvdnuMv0otckR4Tl0h5FAU9iKGD9Wb9QzYEp9dn8DBswEl8Svwtim-wIMOhcBdGtryvQUEQ1eIOxUCYxbLgOnBk9e0cboGaunXhJGeopOO-xTmCB7xvy65sk1AATkPpa_2Xhk8GxAQmyD3S3ZbS5mB3qvIiSyP15UcnXfX78N38qqM3zvcqA8ROx8UuzFgkhxeVadoz21fg4Lq_R4k0uIVvZ_oBk7zfY-AnM1a8JOHELF8GJ-_FFUFU_Q"
        primaryCta="Book a Match"
        secondaryCta="Explore Courts"
      />
      <KineticScoreTicker />
      <KineticSplitSection
        title="Power and Precision"
        body="Experience aggressive pace with refined control through premium court surfaces and calibrated arena lighting."
        image="https://lh3.googleusercontent.com/aida-public/AB6AXuAvN2HRB7cjKxpptPV_ANRLLjR8feg6uah01F590IZqnUF-QtUgBuADXacR7sKuZ1lQVOr3Ks9T_PEdI-eNfvFgzHrphZFXpgS4soop_ZcgeMG_lX8wqqxz3IaoM1fvbR-5eWX_h5ifuzOHwUPYUTUqWtS8VCYhpdC3ZlV6tFi0ZbuNNsRPkvrXP0O9uoN2erYuKDIZGr1lBjDxB32FzjD8umqoXEaiTx5W33i84Rnh_4eiDOeMeeuzQAHqUSHsSKW_EdKew_0Jcw"
      />
      <KineticCardGrid cards={cards} />
    </div>
  )
}

export default LetsPadelRedesignPage
