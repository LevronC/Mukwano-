/**
 * The one place the support email address is defined.
 *
 * Set VITE_SUPPORT_EMAIL at build time. When it is unset or not a plausible
 * address, SUPPORT_EMAIL is null and the UI shows no email or mailto link.
 */
export function resolveSupportEmail(raw: string | undefined): string | null {
  const value = raw?.trim()
  if (!value) return null
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value) ? value : null
}

export const SUPPORT_EMAIL: string | null = resolveSupportEmail(import.meta.env.VITE_SUPPORT_EMAIL)
