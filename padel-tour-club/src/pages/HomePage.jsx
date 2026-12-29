import BuiltForChampionsSection from '../components/home/BuiltForChampionsSection'
import HeroSection from '../components/home/HeroSection'
import HowItWorksSection from '../components/home/HowItWorksSection'
import IndoorCourtsSection from '../components/home/IndoorCourtsSection'
import ReadyToPlayCta from '../components/home/ReadyToPlayCta'
import StatsBar from '../components/home/StatsBar'
import TestimonialsSection from '../components/home/TestimonialsSection'

function HomePage() {
  return (
    <>
      <HeroSection />
      <StatsBar />
      <HowItWorksSection />
      <BuiltForChampionsSection />
      <IndoorCourtsSection />
      <TestimonialsSection />
      <ReadyToPlayCta />
    </>
  )
}

export default HomePage
