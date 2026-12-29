import type { ReactNode } from 'react'

function AnimatedSectionWrapper({
  children,
  visible,
}: {
  children: ReactNode
  visible: boolean
}) {
  if (!visible) return null

  return <section>{children}</section>
}

export default AnimatedSectionWrapper
