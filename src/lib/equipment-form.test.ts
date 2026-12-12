import { describe, expect, it } from 'vitest'
import { parseEquipmentForm } from './equipment-form'

describe('gear form', () => {
  it('accepts a helmet with no size or serial number, since the form only sends the fields it shows', () => {
    expect(parseEquipmentForm({ kind: 'helmet', make: 'Cookie', model: 'G4', purchasedOn: '', notes: '' })).toEqual({
      kind: 'helmet',
      make: 'Cookie',
      model: 'G4',
      serialNumber: null,
      sizeFt2: null,
      purchasedOn: null,
      notes: null,
    })
  })

  it('treats the serial number as optional on a reserve, & still checks the size', () => {
    expect(parseEquipmentForm({ kind: 'reserve_canopy', sizeFt2: '143', serialNumber: '  ' })?.serialNumber).toBeNull()
    expect(parseEquipmentForm({ kind: 'reserve_canopy', sizeFt2: '143', serialNumber: 'R-1042' })?.serialNumber).toBe('R-1042')
    expect(parseEquipmentForm({ kind: 'reserve_canopy', sizeFt2: '3' })).toBeNull()
  })
})
