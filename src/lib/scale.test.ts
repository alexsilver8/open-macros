import { describe, expect, it } from 'vitest'
import { bearerToken, parseScaleChange, parseScaleEvent } from '@/lib/scale'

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

describe('parseScaleEvent with a picked item', () => {
  it('accepts a food id instead of a barcode', () => {
    expect(parseScaleEvent({ action: 'refill', foodId: 'e1cf7e48-bb35-4cd4-8e11-cb0587277ab8', grams: 380 })).toEqual({
      action: 'refill',
      foodId: 'e1cf7e48-bb35-4cd4-8e11-cb0587277ab8',
      grams: 380,
    })
  })

  it('turns away an id that is not one', () => {
    expect(parseScaleEvent({ action: 'use', foodId: 'rice', grams: 10 })).toEqual({ error: 'Bad item' })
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

describe('parseScaleChange', () => {
  const id = 'e1cf7e48-bb35-4cd4-8e11-cb0587277ab8'

  it('adds a named item, with or without a barcode', () => {
    expect(parseScaleChange({ action: 'add', name: '  Apple ' })).toEqual({ action: 'add', name: 'Apple' })
    expect(parseScaleChange({ action: 'add', name: 'Oat milk', barcode: '5099999999990\r' })).toEqual({
      action: 'add',
      name: 'Oat milk',
      barcode: '5099999999990',
    })
  })

  it('links a barcode to an item', () => {
    expect(parseScaleChange({ action: 'link', barcode: '4000000000017', foodId: id })).toEqual({
      action: 'link',
      barcode: '4000000000017',
      foodId: id,
    })
  })

  it('adds an item counted in pieces', () => {
    expect(parseScaleChange({ action: 'add', name: 'Kiwi', unit: 'piece', pieceGrams: 75 })).toEqual({
      action: 'add',
      name: 'Kiwi',
      unit: 'piece',
      pieceGrams: 75,
    })
  })

  it('undoes an entry', () => {
    expect(parseScaleChange({ action: 'undo', entryId: id })).toEqual({ action: 'undo', entryId: id })
    expect(parseScaleChange({ action: 'undo', entryId: 'x' })).toEqual({ error: 'Bad entry' })
  })

  it('says what is wrong', () => {
    expect(parseScaleChange({ action: 'add', name: ' ' })).toEqual({ error: 'Type a name' })
    expect(parseScaleChange({ action: 'link', barcode: '1', foodId: id })).toEqual({ error: 'Bad barcode' })
    expect(parseScaleChange({ action: 'link', barcode: '4000000000017', foodId: 'x' })).toEqual({ error: 'Bad item' })
  })
})
