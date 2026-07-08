/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: {
        // Primary = indigo (#6366f1). 500 is the brand colour, 600 the dark
        // gradient end, 400 the light highlight (per the design system).
        primary: {
          50: "#eef2ff",
          100: "#e0e7ff",
          200: "#c7d2fe",
          300: "#a5b4fc",
          400: "#818cf8",
          500: "#6366f1",
          600: "#4f46e5",
          700: "#4338ca",
          800: "#3730a3",
          900: "#312e81",
        },
        secondary: { DEFAULT: "#f59e0b", dark: "#d97706" },
        accent: { DEFAULT: "#ec4899", dark: "#db2777" },
        success: { DEFAULT: "#10b981", dark: "#059669" },
        danger: { DEFAULT: "#ef4444", dark: "#dc2626" },
        warning: { DEFAULT: "#f59e0b", dark: "#b45309" },
        ink: { DEFAULT: "#0f172a", light: "#1e293b" },
      },
      borderRadius: {
        sm: "12px",
        DEFAULT: "16px",
        lg: "24px",
      },
      boxShadow: {
        soft: "0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -1px rgba(0,0,0,0.06)",
        float: "0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04)",
        glow: "0 6px 20px rgba(99,102,241,0.35)",
      },
      backgroundImage: {
        "hero-gradient": "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
        "primary-gradient": "linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)",
        "success-gradient": "linear-gradient(135deg, #10b981, #059669)",
        "warning-gradient": "linear-gradient(135deg, #f59e0b, #d97706)",
        "danger-gradient": "linear-gradient(135deg, #ef4444, #dc2626)",
        "search-gradient": "linear-gradient(135deg, #f97316, #ea580c)",
        "ai-gradient": "linear-gradient(135deg, #6366f1, #ec4899)",
      },
      keyframes: {
        float: {
          "0%,100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-10px)" },
        },
      },
      animation: {
        float: "float 3s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
