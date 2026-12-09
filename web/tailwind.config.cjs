module.exports = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "var(--color-canvas)",
        panel: "var(--color-panel)",
        primary: "var(--color-primary)",
        secondary: "var(--color-secondary)",
        divider: "var(--color-divider)",
        accent: "var(--color-accent)",
      },
      fontFamily: {
        serif: ["var(--font-display)"],
        sans: ["var(--font-body)"],
        mono: ["var(--font-metadata)"],
      },
      fontSize: {
        "series-title": ["clamp(1.5rem, 2.8vw, 2.5rem)", { letterSpacing: "0.04em" }],
        metadata: ["0.75rem", { letterSpacing: "0.14em" }],
      },
      backdropBlur: {
        panel: "14px",
      },
    },
  },
};
