import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';

export function LegalPlaceholderPage({ title, summary }) {
  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <Navbar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-16 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Home
        </Link>

        <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50/60 p-8">
          <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-600/20">
            Pending Publication
          </span>
          <h1 className="mt-3 font-display text-2xl font-bold text-slate-900 sm:text-3xl">
            {title}
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-600">{summary}</p>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            This placeholder page is provided while formal legal documentation is finalized for
            Taxora&apos;s early-access launch. For questions prior to onboarding, please submit an
            enquiry through the early-access form on the home page.
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
