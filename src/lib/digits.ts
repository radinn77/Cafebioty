const PERSIAN_ZERO = 0x06f0; // ۰
const ARABIC_ZERO = 0x0660;  // ٠

/**
 * Converts all Persian (۰-۹) and Arabic-Indic (٠-٩) digits to ASCII English digits (0-9).
 * Leaves other characters untouched unless stripped by specialized helpers.
 */
export function toEnglishDigits(input: string): string {
  if (!input) return '';
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code >= PERSIAN_ZERO && code <= PERSIAN_ZERO + 9) {
      out += String(code - PERSIAN_ZERO);
    } else if (code >= ARABIC_ZERO && code <= ARABIC_ZERO + 9) {
      out += String(code - ARABIC_ZERO);
    } else {
      out += input[i];
    }
  }
  return out;
}

/**
 * Normalizes Persian/Arabic numerals to ASCII digits and strips all non-digit characters.
 */
export function toDigitsOnly(input: string, maxLength?: number): string {
  const cleaned = toEnglishDigits(input).replace(/\D/g, '');
  return typeof maxLength === 'number' ? cleaned.slice(0, maxLength) : cleaned;
}

/**
 * Normalizes Persian/Arabic numerals in phone inputs while preserving '+' prefix if typed.
 */
export function toTelValue(input: string): string {
  const normalized = toEnglishDigits(input).replace(/[^\d+\s-]/g, '');
  return normalized;
}

/**
 * Parses an integer from an input string supporting Persian/Arabic numerals cleanly.
 */
export function parseEnglishInt(input: string, fallback = 0): number {
  const digits = toDigitsOnly(input);
  if (!digits) return fallback;
  const num = Number.parseInt(digits, 10);
  return Number.isFinite(num) ? num : fallback;
}
