// Verhoeff's multiplication and position-dependent permutation tables.
const product = [
  "0123456789", "1234067895", "2340178956", "3401289567", "4012395678",
  "5987604321", "6598710432", "7659821043", "8765932104", "9876543210",
];
const permutation = [
  "0123456789", "1576283094", "5803796142", "8916043527",
  "9453126870", "4286573901", "2793806415", "7046913258",
];

function verhoeff(digits: string) {
  let check = 0;
  for (let i = 0; i < digits.length; i++) {
    const digit = Number(digits[digits.length - 1 - i]);
    check = Number(product[check][Number(permutation[i % 8][digit])]);
  }
  return check === 0;
}

function luhn(digits: string) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2) digit *= 2;
    sum += digit > 9 ? digit - 9 : digit;
  }
  return sum % 10 === 0;
}

function numberLabel(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.length < 9 || digits.length > 19 || /^(\d)\1+$/.test(digits)) return;
  if (/^[1-9][\d -]+$/.test(value)) {
    if (digits.length >= 13 && luhn(digits)) return "Card";
    if (digits.length === 12 && digits[0] !== "1" && verhoeff(digits)) return "Aadhaar";
  }

  // Don't reinterpret a failed checksum as a phone. Long international
  // numbers need an explicit country code; bare 12-digit IDs stay IDs.
  if (value.startsWith("+")) {
    const compact = value.replace(/[ .-]/g, "");
    if (digits[0] !== "0" && digits.length <= 15 && /^\+\d{1,3}(?:\(\d{1,5}\))?\d+$/.test(compact)) return "Phone";
  } else if (/^(?:[01][ .-]?)?(?:\(\d{3}\)|\d{3})[ .-]?\d{3}[ .-]?\d{4}$/.test(value) ||
    /^(?:0|91[ -])?\d{5}[ -]?\d{5}$/.test(value) ||
    /^0?(?:\(\d{2}\)|\d{2})[ -]\d{4}[ -]\d{4}$/.test(value)) return "Phone";
}

interface Match { start: number; end: number; label: string }

export function sensitiveSpans(text: string) {
  const matches: Match[] = [];
  const emails = /(?<![\w.%+'@-])[\w.%+'-]{1,64}@[a-z\d.-]{1,253}\.[a-z]{2,63}(?![\w@-]|\.\w)/gi;
  for (const { 0: email, index } of text.matchAll(emails)) {
    const [local, domain] = email.split("@");
    if (/^\.|\.$|\.\./.test(local) || domain.split(".").some((part) => !part || part.length > 63 || /^-|-$/.test(part))) continue;
    matches.push({ start: index, end: index + email.length, label: "Email" });
  }
  for (const { 0: pan, index } of text.matchAll(/\b[a-z]{5}\d{4}[a-z]\b/gi)) {
    matches.push({ start: index, end: index + pan.length, label: "PAN" });
  }

  // Consume a complete numeric field before checking its length or checksum.
  // A bounded digit regex could match a valid prefix/suffix of a longer ID.
  for (const { 0: raw, index } of text.matchAll(/(?:\+\s*)?\(?\d[\d\s().\u2010-\u2014-]*/g)) {
    let length = raw.length;
    while (!/\d/.test(raw[length - 1])) length--;
    const end = index + length;
    if (/\w/.test(text.charAt(index - 1)) || /\w/.test(text.charAt(end))) continue;
    const value = raw.slice(0, length).replace(/[\u2010-\u2014]/g, "-").replace(/\s+/g, " ");
    const label = numberLabel(value);
    if (label) matches.push({ start: index, end, label });
  }

  // An address can contain an entire PAN or phone-shaped local part.
  matches.sort((a, b) => a.start - b.start || b.end - a.end);
  return matches;
}
