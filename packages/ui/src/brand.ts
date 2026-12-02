/**
 * PsychCoach brand mark: two people whose bodies form one continuous infinity loop, with a
 * speech bubble — conversation and an ongoing practice relationship. Single source of truth for
 * the web logo and all generated icons (see scripts/generate-brand-assets.ts).
 */
import { colors } from "./tokens";

export interface MarkPalette {
  left: string;
  right: string;
  bubbleFill: string;
  bubbleDots: string;
  /** Background colour, used for the separating ring around the bubble. */
  background: string;
}

export const markPalettes = {
  /** On light/sand backgrounds. */
  light: {
    left: colors.teal600,
    right: colors.blue500,
    bubbleFill: "#6f62bd",
    bubbleDots: colors.white,
    background: colors.sand50,
  },
  /** On navy backgrounds (app icon, sidebar, splash). */
  dark: {
    left: colors.teal500,
    right: colors.lavender400,
    bubbleFill: colors.lavender100,
    bubbleDots: colors.navy900,
    background: colors.navy900,
  },
} satisfies Record<string, MarkPalette>;

/**
 * Returns the mark as an SVG string (viewBox 0 0 64 64).
 * Use `bubble: false` at 32px and below, where the bubble's dots can't be resolved.
 */
export function brandMarkSvg(
  palette: MarkPalette = markPalettes.light,
  opts: { bubble?: boolean; title?: string } = {},
): string {
  const { left, right, bubbleFill, bubbleDots, background } = palette;
  const bubble = opts.bubble ?? true;
  const title = opts.title ? `<title>${opts.title}</title>` : "";
  const role = opts.title ? ` role="img" aria-label="${opts.title}"` : ` aria-hidden="true"`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"${role}>${title}`,
    `<circle cx="17.5" cy="20" r="6.5" fill="${left}"/>`,
    `<circle cx="46.5" cy="20" r="6.5" fill="${right}"/>`,
    `<path d="M32 41C26.5 31.5 8.5 30.5 8.5 41S26.5 50.5 32 41" fill="none" stroke="${left}" stroke-width="6.5" stroke-linecap="round"/>`,
    `<path d="M32 41C37.5 31.5 55.5 30.5 55.5 41S37.5 50.5 32 41" fill="none" stroke="${right}" stroke-width="6.5" stroke-linecap="round"/>`,
    bubble
      ? `<path d="M45 46.5h11.5a5 5 0 0 1 5 5v3.5a5 5 0 0 1-5 5H48l-4.5 3.5v-3.9a5 5 0 0 1-3.5-4.6v-3.5a5 5 0 0 1 5-5z" fill="${bubbleFill}" stroke="${background}" stroke-width="2.5" stroke-linejoin="round"/>` +
        `<circle cx="47" cy="53.25" r="1.5" fill="${bubbleDots}"/><circle cx="51.25" cy="53.25" r="1.5" fill="${bubbleDots}"/><circle cx="55.5" cy="53.25" r="1.5" fill="${bubbleDots}"/>`
      : "",
    `</svg>`,
  ].join("");
}
