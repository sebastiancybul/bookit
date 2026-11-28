import { afterEach, describe, expect, it, vi } from 'vitest'
import { newIdempotencyKey } from '@/lib/idempotency'

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

function withoutRandomUuid(fill?: number) {
  const realCrypto = crypto
  vi.stubGlobal('crypto', {
    getRandomValues: (array: Uint8Array<ArrayBuffer>) =>
      fill === undefined ? realCrypto.getRandomValues(array) : array.fill(fill),
  })
}

describe('newIdempotencyKey', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns a different UUID v4 on every call', () => {
    const first = newIdempotencyKey()

    expect(first).toMatch(UUID_V4)
    expect(newIdempotencyKey()).not.toBe(first)
  })

  it('builds a UUID v4 from random bytes when randomUUID is missing', () => {
    withoutRandomUuid()

    const first = newIdempotencyKey()

    expect(first).toMatch(UUID_V4)
    expect(newIdempotencyKey()).not.toBe(first)
  })

  it('sets the version and variant bits', () => {
    withoutRandomUuid(0xff)

    expect(newIdempotencyKey()).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff')
  })
})
