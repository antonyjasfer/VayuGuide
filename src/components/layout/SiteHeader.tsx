import { Wind } from "lucide-react";
import type { JSX } from "react";

/** In-page navigation: label → section heading id. */
const NAV_LINKS: ReadonlyArray<{ readonly label: string; readonly target: string }> = [
  { label: "Live AQI", target: "aqi-overview-heading" },
  { label: "Why", target: "decision-heading" },
  { label: "Impact Math", target: "impact-heading" },
  { label: "Advisory Plan", target: "advisory-heading" },
  { label: "Ask AI", target: "chat-heading" },
];

const NAV_LINK_CLASSES =
  "font-medium text-slate-700 hover:text-slate-900 focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900";

/** Brand, the page's single h1 and the section navigation. */
export function SiteHeader(): JSX.Element {
  return (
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
          {NAV_LINKS.map(({ label, target }) => (
            <a key={target} href={`#${target}`} className={NAV_LINK_CLASSES}>
              {label}
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}
