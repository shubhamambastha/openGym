import { describe, it, expect } from 'vitest'
import { generatePlan, BMI_SUBSTITUTIONS, DAYS_PER_WEEK, EXPERIENCE_LEVELS, TRAINING_GOALS } from './generate-plan.js'
import { EXIDX } from './exercises.js'

const BASE = { trainingGoal: 'general', experience: 'beginner', daysPerWeek: 3, weight: 75, unit: 'kg', height: 175 }

describe('generatePlan', () => {
  it('produces one routine per weekday slot, matching daysPerWeek', () => {
    const p3 = generatePlan(BASE)
    expect(p3.routines).toHaveLength(3)
    expect(Object.keys(p3.week)).toHaveLength(3)

    const p5 = generatePlan({ ...BASE, daysPerWeek: 5 })
    expect(p5.routines).toHaveLength(5)
    expect(Object.keys(p5.week)).toHaveLength(5)
  })

  it('gives different daysPerWeek answers structurally different splits', () => {
    const p3 = generatePlan(BASE)
    const p4 = generatePlan({ ...BASE, daysPerWeek: 4 })
    expect(p3.routines.map(r => r.name)).not.toEqual(p4.routines.map(r => r.name))
  })

  it('gives different experience answers different progression policies', () => {
    expect(generatePlan({ ...BASE, experience: 'beginner' }).policy).toBe('linear')
    expect(generatePlan({ ...BASE, experience: 'intermediate' }).policy).toBe('double')
    expect(generatePlan({ ...BASE, experience: 'advanced' }).policy).toBe('greyskull')
    generatePlan({ ...BASE, experience: 'advanced' }).routines.forEach(r => expect(r.prog).toBe('greyskull'))
  })

  it('seeds a conservative bodyweight-relative starting weight for main lifts', () => {
    const p = generatePlan({ ...BASE, weight: 80, unit: 'kg' })
    expect(p.exWeights['0043'].w).toBeCloseTo(80 * 0.5, 1) // barbell full squat
    expect(p.exWeights['0025'].w).toBeCloseTo(80 * 0.35, 1) // barbell bench press
    expect(p.exWeights['0032'].w).toBeCloseTo(80 * 0.6, 1) // barbell deadlift
  })

  it('converts lb to kg before computing starting weights', () => {
    const kg = generatePlan({ ...BASE, weight: 80, unit: 'kg' })
    const lb = generatePlan({ ...BASE, weight: 80 / 0.453592, unit: 'lb' })
    const id = Object.keys(kg.exWeights)[0]
    expect(lb.exWeights[id].w).toBeCloseTo(kg.exWeights[id].w, 0)
  })

  it('substitutes exercises above the BMI threshold and reports the substitution', () => {
    // tall + heavy -> high BMI
    const high = generatePlan({ ...BASE, weight: 130, unit: 'kg', height: 170 })
    const subIds = BMI_SUBSTITUTIONS.map(s => s.to)
    const usedIds = high.routines.flatMap(r => r.ex.map(e => e.id))
    expect(subIds.some(id => usedIds.includes(id))).toBe(true)
    expect(high.substitutions.length).toBeGreaterThan(0)
    // low BMI: no substitutions
    const low = generatePlan({ ...BASE, weight: 60, unit: 'kg', height: 180 })
    expect(low.substitutions).toHaveLength(0)
  })

  it('gives cardio slots a gentler pace at a high BMI', () => {
    const high = generatePlan({ ...BASE, daysPerWeek: 5, weight: 130, unit: 'kg', height: 170 })
    const cardio = high.routines.find(r => r.name === 'Cardio & Core').ex.find(e => e.mode === 'cardio')
    expect(cardio.speed).toBe(6)
  })

  it('falls back to a default split for an out-of-table daysPerWeek instead of crashing', () => {
    expect(() => generatePlan({ ...BASE, daysPerWeek: 7 })).not.toThrow()
    expect(generatePlan({ ...BASE, daysPerWeek: 7 }).routines).toHaveLength(3)
  })

  it('falls back to a default policy/reps for an out-of-table experience/goal instead of crashing', () => {
    expect(() => generatePlan({ ...BASE, experience: 'nonsense', trainingGoal: 'nonsense' })).not.toThrow()
    expect(generatePlan({ ...BASE, experience: 'nonsense' }).policy).toBe('linear')
  })

  it('every BMI-substitution-table id resolves to a real exercise', () => {
    BMI_SUBSTITUTIONS.forEach(s => {
      expect(EXIDX[s.from], `from id ${s.from} missing from EXIDX`).toBeTruthy()
      expect(EXIDX[s.to], `to id ${s.to} missing from EXIDX`).toBeTruthy()
    })
  })

  it('every exercise id referenced by every split resolves to a real exercise', () => {
    DAYS_PER_WEEK.forEach(n => {
      generatePlan({ ...BASE, daysPerWeek: n }).routines.forEach(r => {
        r.ex.forEach(e => expect(EXIDX[e.id], `id ${e.id} in "${r.name}" missing from EXIDX`).toBeTruthy())
      })
    })
  })

  it('covers every documented trainingGoal x experience x daysPerWeek combination without throwing', () => {
    TRAINING_GOALS.forEach(trainingGoal => {
      EXPERIENCE_LEVELS.forEach(experience => {
        DAYS_PER_WEEK.forEach(daysPerWeek => {
          expect(() => generatePlan({ ...BASE, trainingGoal, experience, daysPerWeek })).not.toThrow()
        })
      })
    })
  })
})
