import { describe, expect, it } from 'vitest'
import { bearerToken, parseScaleEvent } from '@/lib/scale'

describe('parseScaleEvent', () => {
  it('accepts a use and rounds the grams', () => {
    expect(parseScaleEvent({ action: 'use', barcode: '5000159407236', grams: 45.6 })).toEqual({
      action: 'use',
      barcode: '5000159407236',
      grams: 46,
    })
  })

  it('strips stray characters the scanner adds', () => {
    expect(parseScaleEvent({ action: 'refill', barcode: ' 5000159407236\r', grams: '500' })).toEqual({
      action: 'refill',
      barcode: '5000159407236',
      grams: 500,
    })
  })

  it('says what is wrong', () => {
    expect(parseScaleEvent(null)).toEqual({ error: 'Send JSON' })
    expect(parseScaleEvent({ action: 'eat', barcode: '5000159407236', grams: 1 })).toEqual({ error: 'Unknown action' })
    expect(parseScaleEvent({ action: 'use', barcode: '123', grams: 1 })).toEqual({ error: 'Bad barcode' })
    expect(parseScaleEvent({ action: 'use', barcode: '5000159407236', grams: -3 })).toEqual({ error: 'Weight looks wrong' })
    expect(parseScaleEvent({ action: 'use', barcode: '5000159407236', grams: 'lots' })).toEqual({
      error: 'Weight looks wrong',
    })
  })
})

describe('bearerToken', () => {
  it('reads the token', () => {
    expect(bearerToken('Bearer abcdef0123456789abcdef')).toBe('abcdef0123456789abcdef')
  })

  it('ignores anything else', () => {
    expect(bearerToken(null)).toBeNull()
    expect(bearerToken('abcdef0123456789abcdef')).toBeNull()
    expect(bearerToken('Bearer short')).toBeNull()
  })
})
