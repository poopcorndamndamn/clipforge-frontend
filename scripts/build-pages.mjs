// Builds the PUBLIC WEBSITE ONLY as plain static files for GitHub Pages (output goes to ./out).
//
// GitHub Pages serves static files and nothing else, but the Hilitr app needs a running server (accounts, projects, the
// API). So this build keeps the marketing and legal pages (home, security, privacy, terms) and swaps everything that needs
// the server for honest "not online yet" pages: sign in, create account and the contact form.
//
// It DELETES the app screens from the working copy before building, so it only runs on GitHub's throw-away build machine
// (GITHUB_ACTIONS=true) or in a scratch copy you made on purpose (PAGES_BUILD_IN_COPY=1). Never run it in your real checkout.
//
// Settings (environment): PAGES_BASE_PATH   sub-path of the site, e.g. /clipforge-frontend (empty for a user/organisation page)
//                         PAGES_SITE_URL    full public address, used in the sitemap
//                         PAGES_CONTACT_EMAIL  public contact address shown on the contact page (optional)
//                         PAGES_COMPANY     name shown on the legal pages (optional)
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
if (process.env.GITHUB_ACTIONS !== "true" && process.env.PAGES_BUILD_IN_COPY !== "1") {
  console.error("build-pages: refusing to run. It deletes the app screens from this folder. Use it in GitHub Actions, or in a scratch copy with PAGES_BUILD_IN_COPY=1.");
  process.exit(1);
}

const base = (process.env.PAGES_BASE_PATH || "").replace(/\/$/, "");
const siteUrl = process.env.PAGES_SITE_URL || "";
const contact = process.env.PAGES_CONTACT_EMAIL || "";
const company = process.env.PAGES_COMPANY || "Hilitr";
const at = (p) => join(root, p);
const write = (p, text) => {
  mkdirSync(dirname(at(p)), { recursive: true });
  writeFileSync(at(p), text);
};

// 1. Remove everything that needs the server, and the on-device engine files the public site never loads.
for (const p of ["src/proxy.ts", "src/proxy.test.ts", "src/next-config.test.ts", "src/app/(app)", "src/app/(auth)", "public/vendor", "public/local", "out", ".next"]) rmSync(at(p), { recursive: true, force: true });

// 2. Honest replacements for the pages the site links to.
write(
  "src/components/site/coming-soon.tsx",
  `import Link from "next/link";
import { Button } from "@/components/ui/button";

export function ComingSoon({ title }: { title: string }) {
  return (
    <section className="mx-auto max-w-xl px-5 py-24 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-4 leading-relaxed text-muted">
        This is the public preview of the Hilitr website. The app itself is not online yet, so there is nothing to sign in to. Read how it works, or get in touch to hear when it opens.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button asChild variant="primary">
          <Link href="/">Back to the site</Link>
        </Button>
        <Button asChild variant="secondary">
          <Link href="/contact">Get in touch</Link>
        </Button>
      </div>
    </section>
  );
}
`,
);
for (const [dir, title] of [
  ["login", "The app is not online yet"],
  ["register", "Accounts are not open yet"],
]) {
  write(
    `src/app/(site)/${dir}/page.tsx`,
    `import type { Metadata } from "next";
import { ComingSoon } from "@/components/site/coming-soon";

export const metadata: Metadata = { title: ${JSON.stringify(title)} };

export default function Page() {
  return <ComingSoon title={${JSON.stringify(title)}} />;
}
`,
  );
}
write(
  "src/app/(site)/contact/page.tsx",
  `import type { Metadata } from "next";

export const metadata: Metadata = { title: "Contact" };

const EMAIL = ${JSON.stringify(contact)};

export default function Contact() {
  return (
    <section className="mx-auto max-w-xl px-5 py-24">
      <h1 className="text-3xl font-semibold tracking-tight">Contact</h1>
      <p className="mt-4 leading-relaxed text-muted">
        {EMAIL ? (
          <>Questions, feedback or want to hear when Hilitr opens? Write to <a className="text-accent-strong underline underline-offset-2" href={"mailto:" + EMAIL}>{EMAIL}</a>.</>
        ) : (
          <>The contact form needs a server and opens together with the app. Until then, this preview site cannot receive messages.</>
        )}
      </p>
    </section>
  );
}
`,
);

// 3. Static-export settings: plain files, served from the repository's sub-path, no server features.
write(
  "next.config.ts",
  `import type { NextConfig } from "next";

const config: NextConfig = {
  output: "export",
  basePath: ${JSON.stringify(base)},
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  poweredByHeader: false,
};

export default config;
`,
);

// 4. Build.
const env = {
  ...process.env,
  NODE_ENV: "production",
  NEXT_TELEMETRY_DISABLED: "1",
  NEXT_PUBLIC_STATIC_SITE: "1",
  NEXT_PUBLIC_SITE_URL: siteUrl,
  NEXT_PUBLIC_COMPANY_NAME: company,
  NEXT_PUBLIC_CONTACT_EMAIL: contact,
};
const r = spawnSync(process.execPath, [join(root, "node_modules", "next", "dist", "bin", "next"), "build"], { cwd: root, env, stdio: "inherit" });
if (r.status !== 0) process.exit(r.status ?? 1);
if (!existsSync(at("out/index.html"))) {
  console.error("build-pages: the build finished but out/index.html is missing.");
  process.exit(1);
}
writeFileSync(at("out/.nojekyll"), "");
console.log(`build-pages: static site written to ${at("out")} (base path "${base}")`);
