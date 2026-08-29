// Deterministic, local plan generator (onboarding). Turns the signup questionnaire answers
// into a full weekly plan — split, exercises, starting weights, and a progression policy —
// with no network call and no AI, matching openGym's self-hosted/no-cloud-dependency stance.
// See docs/designs/onboarding-plan-generator.md for the full design and its review history.
import { uid, todayISO } from './format.js'
import { EXIDX } from './exercises.js'

export const TRAINING_GOALS = ['strength', 'hypertrophy', 'fat_loss', 'general']
export const EXPERIENCE_LEVELS = ['beginner', 'intermediate', 'advanced']
export const DAYS_PER_WEEK = [3, 4, 5]

export const EXPERIENCE_TO_POLICY = { beginner: 'linear', intermediate: 'double', advanced: 'greyskull' }

// Rep target per set, by training goal — sets stay fixed per slot, only the rep target moves.
const REPS_BY_GOAL = { strength: 5, hypertrophy: 10, fat_loss: 15, general: 8 }

// Weekday slots per split size (1 = Monday … 7 = Sunday, matching S.week's existing keys).
const WEEKDAYS_BY_SIZE = { 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5] }

// Bodyweight × conservative multiplier → suggested starting load for a novice, per main lift.
// Deliberately conservative (Recommended Approach, design doc): an undershoot self-corrects
// within one session via the progression engine; an overshoot has no such correction.
export const BW_MULTIPLIER = { squat: 0.5, bench: 0.35, deadlift: 0.6, ohp: 0.2 }

// [exerciseId, sets, mainLift?] — mainLift keys into BW_MULTIPLIER for a seeded starting weight.
const SPLITS = {
  3: [
    ['Push Day', 'barbell', [['0025', 4, 'bench'], ['0426', 3], ['0334', 3], ['0241', 3], ['0251', 3]]],
    ['Pull Day', 'pullup', [['2330', 4], ['0027', 4], ['1323', 3], ['0031', 3], ['0313', 3]]],
    ['Leg Day', 'legs', [['0043', 4, 'squat'], ['0032', 3, 'deadlift'], ['0739', 3], ['0585', 3], ['1372', 4], ['0514', 2]]]
  ],
  4: [
    ['Upper A', 'barbell', [['0025', 4, 'bench'], ['0027', 4], ['0426', 3], ['2330', 3], ['0334', 3]]],
    ['Lower A', 'legs', [['0043', 4, 'squat'], ['0085', 3], ['0739', 3], ['1372', 4], ['0514', 2]]],
    ['Upper B', 'barbell', [['0047', 4], ['1456', 3, 'ohp'], ['1323', 4], ['0241', 3], ['0313', 3]]],
    ['Lower B', 'legs', [['0032', 4, 'deadlift'], ['0585', 3], ['0586', 3], ['0114', 3]]]
  ],
  5: [
    ['Push Day', 'barbell', [['0025', 4, 'bench'], ['0426', 3], ['0334', 3], ['0241', 3], ['0251', 3]]],
    ['Pull Day', 'pullup', [['2330', 4], ['0027', 4], ['1323', 3], ['0031', 3], ['0313', 3]]],
    ['Leg Day', 'legs', [['0043', 4, 'squat'], ['0032', 3, 'deadlift'], ['0739', 3], ['0585', 3], ['1372', 4], ['0514', 2]]],
    ['Arms & Shoulders', 'barbell', [['1456', 3, 'ohp'], ['0031', 3], ['0313', 3], ['0241', 3], ['0334', 3]]],
    ['Cardio & Core', 'legs', [['2612', 1], ['0001', 3]]]
  ]
}

// BMI (kg/m²) bucket → a small, curated substitution: a higher-impact exercise swapped for a
// lower-impact one already in the library. Known limitation, not fixed here: BMI does not
// distinguish muscle from fat mass, so this is a heuristic, not a fitness assessment.
export const BMI_SUBSTITUTIONS = [
  { from: '0514', to: '0431', reason: 'Swapped in for your split' }, // jump squat -> dumbbell step-up
  { from: '1372', to: '0088', reason: 'Swapped in for your split' }  // standing calf raise -> seated
]
const BMI_HIGH_THRESHOLD = 30 // kg/m² — substitute + gentler cardio pace above this
const CARDIO_SPEED_KMH = { normal: 8, high: 6 }

function bmiOf(weightKg, heightCm) {
  if (!(weightKg > 0) || !(heightCm > 0)) return null
  const m = heightCm / 100
  return weightKg / (m * m)
}
const unitToKg = (w, unit) => (unit === 'lb' ? w * 0.453592 : w)

/**
 * Pure function: onboarding answers -> a full weekly plan. `weight` is in `unit` (kg/lb,
 * the profile's own unit); `height` is always cm. Returns
 * `{ routines, week, exWeights, substitutions, policy }` for the caller to write into S in
 * one atomic update() — this function never touches the store.
 *
 * Falls back to the 3-day split / linear policy / general rep range for any input outside
 * the tables below, so an unmapped combination can never crash — it degrades to a
 * reasonable default instead.
 */
export function generatePlan({ trainingGoal, experience, daysPerWeek, weight, unit, height }) {
  const policy = EXPERIENCE_TO_POLICY[experience] || 'linear'
  const reps = REPS_BY_GOAL[trainingGoal] || REPS_BY_GOAL.general
  const spec = SPLITS[daysPerWeek] || SPLITS[3]
  const weekdays = WEEKDAYS_BY_SIZE[daysPerWeek] || WEEKDAYS_BY_SIZE[3]
  const weightKg = unitToKg(weight, unit)
  const bmi = bmiOf(weightKg, height)
  const highBmi = bmi != null && bmi >= BMI_HIGH_THRESHOLD
  const subMap = highBmi ? new Map(BMI_SUBSTITUTIONS.map(s => [s.from, s])) : new Map()

  const exWeights = {}
  const substitutions = []
  const routines = spec.map(([name, emoji, list]) => {
    const ex = list.map(([rawId, sets, mainLift]) => {
      const sub = subMap.get(rawId)
      const id = sub ? sub.to : rawId
      // `sub` rides on the exercise config itself (not just the returned `substitutions`
      // list) so the workout screen can read it straight off entry.target — no separate
      // lookup table to keep in sync with the plan later. Never names BMI/weight/height,
      // only that a swap happened — see the design review's trust/disclosure decision.
      if (sub) substitutions.push({ id, reason: sub.reason })
      if (EXIDX[id] && EXIDX[id].bp === 'cardio') {
        return { id, sets, min: 20, speed: highBmi ? CARDIO_SPEED_KMH.high : CARDIO_SPEED_KMH.normal, mode: 'cardio', ...(sub ? { sub: sub.reason } : {}) }
      }
      if (mainLift && weightKg > 0) {
        exWeights[id] = { w: Math.round(weightKg * (BW_MULTIPLIER[mainLift] || 0) * 2) / 2, d: todayISO() }
      }
      return { id, sets, reps, weight: 0, mode: 'reps', ...(sub ? { sub: sub.reason } : {}) }
    })
    return { id: uid(), name, emoji, prog: policy, ex }
  })

  const week = {}
  routines.forEach((r, i) => { week[weekdays[i]] = r.id })

  return { routines, week, exWeights, substitutions, policy }
}
