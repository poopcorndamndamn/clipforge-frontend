import type { Metadata } from "next";
import { AppProviders } from "@/components/app/app-providers";

// Everything under this layout is behind the sign-in: keep it out of search results even if a link leaks.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppProviders>{children}</AppProviders>;
}
