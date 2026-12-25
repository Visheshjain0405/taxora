import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { SectionHeading } from '../common/SectionHeading';
import { useMotionPreferences } from '../../hooks/useMotionPreferences';

gsap.registerPlugin(ScrollTrigger);

const FAQS = [
  {
    q: 'What is Taxora?',
    a: 'Taxora is a multi-tenant document management platform built for Chartered Accountants and CA firms to organize client documents, request files, and collaborate securely through a dedicated Client Portal.',
  },
  {
    q: 'Who can use Taxora?',
    a: 'Taxora is designed for Chartered Accountants, CA firms, accounting professionals, tax consultants, and their individual or business clients.',
  },
  {
    q: 'Is early access free?',
    a: 'Yes. Taxora is currently provided completely free for early-access CA firms so practices can use the platform in real-world workflows and share feedback.',
  },
  {
    q: 'How does a CA firm get started?',
    a: 'Submit your firm details using the Request Free Early Access form below. Once your firm workspace is onboarded, your CA Admin receives an activation link to set a password and sign in.',
  },
  {
    q: 'Can clients access their documents?',
    a: 'Yes. CA Admins can invite clients to activate their own Client Portal account, where clients can view and download their shared documents and submit requested files.',
  },
  {
    q: 'How does Taxora AI bulk upload work?',
    a: "Upload up to 500 PDFs or images in one batch. Taxora AI reads each document and suggests the client, document type and financial year. You review the suggestions, correct anything if needed, and approve. Nothing is filed or shared with clients until you approve. Documents are analysed using Google's Gemini AI.",
  },
  {
    q: "What if a staff member's phone is lost or an office PC crashes?",
    a: "Your client documents are not affected. Files uploaded to Taxora are stored in secure cloud storage under your firm's account, not on any one person's phone or computer, so your team can still access them from any device.",
  },
  {
    q: 'How are documents shared securely?',
    a: 'Documents are stored in private Google Cloud Storage under firm-isolated prefixes and delivered using short-lived signed access links after authenticating the firm or client user.',
  },
];

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState(0);
  const { prefersReducedMotion } = useMotionPreferences();
  const sectionRef = useRef(null);

  useEffect(() => {
    if (prefersReducedMotion || !sectionRef.current) return undefined;
    const ctx = gsap.context(() => {
      gsap.from('.faq-item', {
        y: 24,
        opacity: 0,
        duration: 0.7,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: { trigger: '.faq-list', start: 'top 85%', once: true },
      });
    }, sectionRef);
    return () => ctx.revert();
  }, [prefersReducedMotion]);

  return (
    <section id="faq" ref={sectionRef} className="py-20 sm:py-28">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="FAQ"
          title="Frequently Asked Questions"
          subtitle="Clear answers about early access, onboarding, and client document collaboration."
        />

        <div className="faq-list mt-12 space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={item.q}
                className={`faq-item rounded-2xl border bg-white transition-[border-color,box-shadow] ${
                  isOpen ? 'border-slate-300 shadow-sm' : 'border-slate-200/90 shadow-xs hover:border-slate-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <span className="text-sm font-semibold text-slate-900 sm:text-base">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`h-4.5 w-4.5 shrink-0 text-slate-400 transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-blue-600' : ''
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={prefersReducedMotion ? false : { height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={prefersReducedMotion ? undefined : { height: 0, opacity: 0 }}
                      transition={{ duration: prefersReducedMotion ? 0 : 0.22, ease: 'easeOut' }}
                      className="overflow-hidden"
                    >
                      <div className="px-6 pb-5 text-sm leading-relaxed text-slate-600">
                        {item.a}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
