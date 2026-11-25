import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#F4F4F4",
        ink: "#16161A",
        panel: "rgba(255,255,255,0.86)",
        accent: "#2F6BFF",
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      boxShadow: {
        float: "0 1px 2px rgba(0,0,0,0.06), 0 8px 28px rgba(0,0,0,0.10)",
      },
    },
  },
  plugins: [],
};

export default config;
