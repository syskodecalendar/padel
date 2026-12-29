// import GhostCTAButton from '../shared/buttons/GhostCTAButton'
// import PrimaryCTAButton from '../shared/buttons/PrimaryCTAButton'
// import GlassPanel from '../shared/GlassPanel'

// function PlayerHeroSection({ heroImage }) {
//   return (
//     <section className="relative overflow-hidden">
//       <div className="absolute inset-0">
//         <img src={heroImage} alt="Padel hero background" className="h-full w-full object-cover opacity-30" />
//         <div className="absolute inset-0 bg-gradient-to-b from-transparent via-black/40 to-black" />
//       </div>
//       <div className="section-shell relative flex min-h-[70vh] flex-col justify-center py-12 sm:min-h-[80vh]">
//         <h1 className="font-display max-w-4xl text-5xl font-bold uppercase leading-[0.9] tracking-tight text-white sm:text-7xl md:text-8xl">
//           Feel the <span className="text-lime-300">Game</span>
//         </h1>
//         <p className="mt-6 max-w-2xl text-sm text-white/70 sm:text-base">
//           Fast rallies. Real competition. Pure fun. Experience elite padel performance in a
//           cinematic, modern venue.
//         </p>
//         <div className="mt-8 flex flex-wrap gap-4">
//           <PrimaryCTAButton className="bg-lime-300 neon-glow">Book a Court</PrimaryCTAButton>
//           <GhostCTAButton>View Availability</GhostCTAButton>
//         </div>

//         <GlassPanel className="blue-glow-ring mt-10 w-full max-w-sm p-4 sm:p-6">
//           <p className="text-[10px] uppercase tracking-[0.2em] text-white/60">Fast Booking</p>
//           <div className="mt-3 space-y-2">
//             <div className="flex items-center justify-between rounded-lg border border-white/10 bg-black/40 px-3 py-2">
//               <span className="text-xs">Today, 18:00</span>
//               <span className="rounded bg-lime-300/20 px-2 py-1 text-[10px] text-lime-300">2 Left</span>
//             </div>
//             <div className="flex items-center justify-between rounded-lg border border-white/10 bg-black/40 px-3 py-2">
//               <span className="text-xs">Today, 20:30</span>
//               <span className="rounded bg-white/10 px-2 py-1 text-[10px] text-white/50">Full</span>
//             </div>
//           </div>
//         </GlassPanel>
//       </div>
//     </section>
//   )
// }

// export default PlayerHeroSection


//=====================

import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import { useRef } from 'react'
import GhostCTAButton from '../shared/buttons/GhostCTAButton'
import PrimaryCTAButton from '../shared/buttons/PrimaryCTAButton'

const trustPills = ['4.8 rating', '1,200+ weekly matches', '12 pro courts live']

function PlayerHeroSection({ heroImage }) {
  const sectionRef = useRef(null)
  const reduceMotion = useReducedMotion()
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end start'],
  })

  const bgScale = useTransform(scrollYProgress, [0, 1], reduceMotion ? [1, 1] : [1, 1.08])
  const contentY = useTransform(scrollYProgress, [0, 1], reduceMotion ? [0, 0] : [0, -36])
  const panelY = useTransform(scrollYProgress, [0, 1], reduceMotion ? [0, 0] : [0, -60])

  return (
    <section ref={sectionRef} className="relative overflow-hidden px-4 sm:px-6">
      <motion.div className="absolute inset-0" style={{ scale: bgScale }}>
        <img src={heroImage} alt="Padel hero background" className="h-full w-full object-cover opacity-45" />
      </motion.div>
      <div className="absolute inset-0 bg-gradient-to-b from-black/15 via-black/40 to-black" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_22%_30%,rgba(0,153,255,0.24),transparent_45%),radial-gradient(circle_at_76%_72%,rgba(191,255,0,0.14),transparent_35%)]" />

      <motion.div
        style={{ y: contentY }}
        className="section-shell relative grid min-h-[74vh] items-center py-14 md:min-h-[82vh] md:grid-cols-12 md:gap-8"
      >
        <div className="md:col-span-7">
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="mb-3 inline-block rounded-full border border-white/15 bg-black/35 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.24em] text-[#9fcaff]"
          >
            Elite booking experience
          </motion.p>

          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05, duration: 0.25 }}
            className="font-display max-w-4xl text-5xl font-bold uppercase leading-[0.9] tracking-tight text-white sm:text-6xl md:text-7xl"
          >
            Book Elite Courts <span className="text-lime-300">in Seconds</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.25 }}
            className="mt-5 max-w-2xl text-sm text-white/75 sm:text-base"
          >
            Court, date, slot, done. A fast premium flow built for players who want to spend less
            time booking and more time playing.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15, duration: 0.25 }}
            className="mt-7 flex flex-wrap gap-3"
          >
            <PrimaryCTAButton className="bg-lime-300 shadow-[0_0_22px_rgba(191,255,0,0.35)] hover:brightness-105">
              Book a Court
            </PrimaryCTAButton>
            <GhostCTAButton className="hover:translate-y-[-1px]">View Availability</GhostCTAButton>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.25 }}
            className="mt-6 flex flex-wrap gap-2"
          >
            {trustPills.map((pill) => (
              <span
                key={pill}
                className="rounded-full border border-white/15 bg-black/35 px-3 py-1 text-[10px] uppercase tracking-[0.16em] text-white/70"
              >
                {pill}
              </span>
            ))}
          </motion.div>
        </div>

        <motion.div
          style={{ y: panelY }}
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.15, duration: 0.25 }}
          className="mt-10 hidden md:col-span-5 md:block"
        >
          <div className="rounded-3xl border border-white/15 bg-black/40 p-5 backdrop-blur-xl shadow-[0_20px_60px_rgba(0,0,0,0.45)]">
            <p className="text-[10px] uppercase tracking-[0.2em] text-white/55">Live booking pulse</p>
            <div className="mt-4 space-y-3">
              <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                <p className="text-xs text-white">Center Court • 60 min</p>
                <p className="mt-1 text-[11px] text-white/60">Today, 18:00</p>
              </div>
              <div className="rounded-xl border border-[#0099ff]/30 bg-[#0099ff]/10 p-3">
                <p className="text-xs text-white">Sky Arena 02 • 90 min</p>
                <p className="mt-1 text-[11px] text-white/75">Today, 20:00</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                <p className="text-xs text-white">Vault 03 • 120 min</p>
                <p className="mt-1 text-[11px] text-white/60">Today, 21:30</p>
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </section>
  )
}

export default PlayerHeroSection