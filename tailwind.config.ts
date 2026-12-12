import forms from "@tailwindcss/forms";
import containerQueries from "@tailwindcss/container-queries";
import plugin from "tailwindcss/plugin";
import scrollbar from "tailwind-scrollbar";
import type { Config } from "tailwindcss";

const tailwindConfig: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./pages/**/*.{js,ts,jsx,tsx}",
    "./components/**/*.{js,ts,jsx,tsx}",
    "./standalone/**/*.{js,ts,jsx,tsx,mdx}",
    // The API docs are their own install root with Tailwind CSS 4. Scanning
    // them would also walk their node_modules and build output.
    "!./standalone/api-docs/**",
  ],
  prefix: "tw-",
  corePlugins: {
    preflight: false,
  },
  future: {
    hoverOnlyWhenSupported: true,
  },
  theme: {
    extend: {
      boxShadow: {
        "drop-btn-inactive":
          "0px -4px 2px 0px rgba(0, 0, 0, 0.25) inset, 0px 2px 1px 0px rgba(255, 255, 255, 0.25) inset",
        "drop-btn-active":
          "0px 0px 120px 0px #9917FF, 0px 0px 1px 3px rgba(255, 255, 255, 0.10), 0px -1px 2px 0px rgba(0, 0, 0, 0.25) inset, 0px 1px 1px 0px rgba(255, 255, 255, 0.25) inset",
      },
      screens: {
        "3xl": "2048px",
      },
      fontSize: {
        label: ["11px", { letterSpacing: "0.14em" }],
        meta: "13px",
        body: ["15px", { lineHeight: "1.72" }],
        xxs: ["0.8125rem", "20px"],
        md: ["0.9375rem", "24px"],
      },
      letterSpacing: {
        title: "-0.02em",
        identity: "-0.01em",
        rank: "-0.03em",
        ordinal: "0.04em",
      },
      colors: {
        "primary-300": "#84ADFF",
        "primary-400": "#528BFF",
        "primary-500": "#3F69FC",
        "primary-600": "#395FE4",
        error: "#F97066",
        success: "#83BF6E",
        "iron-350": "#B0B0B0",
        green: "#3CCB7F",
        red: "#F97066",
        iron: {
          50: "#F5F5F5",
          100: "#EFEFF1",
          200: "#ECECEE",
          300: "#CECFD4",
          400: "#93939F",
          500: "#848490",
          600: "#60606C",
          650: "#4C4C55",
          700: "#37373E",
          800: "#26272B",
          900: "#1C1C21",
          950: "#131316",
        },
      },
      gridTemplateColumns: {
        13: "repeat(13, minmax(0, 1fr))",
      },
      zIndex: {
        1000: "1000",
      },
      keyframes: {
        "sidebar-control-in": {
          from: { opacity: "0", transform: "scale(0.96)" },
          to: { opacity: "1", transform: "scale(1)" },
        },
        "sidebar-account-fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "loading-bar": {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(100%)" },
        },
        "trophy-appear": {
          "0%": {
            opacity: "0",
            transform: "scale(0.9) translateY(4px)",
          },
          "100%": {
            opacity: "1",
            transform: "scale(1) translateY(0)",
          },
        },
        "gradient-shift": {
          "0%": {
            "background-position": "0% 50%",
          },
          "50%": {
            "background-position": "100% 50%",
          },
          "100%": {
            "background-position": "0% 50%",
          },
        },
        "gradient-x": {
          "0%, 100%": {
            "background-position": "0% 50%",
          },
          "50%": {
            "background-position": "100% 50%",
          },
        },
        fadeIn: {
          "0%": {
            opacity: "0",
          },
          "100%": {
            opacity: "1",
          },
        },
        "sidebar-flyout-in": {
          "0%": {
            opacity: "0",
            transform: "translate3d(-4px, 0, 0)",
          },
          "100%": {
            opacity: "1",
            transform: "translate3d(0, 0, 0)",
          },
        },
        "sidebar-account-menu-in": {
          "0%": {
            opacity: "0",
            transform: "translate3d(0, 4px, 0)",
          },
          "100%": {
            opacity: "1",
            transform: "translate3d(0, 0, 0)",
          },
        },
        slideUp: {
          "0%": {
            opacity: "0",
            transform: "translateY(20px)",
          },
          "100%": {
            opacity: "1",
            transform: "translateY(0)",
          },
        },
        slideDown: {
          "0%": {
            opacity: "1",
            transform: "translateY(0)",
          },
          "100%": {
            opacity: "0",
            transform: "translateY(20px)",
          },
        },
        shake: {
          "0%, 100%": { transform: "translateX(0)" },
          "20%, 60%": { transform: "translateX(-4px)" },
          "40%, 80%": { transform: "translateX(4px)" },
        },
        "gallery-reveal": {
          "0%": {
            opacity: "0.7",
            transform: "translateY(4px) perspective(1000px) rotateX(2deg)",
          },
          "100%": {
            opacity: "1",
            transform: "translateY(0) perspective(1000px) rotateX(0)",
          },
        },
        "fade-in-out": {
          "0%": { opacity: "0.8" },
          "100%": { opacity: "0.4" },
        },
        "heart-beat-soft": {
          "0%, 100%": {
            transform: "scale(1)",
            opacity: "0.86",
          },
          "18%": {
            transform: "scale(1.08)",
            opacity: "1",
          },
          "32%": {
            transform: "scale(1.01)",
            opacity: "0.94",
          },
          "52%": {
            transform: "scale(1.05)",
            opacity: "0.98",
          },
        },
        "spin-y": {
          "0%": {
            transform: "translateZ(0) rotateY(0deg)",
          },
          "100%": {
            transform: "translateZ(0) rotateY(360deg)",
          },
        },
        "poll-result-fill": {
          "0%": {
            transform: "scaleX(0)",
          },
          "100%": {
            transform: "scaleX(var(--poll-result-fill-scale))",
          },
        },
        "poll-result-stats-in": {
          "0%": {
            opacity: "0",
            transform: "translateX(1rem)",
          },
          "100%": {
            opacity: "1",
            transform: "translateX(0)",
          },
        },
        "boosted-preview-marquee": {
          "0%, 12%": {
            transform: "translate3d(0, 0, 0)",
          },
          "88%, 100%": {
            transform: "translate3d(-50%, 0, 0)",
          },
        },
        "hero-float": {
          "0%, 100%": {
            transform: "translate3d(0, 0, 0) rotate(var(--hero-rotate))",
          },
          "50%": {
            transform: "translate3d(0, -12px, 0) rotate(var(--hero-rotate))",
          },
        },
      },
      animation: {
        "sidebar-control-in": "sidebar-control-in 125ms ease-out",
        "sidebar-account-fade-in": "sidebar-account-fade-in 125ms ease-out",
        "loading-bar": "loading-bar 1.5s infinite",
        "trophy-appear": "trophy-appear 0.3s ease-out forwards",
        "gradient-shift": "gradient-shift 8s ease infinite",
        "gradient-x": "gradient-x 3s ease infinite",
        "spin-slow": "spin 15s linear infinite",
        fadeIn: "fadeIn 0.3s ease-out forwards",
        "sidebar-flyout-in":
          "sidebar-flyout-in 160ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "sidebar-account-menu-in":
          "sidebar-account-menu-in 160ms cubic-bezier(0.22, 1, 0.36, 1) both",
        slideUp: "slideUp 0.3s ease-out forwards",
        slideDown: "slideDown 0.3s ease-out forwards",
        shake: "shake 0.3s ease-in-out",
        "gallery-reveal":
          "gallery-reveal 0.6s cubic-bezier(0.4, 0, 0.2, 1) forwards",
        "fade-in-out": "fade-in-out 2s ease-in-out infinite alternate",
        "heart-beat-soft": "heart-beat-soft 2.8s ease-in-out infinite",
        "spin-y": "spin-y 4s linear infinite",
        "poll-result-fill": "poll-result-fill 0.7s ease-out forwards",
        "poll-result-stats-in": "poll-result-stats-in 0.5s ease-out forwards",
        "boosted-preview-marquee":
          "boosted-preview-marquee 14s linear infinite",
        "hero-float": "hero-float 6s ease-in-out infinite",
      },
      backgroundSize: {
        "gradient-pos": "200% 200%",
        200: "200% 200%",
      },
    },
  },
  plugins: [
    forms({
      strategy: "class",
    }),
    scrollbar({ nocompatible: true }),
    containerQueries,
    plugin(({ addVariant }) => {
      // body[data-fine-pointer] is behavioral evidence of a mouse/trackpad
      // set by helpers/touch-first.helpers.ts — it overrides browsers that
      // mis-report hover/pointer capabilities.
      addVariant("desktop-hover", [
        "@media (any-hover: hover)",
        "body[data-fine-pointer] &",
      ]);
      // `touch-only` is the exact complement of the query above: tailwind runs
      // with `hoverOnlyWhenSupported`, so every `hover:`/`group-hover:` utility
      // ships inside `(hover: hover) and (pointer: fine)`. Any browser that
      // denies it cannot fire a CSS hover reveal at all, and must therefore
      // keep the always-visible form — phones, tablets, hybrids in tablet
      // posture, and Windows laptops that mis-report while a trackpad drives
      // the cursor.
      //
      // Deliberately NOT `body:not([data-fine-pointer])`. #3115 suppressed
      // this on the premise that `data-fine-pointer` turns desktop-hover
      // styles back on, but that only holds for capability-only
      // `desktop-hover:tw-*` utilities — the tag cannot reach anything stacked
      // with `hover:`, because that sits inside the media query the browser is
      // denying. Suppressing the touch form there left those controls with no
      // reachable state at all (reported on a Surface Pro 8).
      //
      // Fails open by construction: a browser too old to understand these
      // features evaluates them false, so the negation matches and the
      // affordance stays visible.
      addVariant(
        "touch-only",
        "@media not all and (hover: hover) and (pointer: fine)"
      );
    }),
  ],
};

export default tailwindConfig;
