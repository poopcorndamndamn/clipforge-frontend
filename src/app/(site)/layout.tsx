import { SiteFooter, SiteHeader } from "@/components/site/site-chrome";
import { SmoothScroll } from "@/components/site/landing/motion";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col">
      <SmoothScroll />
      <a href="#content" className="sr-only z-[100] rounded-full bg-foreground px-4 py-2 text-background focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Skip to content
      </a>
      <SiteHeader />
      {/* the header floats; pages start below it, except the landing hero which runs full-bleed under it */}
      <main id="content" className="flex-1 pt-[72px]">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
