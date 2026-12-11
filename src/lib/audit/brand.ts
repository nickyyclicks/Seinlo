// The agency's own colour on its website checks, made safe to use.
// Pure code, so it can be tested on its own.

export const DEFAULT_BRAND = "#2449D8";
const HEX = /^#[0-9a-f]{6}$/i;
export const LOGO = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
export const MAX_LOGO_BYTES = 300_000;

export function brandColor(input: string | null | undefined) {
  return input && HEX.test(input) ? input.toUpperCase() : DEFAULT_BRAND;
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

// Text on the brand colour: dark ink or white, whichever reads better.
export function textOn(hex: string) {
  return contrast(hex, "#12151C") >= contrast(hex, "#FFFFFF") ? "#12151C" : "#FFFFFF";
}

// The brand colour as text or a thin line on white. Very light colours (yellow, pastel) would be
// unreadable, so then the page uses dark ink for text and keeps the colour for areas only.
export function brandTextColor(hex: string) {
  return contrast(hex, "#FFFFFF") >= 3 ? hex : "#12151C";
}

export function validLogo(data: string) {
  return LOGO.test(data) && Math.floor((data.length - data.indexOf(",") - 1) * 0.75) <= MAX_LOGO_BYTES;
}
