export interface ParsedBirthdayResult {
  valid: boolean;
  isoDate?: string;
  displayDate?: string;
  age?: number;
  error?: string;
}

/**
 * Formats raw typed birthday characters into MM/DD/YYYY progressively while
 * keeping ISO YYYY-MM-DD intact if pasted or selected from a date picker.
 */
export function formatBirthdayAutoSlash(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split("-");
    return `${m.padStart(2, "0")}/${d.padStart(2, "0")}/${y}`;
  }
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/**
 * Parses either YYYY-MM-DD or MM/DD/YYYY (or M/D/YYYY) into a validated calendar
 * date and computes exact chronological age as of today.
 */
export function parseBirthdayInput(raw?: string | null): ParsedBirthdayResult {
  const clean = (raw || "").trim();
  if (!clean) {
    return { valid: false, error: "Please enter or select your birthday." };
  }

  let year = 0;
  let month = 0;
  let day = 0;

  const isoMatch = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const usMatch = clean.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);

  if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else if (usMatch) {
    month = Number(usMatch[1]);
    day = Number(usMatch[2]);
    year = Number(usMatch[3]);
  } else {
    return {
      valid: false,
      error: "Enter your birthday as MM/DD/YYYY or pick it from the calendar.",
    };
  }

  const now = new Date();
  const currentYear = now.getFullYear();

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 1900 ||
    year > currentYear ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return {
      valid: false,
      error: "Please enter a valid birthday (MM/DD/YYYY).",
    };
  }

  const candidate = new Date(year, month - 1, day);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    return {
      valid: false,
      error: "That calendar date does not exist. Please check the month and day.",
    };
  }

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (candidate.getTime() > today.getTime()) {
    return {
      valid: false,
      error: "Birthday cannot be in the future.",
    };
  }

  let age = today.getFullYear() - year;
  const monthDiff = today.getMonth() - (month - 1);
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < day)) {
    age -= 1;
  }

  const pad2 = (n: number) => String(n).padStart(2, "0");
  const isoDate = `${year}-${pad2(month)}-${pad2(day)}`;
  const displayDate = `${pad2(month)}/${pad2(day)}/${year}`;

  return {
    valid: true,
    isoDate,
    displayDate,
    age,
  };
}

export function calculateAgeFromBirthday(raw?: string | null): number | null {
  if (!raw) return null;
  const parsed = parseBirthdayInput(raw);
  return parsed.valid && typeof parsed.age === "number" ? parsed.age : null;
}
