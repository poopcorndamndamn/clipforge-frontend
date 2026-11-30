import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const config = [
  ...nextVitals,
  ...nextTs,
  // public/vendor is third-party runtime copied by scripts/vendor-local-ai.mjs; public/local/whisper.worker.js is a plain static worker.
  { ignores: [".next/**", "node_modules/**", "src/lib/api-types.ts", "next-env.d.ts", "public/vendor/**", "public/local/**"] },
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "react-hooks/set-state-in-effect": "off",
      "react/no-unescaped-entities": "off", // apostrophes/quotes in JSX copy are valid HTML
    },
  },
];

export default config;
