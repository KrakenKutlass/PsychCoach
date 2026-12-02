/**
 * PsychCoach design tokens shared by web (mirrored as CSS variables in apps/web/src/app/globals.css)
 * and the Android app (consumed directly). Keep both in sync when changing values.
 */
export const colors = {
  navy950: "#0b1220",
  navy900: "#111a2e",
  navy800: "#1a2540",
  navy700: "#26324f",
  slate500: "#64708a",
  slate400: "#8b95ab",
  lavender500: "#8b7fd1",
  lavender400: "#a79de0",
  lavender100: "#ece9fb",
  blue500: "#5b7fc4",
  blue100: "#e4ebf8",
  teal600: "#2f8a83",
  teal500: "#3a9d95",
  teal100: "#dff1ee",
  sand50: "#fbf9f5",
  sand100: "#f5f1ea",
  sand200: "#ebe4d8",
  ink900: "#1c2333",
  ink700: "#3b4458",
  ink500: "#5d6678",
  amber600: "#a86a12",
  amber100: "#fbf0dc",
  rose600: "#b4475b",
  rose100: "#f9e3e7",
  white: "#ffffff",
} as const;

export const semantic = {
  background: colors.sand50,
  surface: colors.white,
  surfaceMuted: colors.sand100,
  border: colors.sand200,
  text: colors.ink900,
  textMuted: colors.ink500,
  primary: colors.navy900,
  primaryText: colors.white,
  accent: colors.lavender500,
  accentSoft: colors.lavender100,
  success: colors.teal600,
  successSoft: colors.teal100,
  warning: colors.amber600,
  warningSoft: colors.amber100,
  danger: colors.rose600,
  dangerSoft: colors.rose100,
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radii = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 } as const;
export const fontSizes = { xs: 12, sm: 14, md: 16, lg: 18, xl: 22, xxl: 28, display: 36 } as const;
/** Minimum touch target on Android (dp), per Material accessibility guidance. */
export const minTouchTarget = 48;

export const indicatorColors: Record<string, { fg: string; bg: string }> = {
  insufficient_evidence: { fg: colors.ink500, bg: colors.sand100 },
  emerging: { fg: colors.amber600, bg: colors.amber100 },
  developing: { fg: colors.blue500, bg: colors.blue100 },
  consistent: { fg: colors.teal600, bg: colors.teal100 },
};

/** Deterministic abstract avatar colour from a hue. Avatars are abstract initials, never photos. */
export function avatarColors(hue: number) {
  return { bg: `hsl(${hue} 45% 88%)`, fg: `hsl(${hue} 40% 28%)` };
}
