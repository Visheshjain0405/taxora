# Taxora Landing Page – Animation Architecture

## 1. Libraries Used

- **GSAP (`gsap` + `ScrollTrigger`)**: Primary scroll-driven animation engine and Hero entrance timeline.
- **Lenis (`lenis`)**: Smooth wheel scrolling synchronized with `gsap.ticker` and `ScrollTrigger.update()`.
- **Three.js / R3F / Drei**: still listed in `package.json` but no longer imported; safe to uninstall.
- **Framer Motion (`framer-motion`)**: UI micro-interactions (CTA hover/tap states, active navbar indicator, mobile menu drawer, FAQ accordion transitions, and chatbot panel transitions).

---

## 2. Product Visuals (no WebGL)

The earlier Three.js scenes were replaced with HTML/CSS product illustrations animated by GSAP, which read better for CA firms and remove the ~930 KB WebGL chunk:

- `src/components/hero/HeroProductMockup.jsx`: app window showing a Taxora AI bulk-upload batch (rows stagger in, stats count up, statuses resolve once).
- `AiBulkUploadSection.jsx`: documents fly from a drop zone through the AI scanner into client folders.
- `FeaturesSection.jsx`: bento tiles, each with a small product view (library, requests, portal, review, notifications, activity).
- `HowItWorksSection.jsx`: one product view per onboarding step inside a window frame.
- `SecuritySection.jsx`: five panels (firm isolation, sign-in, role matrix, private storage, expiring link countdown).

All client names in these illustrations are fictional sample data.

---

## 3. Scroll Experience (GSAP ScrollTrigger)

Section by section, top to bottom:

| Section | Effect |
| --- | --- |
| `ScrollProgress` | Fixed gradient reading-progress bar (Framer Motion `useScroll` + spring). |
| `Navbar` | Transparent at the top, frosted once scrolled; slides away on scroll down and returns on scroll up. |
| `HeroSection` | Masked word-by-word headline reveal; the product mockup scales from 0.94 to 1 as you scroll. |
| `DocumentMarquee` | One row of document types whose speed boosts with scroll velocity. |
| `ProblemStatementSection` | Tall desktop: pinned; the problem paragraph lights up word by word as you scroll while the "scattered sources" chips fade. Other screens: same word scrub without pinning. |
| `AiBulkUploadSection` | Pinned on tall desktop (scrubbed without pin elsewhere): 16 documents fly through the AI scanner into four client folders; counter, folder counts and step highlighting follow scroll progress. |
| `FeaturesSection` | Bento tiles reveal in batches (`ScrollTrigger.batch`); each tile's mini view animates once when in view. |
| `HowItWorksSection` | Tall desktop: pinned stepper; a progress line fills, the active step expands and the product view crossfades. Other screens: alternating text/view rows that reveal on scroll. |
| `SecuritySection` | Tall desktop: pinned horizontal scroll of five panels; vertical scroll moves the track and a scrollbar thumb, the active panel is highlighted, and the step numbers jump to a panel. Other screens / reduced motion: native swipe carousel with scroll snap driving the same scrollbar. |
| `SecurityAndBenefitsSection` ("Why Taxora") | Dark panel zooms in (scale 0.82 → 1) as it arrives and zooms back out as it leaves; inner content counter-zooms; benefit cells reveal in batches. |
| `FaqSection` | Staggered item reveal. |
| `ContactSection` | Intro and steps rise in; form card rises in. The intro column is sticky on desktop. |
| `Footer` | Large "Taxora" wordmark rises from the bottom edge, scrubbed to scroll. |
| `SectionHeading` (shared) | Eyebrow → masked word reveal → subtitle, triggered once on enter. |

Rules followed everywhere:

- Every effect lives inside `gsap.context(() => { ... }, ref)` in a `useEffect` that returns `ctx.revert()`.
- Desktop/mobile variants use `gsap.matchMedia()` inside the context so they swap cleanly on resize.
- GSAP and Framer Motion never animate the same element: cards use an outer wrapper for GSAP reveals and an inner `motion.*` element for hover lift.
- Tailwind v4 `translate-*`/`scale-*` utilities use the CSS `translate`/`scale` properties, which combine with GSAP's `transform`. Do not rely on a Tailwind `scale-x-0` for an element GSAP scales; set the start value with `gsap.set` instead.

---

## 4. Lenis Smooth Scrolling Integration

- Managed in `src/hooks/useSmoothScroll.js`, invoked on `HomePage.jsx` with `enabled: !prefersReducedMotion`.
- Synchronizes `lenis.on('scroll', ScrollTrigger.update)` and drives `lenis.raf(time * 1000)` via `gsap.ticker`.
- The active instance is shared through `src/lib/smoothScroll.js`. Use `scrollToTarget(id)` / `handleAnchorClick(e, href)` for in-page links (navbar, footer, hero CTAs, back-to-top) so anchors use the same eased scroll with a navbar offset.
- `ScrollTrigger.refresh()` runs after web fonts and `window.load` so pin lengths are measured on the final layout; a `#hash` in the URL is honoured after mount.

---

## 5. Mobile Fallback & Reduced-Motion Support

- Centralized in `src/hooks/useMotionPreferences.js`:
  - Tracks `(prefers-reduced-motion: reduce)` and `(max-width: 767px)` media queries.
- Pinning only happens under `PIN_QUERY` (`src/lib/breakpoints.js`, width ≥ 1024px and height ≥ 760px), matched by the Tailwind `pin:` variant. Shorter or narrower screens get stacked or swipe layouts so nothing is cut off.
- On **mobile**: GSAP distances/staggers are reduced and hover lifts are disabled.
- On **reduced-motion**: Lenis smooth scrolling is disabled, GSAP entrance/scroll animations are skipped, pinned stories show their stacked layouts, and Framer Motion transitions use `0` duration.

---

## 6. Performance Optimizations

- `vite.config.js` splits React, GSAP/Lenis, Framer Motion and icons into separate vendor chunks for stable caching.
- `dpr={[1, 1.5]}` caps pixel ratio on high-DPI displays.
- `clearProps: 'transform,opacity'` releases inline GSAP styles after entrance reveals complete.
- `overflow-x-clip` on `HomePage.jsx` prevents horizontal overflow while preserving sticky navbar behavior.

---

## 7. Visual Design Rules

- **Palette** (defined in `src/index.css` `@theme`, overriding Tailwind scales): navy brand (`blue-*`, primary actions `blue-900`), slate neutrals, navy-ink dark sections (`slate-950`), muted green (`emerald-*`) for success/approved states only.
- **Type**: Inter everywhere. Headings use `.font-display` (Inter semibold, tight tracking). Emphasis inside headlines uses `.text-accent` (navy), never gradient text.
- **Icons**: lucide line icons at `strokeWidth` 1.75 in plain bordered or white tiles; no decorative illustrations standing in for icons.
- **Avoid** (reads as templated / AI-generated): gradient text or buttons, blurred glow orbs, grid backgrounds, neon/coloured shadows, cursor spotlights, pulsing or bouncing indicators, 3D tilt.
- **Pinning is height-aware**: pinned sections use the `pin:` variant / `PIN_QUERY` (`src/lib/breakpoints.js`), which needs at least 1024×760. Shorter windows get the stacked layout so content is never cut off.
- Motion carries the premium feel: pinned scroll stories, masked headline reveals, scrubbed progress, restrained parallax.
