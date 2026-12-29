import { motion, useReducedMotion } from 'framer-motion'

function AnimatedSectionWrapper({ children, visible, delay = 0 }) {
  const reduceMotion = useReducedMotion()

  if (!visible) return null

  return (
    <motion.section
      initial={reduceMotion ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay }}
    >
      {children}
    </motion.section>
  )
}

export default AnimatedSectionWrapper
