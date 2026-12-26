/**
 * Who runs this site, set for the production build. A plain module on purpose: the privacy and terms pages render on the server,
 * and a constant imported there from a "use client" file arrives as a function that throws, not as the text.
 */
export const COMPANY = process.env.NEXT_PUBLIC_COMPANY_NAME || "Hilitr";
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "";
