import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, Building2, CheckCircle2, Clock, Loader2, Mail, MapPin, Phone, ShieldCheck, User, Users } from 'lucide-react';
import { submitEarlyAccessRequest } from '../../services/earlyAccessService';
import { useMotionPreferences } from '../../hooks/useMotionPreferences';

gsap.registerPlugin(ScrollTrigger);

const INITIAL_FORM = {
  firmName: '',
  contactPerson: '',
  email: '',
  phone: '',
  city: '',
  teamSize: '',
  message: '',
  website: '', // honeypot
};

function isValidIndianPhone(raw) {
  const digits = String(raw || '').replace(/[\s\-().+]/g, '');
  return (
    /^[6-9]\d{9}$/.test(digits) ||
    /^0[6-9]\d{9}$/.test(digits) ||
    /^91[6-9]\d{9}$/.test(digits)
  );
}

const INPUT_CLASS =
  'w-full rounded-lg border bg-white py-2 pl-10 pr-3.5 text-sm text-slate-900 shadow-xs transition placeholder:text-slate-400 focus:outline-none focus:ring-4 disabled:bg-slate-50';

function Field({ id, label, required, optional, icon: Icon, error, className = '', children }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 flex items-center justify-between text-[13px] font-medium text-slate-800">
        <span>
          {label}
          {required && <span className="ml-0.5 text-rose-600">*</span>}
          {optional && <span className="font-normal text-slate-400"> (optional)</span>}
        </span>
      </label>
      <div className="relative">
        {Icon && (
          <Icon className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" strokeWidth={1.75} />
        )}
        {children}
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-1.5 flex items-center gap-1 text-xs text-rose-600">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}

const inputState = (hasError) =>
  hasError
    ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-100'
    : 'border-slate-200 focus:border-blue-600 focus:ring-blue-100';

const NEXT_STEPS = [
  { title: 'Send your details', text: 'Takes under a minute. No payment details needed.' },
  { title: 'We review your enquiry', text: 'Our team confirms your firm and reaches out by email or phone.' },
  { title: 'Your workspace goes live', text: 'You receive an activation link to set up your firm on Taxora.' },
];

export function ContactSection() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedEnquiry, setSubmittedEnquiry] = useState(null);
  const sectionRef = useRef(null);
  const { prefersReducedMotion } = useMotionPreferences();

  useEffect(() => {
    if (prefersReducedMotion || !sectionRef.current) return undefined;

    const ctx = gsap.context(() => {
      gsap.from('.contact-intro > *', {
        y: 30,
        opacity: 0,
        duration: 0.8,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: { trigger: '.contact-intro', start: 'top 85%', once: true },
      });
      gsap.from('.contact-card', {
        y: 50,
        opacity: 0,
        duration: 1,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: { trigger: '.contact-card', start: 'top 90%', once: true },
      });
    }, sectionRef);

    return () => ctx.revert();
  }, [prefersReducedMotion]);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
    if (apiError) setApiError('');
  };

  const validate = () => {
    const next = {};
    if (form.firmName.trim().length < 2) {
      next.firmName = 'Enter your CA firm name (at least 2 characters).';
    }
    if (form.contactPerson.trim().length < 2) {
      next.contactPerson = 'Enter the contact person name.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = 'Enter a valid email address.';
    }
    if (!isValidIndianPhone(form.phone)) {
      next.phone = 'Enter a valid 10-digit Indian mobile number.';
    }
    if (form.city.trim().length < 2) {
      next.city = 'Enter your city.';
    }
    if (form.teamSize !== '') {
      const n = Number(form.teamSize);
      if (!Number.isInteger(n) || n < 1 || n > 10000) {
        next.teamSize = 'Team size must be a whole number between 1 and 10000.';
      }
    }
    if (form.message.trim().length > 1500) {
      next.message = 'Message cannot exceed 1500 characters.';
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (!validate()) return;

    setSubmitting(true);
    setApiError('');
    try {
      const res = await submitEarlyAccessRequest({
        firmName: form.firmName.trim(),
        contactPerson: form.contactPerson.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        city: form.city.trim(),
        teamSize: form.teamSize === '' ? null : Number(form.teamSize),
        message: form.message.trim(),
        website: form.website,
      });
      setSubmittedEnquiry(res.enquiry || { firmName: form.firmName.trim() });
      setForm(INITIAL_FORM);
    } catch (err) {
      setApiError(err.message || 'Unable to submit your early access request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="contact" ref={sectionRef} className="relative border-t border-slate-200/70 bg-slate-50 py-20 sm:py-28">
      <div className="mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:gap-16 lg:px-8">
        <div className="contact-intro lg:sticky lg:top-28 lg:col-span-5 lg:self-start lg:pt-4">
          <p className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.18em] text-blue-800">
            <span className="h-px w-8 bg-blue-800/50" aria-hidden="true" />
            Early access
          </p>
          <h2 className="font-display mt-4 text-3xl leading-[1.15] text-slate-900 sm:text-4xl">
            Bring your firm onto Taxora, free during early access
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            Tell us a little about your practice. We onboard firms personally, so every enquiry is reviewed by our team.
          </p>

          <ol className="mt-10 space-y-6">
            {NEXT_STEPS.map((step, i) => (
              <li key={step.title} className="flex gap-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white font-mono text-xs font-medium text-slate-700">
                  {i + 1}
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-900">{step.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-10 flex flex-wrap gap-x-6 gap-y-3 border-t border-slate-200 pt-6 text-sm text-slate-600">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-slate-500" strokeWidth={1.75} />
              Reviewed by our team
            </span>
            <span className="inline-flex items-center gap-2">
              <Clock className="h-4 w-4 text-slate-500" strokeWidth={1.75} />
              Free during early access
            </span>
          </div>
        </div>

        <div className="contact-card rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_1px_2px_rgba(15,28,49,0.04),0_12px_32px_-12px_rgba(15,28,49,0.12)] sm:p-8 lg:col-span-7 lg:self-start">
          {submittedEnquiry ? (
            <div className="flex min-h-[24rem] flex-col items-center justify-center text-center" role="status">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-7 w-7" strokeWidth={1.75} />
              </div>
              <h3 className="mt-5 text-xl font-semibold text-slate-900">Request received</h3>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-600">
                Thank you. We have recorded the enquiry for{' '}
                <strong className="font-semibold text-slate-900">{submittedEnquiry.firmName}</strong> and will reach out
                shortly with onboarding details.
              </p>
              <button
                type="button"
                onClick={() => setSubmittedEnquiry(null)}
                className="mt-7 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Submit another enquiry
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate>
              <div className="mb-6 flex items-baseline justify-between gap-4">
                <h3 className="text-lg font-semibold text-slate-900">Request free early access</h3>
                <p className="shrink-0 text-xs text-slate-500">* Required</p>
              </div>

              {apiError && (
                <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700" role="alert">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{apiError}</span>
                </div>
              )}

              {/* Honeypot field hidden from users */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="ea-website">Website</label>
                <input
                  id="ea-website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={form.website}
                  onChange={(e) => setField('website', e.target.value)}
                />
              </div>

              <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
                <Field id="ea-firm-name" label="CA firm name" required icon={Building2} error={errors.firmName}>
                  <input
                    id="ea-firm-name"
                    type="text"
                    autoComplete="organization"
                    value={form.firmName}
                    onChange={(e) => setField('firmName', e.target.value)}
                    placeholder="Sharma & Associates"
                    disabled={submitting}
                    aria-invalid={Boolean(errors.firmName)}
                    aria-describedby={errors.firmName ? 'ea-firm-name-error' : undefined}
                    className={`${INPUT_CLASS} ${inputState(errors.firmName)}`}
                  />
                </Field>
                <Field id="ea-contact-person" label="Your name" required icon={User} error={errors.contactPerson}>
                  <input
                    id="ea-contact-person"
                    type="text"
                    autoComplete="name"
                    value={form.contactPerson}
                    onChange={(e) => setField('contactPerson', e.target.value)}
                    placeholder="CA Ananya Sharma"
                    disabled={submitting}
                    aria-invalid={Boolean(errors.contactPerson)}
                    aria-describedby={errors.contactPerson ? 'ea-contact-person-error' : undefined}
                    className={`${INPUT_CLASS} ${inputState(errors.contactPerson)}`}
                  />
                </Field>
                <Field id="ea-email" label="Work email" required icon={Mail} error={errors.email}>
                  <input
                    id="ea-email"
                    type="email"
                    autoComplete="email"
                    value={form.email}
                    onChange={(e) => setField('email', e.target.value)}
                    placeholder="partner@yourfirm.in"
                    disabled={submitting}
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? 'ea-email-error' : undefined}
                    className={`${INPUT_CLASS} ${inputState(errors.email)}`}
                  />
                </Field>
                <Field id="ea-phone" label="Mobile number" required icon={Phone} error={errors.phone}>
                  <input
                    id="ea-phone"
                    type="tel"
                    autoComplete="tel"
                    value={form.phone}
                    onChange={(e) => setField('phone', e.target.value)}
                    placeholder="+91 98765 43210"
                    disabled={submitting}
                    aria-invalid={Boolean(errors.phone)}
                    aria-describedby={errors.phone ? 'ea-phone-error' : undefined}
                    className={`${INPUT_CLASS} ${inputState(errors.phone)}`}
                  />
                </Field>
                <Field id="ea-city" label="City" required icon={MapPin} error={errors.city}>
                  <input
                    id="ea-city"
                    type="text"
                    autoComplete="address-level2"
                    value={form.city}
                    onChange={(e) => setField('city', e.target.value)}
                    placeholder="Mumbai"
                    disabled={submitting}
                    aria-invalid={Boolean(errors.city)}
                    aria-describedby={errors.city ? 'ea-city-error' : undefined}
                    className={`${INPUT_CLASS} ${inputState(errors.city)}`}
                  />
                </Field>
                <Field id="ea-team-size" label="Team size" optional icon={Users} error={errors.teamSize}>
                  <input
                    id="ea-team-size"
                    type="number"
                    min="1"
                    max="10000"
                    inputMode="numeric"
                    value={form.teamSize}
                    onChange={(e) => setField('teamSize', e.target.value)}
                    placeholder="10"
                    disabled={submitting}
                    aria-invalid={Boolean(errors.teamSize)}
                    aria-describedby={errors.teamSize ? 'ea-team-size-error' : undefined}
                    className={`${INPUT_CLASS} ${inputState(errors.teamSize)}`}
                  />
                </Field>
              </div>

              <div className="mt-4">
                <label htmlFor="ea-message" className="mb-1 flex items-center justify-between text-[13px] font-medium text-slate-800">
                  <span>
                    Message <span className="font-normal text-slate-400">(optional)</span>
                  </span>
                  <span className={`text-xs font-normal ${form.message.length > 1500 ? 'text-rose-600' : 'text-slate-400'}`}>
                    {form.message.length}/1500
                  </span>
                </label>
                <textarea
                  id="ea-message"
                  rows={2}
                  value={form.message}
                  onChange={(e) => setField('message', e.target.value)}
                  placeholder="How does your firm collect client documents today?"
                  disabled={submitting}
                  aria-invalid={Boolean(errors.message)}
                  className={`${INPUT_CLASS.replace('pl-10', 'pl-3.5')} resize-y ${inputState(errors.message)}`}
                />
                {errors.message && <p className="mt-1.5 text-xs text-rose-600">{errors.message}</p>}
              </div>

              <div className="mt-6 flex flex-col-reverse gap-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs leading-relaxed text-slate-500 sm:max-w-xs">
                  By submitting, you agree to our{' '}
                  <Link to="/privacy-policy" className="font-medium text-slate-700 underline underline-offset-2 hover:text-slate-900">
                    Privacy Policy
                  </Link>
                  .
                </p>
                <button
                  type="submit"
                  disabled={submitting}
                  className="group inline-flex items-center justify-center gap-2 rounded-lg bg-blue-900 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-950 disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Submitting…
                    </>
                  ) : (
                    <>
                      Request early access
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
