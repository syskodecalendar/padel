import { AnimatePresence, motion } from 'framer-motion'
import type { ReactNode } from 'react'

function SummaryDrawer({
  open,
  onClose,
  children,
}: {
  open: boolean
  onClose: () => void
  children: ReactNode
}) {
  return (
    <AnimatePresence>
      {open ? (
        <>
          <motion.button
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-[60] bg-[#1A1718]/40 md:hidden"
          />
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ duration: 0.22 }}
            className="fixed bottom-0 left-0 right-0 z-[70] rounded-t-2xl border-t border-[var(--kc-outline)] bg-[var(--kc-surface-low)] p-4 md:hidden"
          >
            {children}
          </motion.div>
        </>
      ) : null}
    </AnimatePresence>
  )
}

export default SummaryDrawer
