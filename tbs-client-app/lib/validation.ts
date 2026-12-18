const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^\+?[0-9]{7,15}$/;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function normalizePhone(value: string): string {
  return value.trim().replace(/[\s()-]/g, "");
}

export function isValidEmail(value: string): boolean {
  return EMAIL_REGEX.test(normalizeEmail(value));
}

export function isValidPhone(value: string): boolean {
  return PHONE_REGEX.test(normalizePhone(value));
}

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value.trim());
}

export function validateContactFields(input: {
  email: string;
  phone: string;
}): {
  contactEmail?: string;
  contactPhone?: string;
  error?: string;
} {
  const rawEmail = input.email.trim();
  const rawPhone = input.phone.trim();

  if (!rawEmail && !rawPhone) {
    return { error: "Provide at least an email address or phone number." };
  }

  const normalizedEmail = rawEmail ? normalizeEmail(rawEmail) : undefined;
  const normalizedPhone = rawPhone ? normalizePhone(rawPhone) : undefined;

  if (normalizedEmail && !EMAIL_REGEX.test(normalizedEmail)) {
    return { error: "Enter a valid email address." };
  }

  if (normalizedPhone && !PHONE_REGEX.test(normalizedPhone)) {
    return {
      error: "Enter a valid phone number (7–15 digits, optional leading +).",
    };
  }

  return {
    contactEmail: normalizedEmail,
    contactPhone: normalizedPhone,
  };
}
