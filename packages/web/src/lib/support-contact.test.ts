import { describe, expect, it } from 'vitest'
import { resolveSupportEmail } from './support-contact'

describe('resolveSupportEmail', () => {
  it('returns null when unset or blank', () => {
    expect(resolveSupportEmail(undefined)).toBeNull()
    expect(resolveSupportEmail('')).toBeNull()
    expect(resolveSupportEmail('   ')).toBeNull()
  })

  it('rejects values that are not plausible addresses (e.g. a leftover placeholder)', () => {
    expect(resolveSupportEmail('<SUPPORT_EMAIL>')).toBeNull()
    expect(resolveSupportEmail('support')).toBeNull()
    expect(resolveSupportEmail('a b@example.com')).toBeNull()
  })

  it('returns the trimmed address when valid', () => {
    expect(resolveSupportEmail('  help@example.org ')).toBe('help@example.org')
  })
})
