import type { JSX } from "react";

/** Data attribution and the medical-care disclaimer. */
export function SiteFooter(): JSX.Element {
  return (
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
  );
}
