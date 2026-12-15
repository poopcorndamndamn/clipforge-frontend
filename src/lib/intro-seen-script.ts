// Runs while the page parses: a later page load in the same tab skips the landing slate and starts the hero at once.
// Kept as a plain string (not a Next <Script>) so it runs before first paint; shared between the root layout, which
// inlines it, and csp.ts, which allow-lists its exact SHA-256 hash in script-src. Keep these two uses in sync: if you
// edit this string, `npm run test -- csp` (src/lib/csp.test.ts) recomputes and checks the hash for you.
export const INTRO_SEEN = `try{if(sessionStorage.getItem("cf-intro")){document.documentElement.dataset.intro="seen"}else{sessionStorage.setItem("cf-intro","1")}}catch(e){}`;
