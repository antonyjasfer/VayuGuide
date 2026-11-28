import { Wind } from "lucide-react";
import { VayuGuideWorkspace } from "@/components/VayuGuideWorkspace";

/** Landing page: static header/footer rendered on the server around the interactive workspace. */
export default function HomePage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-slate-900 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:outline-none focus:ring-2 focus:ring-slate-900 focus:ring-offset-2"
      >
        Skip to main content
      </a>

      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Wind className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                VayuGuide — Urban Air Quality &amp; Winter Smog Assistant
              </h1>
              <p className="text-sm text-slate-700">
                Real-time CPCB NAQI telemetry, low-emission routines &amp; quantified health impact
                for Indian households
              </p>
            </div>
          </div>

          <nav aria-label="Primary sections" className="flex flex-wrap items-center gap-4 text-sm">
            <a
              href="#aqi-overview-heading"
              className="font-medium text-slate-700 hover:text-slate-900 focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
            >
              Live AQI
            </a>
            <a
              href="#decision-heading"
              className="font-medium text-slate-700 hover:text-slate-900 focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
            >
              Why
            </a>
            <a
              href="#impact-heading"
              className="font-medium text-slate-700 hover:text-slate-900 focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
            >
              Impact Math
            </a>
            <a
              href="#advisory-heading"
              className="font-medium text-slate-700 hover:text-slate-900 focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
            >
              Advisory Plan
            </a>
            <a
              href="#chat-heading"
              className="font-medium text-slate-700 hover:text-slate-900 focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
            >
              Ask AI
            </a>
          </nav>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <VayuGuideWorkspace />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-slate-700 sm:px-6">
          <p>
            VayuGuide · Telemetry via Open-Meteo Air Quality &amp; Geocoding APIs · Computed with
            official Indian CPCB NAQI breakpoints.
          </p>
          <p>
            Advisory guidance supports healthy urban routines and does not replace emergency medical
            care.
          </p>
        </div>
      </footer>
    </div>
  );
}
