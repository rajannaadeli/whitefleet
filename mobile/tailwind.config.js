/** @type {import('tailwindcss').Config} */

// Maps a CSS variable (defined in global.css) to a tailwind color so that
// `bg-surface`, `text-primary`, etc. resolve to the active light/dark token
// and still support opacity modifiers (e.g. bg-brand/10).
const withVar = (name) => `hsl(var(--${name}) / <alpha-value>)`;

module.exports = {
  // dark mode driven by a `.dark` class on the root (NativeWind toggles it
  // from the device color scheme; see src/providers).
  darkMode: 'class',
  content: ['./app/**/*.{js,ts,tsx}', './src/**/*.{js,ts,tsx}', './components/**/*.{js,ts,tsx}'],

  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      fontFamily: {
        // Plus Jakarta Sans — weights map to the useFonts keys in _layout.tsx
        sans: ['PlusJakartaSans_400Regular'],
        medium: ['PlusJakartaSans_500Medium'],
        semibold: ['PlusJakartaSans_600SemiBold'],
        bold: ['PlusJakartaSans_700Bold'],
        extrabold: ['PlusJakartaSans_800ExtraBold'],
      },
      colors: {
        // ── shadcn / React Native Reusables token set (canonical) ──────────
        // These names are what RNR components reference.
        background: withVar('background'),
        foreground: withVar('foreground'),
        card: { DEFAULT: withVar('card'), foreground: withVar('card-foreground') },
        popover: { DEFAULT: withVar('popover'), foreground: withVar('popover-foreground') },
        primary: { DEFAULT: withVar('primary'), foreground: withVar('primary-foreground') },
        secondary: { DEFAULT: withVar('secondary'), foreground: withVar('secondary-foreground') },
        muted: { DEFAULT: withVar('muted'), foreground: withVar('muted-foreground') },
        accent: { DEFAULT: withVar('accent'), foreground: withVar('accent-foreground') },
        destructive: { DEFAULT: withVar('destructive'), foreground: withVar('destructive-foreground') },
        border: withVar('border'),
        input: withVar('input'),
        ring: withVar('ring'),

        // ── WhiteFleet semantic extras (used by our owned components) ──────
        surface: {
          DEFAULT: withVar('surface'),
          elevated: withVar('surface-elevated'),
        },
        brand: {
          DEFAULT: withVar('brand'),
          foreground: withVar('brand-foreground'),
        },
        success: {
          DEFAULT: withVar('success'),
          foreground: withVar('success-foreground'),
        },
        warning: {
          DEFAULT: withVar('warning'),
          foreground: withVar('warning-foreground'),
        },
        danger: {
          DEFAULT: withVar('danger'),
          foreground: withVar('danger-foreground'),
        },
      },
      borderRadius: {
        // shadcn radii (RNR components use rounded-lg/md/sm)
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
        // WhiteFleet semantic radii
        button: '12px',
        card: 'var(--radius)',
        sheet: '20px',
      },
      fontSize: {
        // glanceable type scale — large by default for on-site reading
        caption: ['12px', { lineHeight: '16px' }],
        body: ['16px', { lineHeight: '24px' }],
        'body-lg': ['18px', { lineHeight: '26px' }],
        title: ['22px', { lineHeight: '28px', fontWeight: '600' }],
        'title-lg': ['28px', { lineHeight: '34px', fontWeight: '700' }],
        display: ['36px', { lineHeight: '42px', fontWeight: '700' }],
      },
      spacing: {
        // semantic touch sizing — primary actions must clear 44pt
        touch: '44px',
        'touch-lg': '56px',
      },
      boxShadow: {
        // Soft, iOS-clean depth — light, high-blur, low-opacity (never harsh).
        // Use shadow-card for grouped surfaces, shadow-floating for the nav/FAB.
        card: '0px 1px 2px rgba(16, 24, 40, 0.06)',
        floating: '0px 8px 24px rgba(16, 24, 40, 0.12)',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
};
