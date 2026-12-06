import { describe, it, expect } from 'vitest'
import { shouldDisableLedgerImmutability } from '../../src/db/prisma.plugin.js'

describe('shouldDisableLedgerImmutability', () => {
  const testDb = 'postgresql://mukwano:mukwano@localhost:5432/mukwano_test'
  const devDb = 'postgresql://mukwano:mukwano@localhost:5432/mukwano'

  it('allows dropping triggers only for NODE_ENV=test on a *_test database', () => {
    expect(shouldDisableLedgerImmutability('test', testDb)).toBe(true)
    expect(shouldDisableLedgerImmutability('test', `${testDb}?sslmode=disable`)).toBe(true)
  })

  it('refuses in test mode when the database is not a *_test database', () => {
    expect(shouldDisableLedgerImmutability('test', devDb)).toBe(false)
    expect(shouldDisableLedgerImmutability('test', 'postgresql://u:p@host/mukwano_testing')).toBe(false)
    expect(shouldDisableLedgerImmutability('test', 'postgresql://u:p@host/')).toBe(false)
  })

  it('refuses outside test mode, even on a *_test database', () => {
    expect(shouldDisableLedgerImmutability('production', testDb)).toBe(false)
    expect(shouldDisableLedgerImmutability('development', testDb)).toBe(false)
    expect(shouldDisableLedgerImmutability(undefined, testDb)).toBe(false)
  })

  it('refuses for empty or unparseable connection strings', () => {
    expect(shouldDisableLedgerImmutability('test', '')).toBe(false)
    expect(shouldDisableLedgerImmutability('test', 'not a url')).toBe(false)
  })
})
