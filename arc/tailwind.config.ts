import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', "Inter", "system-ui", "-apple-system", "sans-serif"],
        display: ['"Barlow Condensed"', "system-ui", "sans-serif"],
      },
      colors: {
        bg: "#0A0A0B",
        surface: "#141416",
        raised: "#1C1C1F",
        line: "#2A2A2E",
        ink: "#F5F5F2",
        muted: "#9A9AA2",
        faint: "#5E5E66",
        volt: "#D4FF3A",
        ember: "#FF5A1F",
        sky: "#3AA0FF",
        good: "#35D07F",
        warn: "#FFB020",
        bad: "#FF4D4D",
      },
      borderRadius: { xl2: "1.25rem", xl3: "1.75rem" },
      boxShadow: { lift: "0 10px 30px rgb(0 0 0 / .45)" },
    },
  },
  plugins: [],
};
export default config;
