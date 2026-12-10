// The marketing site's page map. Navigation, the footer, the sitemap and each page's chapter strip all read from here.

export interface SitePage {
  href: string;
  label: string;
  /** One line for menus and cards. */
  blurb: string;
}

/** A clip's journey through CLIPFORGE, in order. Each product page is one chapter. */
export const CHAPTERS: SitePage[] = [
  { href: "/clipping", label: "AI clipping", blurb: "Find the moments worth keeping, ranked with reasons" },
  { href: "/captions", label: "Captions", blurb: "Word-timed captions in five styles, edited line by line" },
  { href: "/reframe", label: "Reframe", blurb: "A crop that follows the speaker, or the action" },
  { href: "/editing", label: "Editor", blurb: "Trim, tighten and dress the clip before it ships" },
  { href: "/export", label: "Export & plan", blurb: "Render the MP4, draft the post, plan when it goes out" },
];

export const USE_CASES: SitePage[] = [
  { href: "/use-cases/podcasts", label: "Podcasts", blurb: "A week of clips from every episode" },
  { href: "/use-cases/agencies", label: "Agencies", blurb: "Client footage, cut in your client's brand" },
  { href: "/use-cases/education", label: "Education", blurb: "The teaching moments out of long lectures" },
  { href: "/use-cases/creators", label: "Creators", blurb: "Your streams and videos, recut for the feed" },
];
