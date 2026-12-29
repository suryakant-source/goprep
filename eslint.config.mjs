import next from "eslint-config-next";

const config = [
  ...next,
  {
    ignores: [".next/**", ".vercel/**", ".open-next/**", "out/**", "node_modules/**", "coverage/**", "next-env.d.ts"],
  },
];

export default config;
