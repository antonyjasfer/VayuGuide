import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { VayuGuideWorkspace } from "@/components/VayuGuideWorkspace";
import type { JSX } from "react";

const SKIP_LINK_CLASSES =
  "sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-slate-900 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:outline-none focus:ring-2 focus:ring-slate-900 focus:ring-offset-2";

/** Landing page: static header/footer rendered on the server around the interactive workspace. */
export default function HomePage(): JSX.Element {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <a href="#main-content" className={SKIP_LINK_CLASSES}>
        Skip to main content
      </a>
      <SiteHeader />
      <main id="main-content" className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <VayuGuideWorkspace />
      </main>
      <SiteFooter />
    </div>
  );
}
