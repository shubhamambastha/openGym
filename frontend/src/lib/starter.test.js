import { describe, it, expect } from 'vitest'
import { starterRoutines, STARTER_PLANS } from './starter.js'
import { EXIDX } from './exercises.js'

describe('starterRoutines', () => {
  it('defaults to Push/Pull/Legs', () => {
    const r = starterRoutines()
    expect(r.map(x => x.name)).toEqual(['Push Day', 'Pull Day', 'Leg Day'])
  })

  it('builds fresh routine objects (new ids) per call', () => {
    const [a] = starterRoutines('ppl')
    const [b] = starterRoutines('ppl')
    expect(a.id).not.toBe(b.id)
  })

  it('every exercise id in every plan exists in the dataset', () => {
    Object.values(STARTER_PLANS).forEach(plan => {
      plan.routines.forEach(([, , list]) => list.forEach(([id]) => expect(EXIDX[id], id).toBeTruthy()))
    })
  })

  it('dayRoutine indexes stay in range for every plan (weekday can repeat a routine)', () => {
    Object.values(STARTER_PLANS).forEach(plan => {
      expect(plan.dayRoutine).toHaveLength(plan.weekdays.length)
      plan.dayRoutine.forEach(i => expect(i).toBeLessThan(plan.routines.length))
    })
  })
})
