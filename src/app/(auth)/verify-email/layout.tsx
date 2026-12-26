import type { Metadata } from "next";

// The address carries a one-time token: never index it, and never send it on as a referrer.
export const metadata: Metadata = { title: "Email confirmation", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function VerifyEmailLayout({ children }: { children: React.ReactNode }) {
  return children;
}
