import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';
import { HeroSection } from '../components/sections/HeroSection';
import { DocumentMarquee } from '../components/sections/DocumentMarquee';
import { AiBulkUploadSection } from '../components/sections/AiBulkUploadSection';
import { ProblemStatementSection } from '../components/sections/ProblemStatementSection';
import { ScrollProgress } from '../components/common/ScrollProgress';
import { BackToTop } from '../components/common/BackToTop';
import { FeaturesSection } from '../components/sections/FeaturesSection';
import { HowItWorksSection } from '../components/sections/HowItWorksSection';
import { SecuritySection } from '../components/sections/SecuritySection';
import { SecurityAndBenefitsSection } from '../components/sections/SecurityAndBenefitsSection';
import { FaqSection } from '../components/sections/FaqSection';
import { ContactSection } from '../components/sections/ContactSection';
import { useMotionPreferences } from '../hooks/useMotionPreferences';
import { useSmoothScroll } from '../hooks/useSmoothScroll';

export function HomePage() {
  const { prefersReducedMotion } = useMotionPreferences();
  useSmoothScroll({ enabled: !prefersReducedMotion });

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-white text-slate-900">
      <ScrollProgress />
      <Navbar />
      <main className="flex-1">
        <HeroSection />
        <DocumentMarquee />
        <ProblemStatementSection />
        <AiBulkUploadSection />
        <FeaturesSection />
        <HowItWorksSection />
        <SecuritySection />
        <SecurityAndBenefitsSection />
        <FaqSection />
        <ContactSection />
      </main>
      <Footer />
      <BackToTop />
    </div>
  );
}
