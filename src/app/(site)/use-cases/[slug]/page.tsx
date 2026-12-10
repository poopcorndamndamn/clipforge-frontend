import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { UseCasePage } from "@/components/site/product/use-case-page";
import { USE_CASE_DATA } from "@/components/site/product/use-cases";

export const dynamicParams = false;

export function generateStaticParams() {
  return USE_CASE_DATA.map((u) => ({ slug: u.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const uc = USE_CASE_DATA.find((u) => u.slug === slug);
  return uc ? { title: `For ${uc.label.toLowerCase()}`, description: uc.intro } : {};
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const uc = USE_CASE_DATA.find((u) => u.slug === slug);
  if (!uc) notFound();
  return <UseCasePage uc={uc} />;
}
