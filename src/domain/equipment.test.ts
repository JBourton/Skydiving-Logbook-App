import { describe, expect, it } from 'vitest'
import { compareEquipment, equipmentDetailFields, equipmentDetailFieldsToShow, equipmentKinds, equipmentName, equipmentToCarryOver } from './equipment'

describe('gear', () => {
  it('names an item by make & model, & leaves the name empty when neither was recorded', () => {
    expect(equipmentName({ make: 'Cookie', model: 'G4' })).toBe('Cookie G4')
    expect(equipmentName({ make: null, model: 'Viso II+' })).toBe('Viso II+')
    expect(equipmentName({ make: null, model: null })).toBe('')
  })

  it('sorts by kind 1st, then by name', () => {
    const gear = [
      { kind: 'helmet' as const, make: 'Cookie', model: 'G4' },
      { kind: 'altimeter' as const, make: 'L&B', model: 'Viso II+' },
      { kind: 'container' as const, make: 'Mirage', model: 'G4' },
      { kind: 'altimeter' as const, make: 'Alti-2', model: 'Atlas' },
    ]
    expect([...gear].sort(compareEquipment).map(equipmentName)).toEqual(['Mirage G4', 'Alti-2 Atlas', 'L&B Viso II+', 'Cookie G4'])
  })

  it('carries all of the last jump’s gear over to the next, except anything retired', () => {
    const lastJumpsGear = [{ name: 'helmet', retiredAt: null }, { name: 'old goggles', retiredAt: new Date('2026-01-01') }, { name: 'altimeter', retiredAt: null }]
    expect(equipmentToCarryOver(lastJumpsGear).map((item) => item.name)).toEqual(['helmet', 'altimeter'])
  })

  it('offers a size only on canopies & a serial number only where it matters', () => {
    expect(equipmentKinds.filter((kind) => equipmentDetailFields(kind).size)).toEqual(['main_canopy', 'reserve_canopy'])
    expect(equipmentKinds.filter((kind) => equipmentDetailFields(kind).serial)).toEqual(['container', 'reserve_canopy', 'aad'])
    expect(equipmentDetailFields('helmet')).toEqual({ size: false, serial: false })
  })

  it('keeps a detail on show when it already has a value, so editing never hides it', () => {
    expect(equipmentDetailFieldsToShow('helmet', { sizeFt2: null, serialNumber: null })).toEqual({ size: false, serial: false })
    expect(equipmentDetailFieldsToShow('helmet', { sizeFt2: null, serialNumber: 'H123' })).toEqual({ size: false, serial: true })
    expect(equipmentDetailFieldsToShow('main_canopy', { sizeFt2: 170, serialNumber: null })).toEqual({ size: true, serial: false })
  })
})
