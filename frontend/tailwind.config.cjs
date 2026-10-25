// tailwind.config.cjs
module.exports = {
  darkMode: "class", // enable dark mode via class "dark"
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: "#0ea5e9", // cyan-500
        secondary: "#111827", // gray-900
      },
    },
  },
  plugins: [],
};
