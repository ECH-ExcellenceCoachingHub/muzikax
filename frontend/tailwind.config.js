// Warm neutral scale built from the MuzikaX brand kit (imigongo black → bone).
// 950 = bg, 900 = surface, 800 = surface-2, 700 = line, 400 = text-muted, 100 = bone.
const neutralScale = {
  50: "#FAF7F2",
  100: "#F4EEE6",
  200: "#E4DCD1",
  300: "#CFC5B8",
  400: "#A79E93",
  500: "#81786E",
  600: "#4A433C",
  700: "#36312C",
  800: "#221F1C",
  900: "#171513",
  950: "#0E0D0C",
};

// Flame (brand orange #FF6A1A) and sun (accent #F5B83D) scales. Stock Tailwind
// orange/amber/yellow are remapped onto these so older markup stays on-brand.
const flameScale = {
  50: "#FFF3EB", 100: "#FFE2CF", 200: "#FFC39F", 300: "#FFA06A", 400: "#FF8440",
  500: "#FF6A1A", 600: "#E5560A", 700: "#A93600", 800: "#7A2800", 900: "#4D1900", 950: "#2B0E00",
};
const sunScale = {
  50: "#FEF8EB", 100: "#FDEDCB", 200: "#FBDC98", 300: "#F8CA66", 400: "#F5B83D",
  500: "#F5B83D", 600: "#D69A1F", 700: "#8A5A00", 800: "#6B4600", 900: "#4A3000", 950: "#2B1C00",
};

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    extend: {
      colors: {
        // Design tokens (see :root in src/app/globals.css). Opacity modifiers work: bg-surface/60
        background: {
          DEFAULT: "rgb(var(--background-rgb) / <alpha-value>)",
          deep: "rgb(var(--background-deep-rgb) / <alpha-value>)",
        },
        surface: {
          DEFAULT: "rgb(var(--surface-rgb) / <alpha-value>)",
          elevated: "rgb(var(--elevated-rgb) / <alpha-value>)",
          overlay: "rgb(var(--overlay-rgb) / <alpha-value>)",
        },
        foreground: "rgb(var(--text-primary-rgb) / <alpha-value>)",
        // Brand-kit colour names
        flame: {
          DEFAULT: "rgb(var(--flame-rgb) / <alpha-value>)",
          text: "var(--flame-text)",
        },
        "on-flame": "rgb(var(--on-flame-rgb) / <alpha-value>)",
        sun: "rgb(var(--sun-rgb) / <alpha-value>)",
        bone: "rgb(var(--bone-rgb) / <alpha-value>)",
        ink: "rgb(var(--on-flame-rgb) / <alpha-value>)",
        line: "var(--line)",
        success: "rgb(var(--success-rgb) / <alpha-value>)",
        warning: "rgb(var(--warning-rgb) / <alpha-value>)",
        danger: "rgb(var(--danger-rgb) / <alpha-value>)",
        info: "rgb(var(--info-rgb) / <alpha-value>)",
        // Pure white/black are replaced by bone and imigongo black.
        white: "#F4EEE6",
        black: "#0E0D0C",
        orange: flameScale,
        amber: sunScale,
        yellow: sunScale,
        primary: {
          DEFAULT: "rgb(var(--primary-rgb) / <alpha-value>)",
          hover: "rgb(var(--primary-hover-rgb) / <alpha-value>)",
          light: "rgb(var(--primary-light-rgb) / <alpha-value>)",
          glow: "var(--primary-glow)",
        },
        text: {
          primary: "rgb(var(--text-primary-rgb) / <alpha-value>)",
          secondary: "rgb(var(--text-secondary-rgb) / <alpha-value>)",
          muted: "rgb(var(--text-muted-rgb) / <alpha-value>)",
        },
        border: {
          light: "var(--border-light)",
          medium: "var(--border-medium)",
          strong: "var(--border-strong)",
        },
        glass: {
          bg: "var(--glass-bg)",
          border: "var(--glass-border)",
        },
        // One neutral scale for the whole app. Tailwind's stock gray/slate are
        // blue-tinted, which made every page look slightly different.
        // 950 = canvas, 900 = surface, 800 = elevated, 700 = overlay / borders.
        gray: neutralScale,
        slate: neutralScale,
        zinc: neutralScale,
        neutral: neutralScale,
        stone: neutralScale,
        // Off-brand hues from older screens fold into the brand palette.
        pink: flameScale,
        rose: flameScale,
        fuchsia: flameScale,
        purple: neutralScale,
        violet: neutralScale,
        indigo: neutralScale,
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'gradient-conic': 'conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))',
        // Gradients are retired by the brand kit: these resolve to flat flame.
        'primary-gradient': 'linear-gradient(#FF6A1A, #FF6A1A)',
        'gold-gradient': 'linear-gradient(#FF6A1A, #FF6A1A)',
        'sunset-gradient': 'linear-gradient(#FF6A1A, #FF6A1A)',
        'weave': "url('/brand/muzikax-pattern-weave-dark.svg')",
        'weave-strip': "url('/brand/weave-strip.svg')",
      },
      fontFamily: {
        sans: ['Manrope', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['Unbounded', 'Arial Black', 'system-ui', 'sans-serif'],
      },
      animation: {
        'fade-in': 'fadeIn 0.5s ease-in-out',
        'fade-in-delay': 'fadeIn 0.5s ease-in-out 0.2s both',
        'fade-in-delay-2': 'fadeIn 0.5s ease-in-out 0.4s both',
        'blob': 'blob 7s infinite',
        'gradient': 'gradient 8s linear infinite',
        'float': 'float 6s ease-in-out infinite',
        'pulse-glow': 'pulseGlow 2s ease-in-out infinite',
        'shimmer': 'shimmerShift 3s linear infinite',
        'slide-up-fade': 'slideUpFade 0.6s cubic-bezier(0.34, 1.56, 0.64, 1)',
        'scale-in': 'scaleIn 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: 0, transform: 'translateY(10px)' },
          '100%': { opacity: 1, transform: 'translateY(0)' },
        },
        blob: {
          '0%': { transform: 'translate(0px, 0px) scale(1)' },
          '33%': { transform: 'translate(30px, -50px) scale(1.1)' },
          '66%': { transform: 'translate(-20px, 20px) scale(0.9)' },
          '100%': { transform: 'translate(0px, 0px) scale(1)' },
        },
        gradient: {
          '0%': { backgroundPosition: '0% 50%' },
          '50%': { backgroundPosition: '100% 50%' },
          '100%': { backgroundPosition: '0% 50%' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-20px)' },
        },
        pulseGlow: {
          '0%, 100%': { 
            boxShadow: '0 0 0 0 rgba(255, 106, 26, 0.35)',
            opacity: '1'
          },
          '50%': { 
            boxShadow: '0 0 0 6px rgba(255, 106, 26, 0)',
            opacity: '0.8'
          },
        },
        shimmerShift: {
          '0%': { backgroundPosition: '0% 50%' },
          '100%': { backgroundPosition: '200% 50%' },
        },
        slideUpFade: {
          '0%': {
            opacity: 0,
            transform: 'translateY(40px)',
          },
          '100%': {
            opacity: 1,
            transform: 'translateY(0)',
          },
        },
        scaleIn: {
          '0%': {
            opacity: 0,
            transform: 'scale(0.9)',
          },
          '100%': {
            opacity: 1,
            transform: 'scale(1)',
          },
        },
      },
      backdropBlur: {
        xs: '2px',
        sm: '4px',
        md: '12px',
        lg: '16px',
        xl: '24px',
        '2xl': '40px',
      },
      boxShadow: {
        // Brand: no glows. Hairline borders on dark; one soft shadow for floating UI.
        'glow-primary': 'none',
        'glow-accent': 'none',
        'glow-gold': 'none',
        'card-lift': '0 12px 32px rgba(0, 0, 0, 0.45)',
        'neon': 'none',
        'float': '0 12px 32px rgba(0, 0, 0, 0.45)',
      },
      spacing: {
        '18': '4.5rem',
        '88': '22rem',
        '128': '32rem',
      },
      borderRadius: {
        'brand-sm': '6px',
        'brand-md': '12px',
        'brand-lg': '24px',
        'pill': '999px',
        '4xl': '2.5rem',
        '5xl': '3rem',
      },
    },
  },
  plugins: [],
}