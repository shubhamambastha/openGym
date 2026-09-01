// Starter plans users can load without going through onboarding — the "Load starter plan"
// action in Settings/Home/Plan, and the demo build, which seeds a history on top of the
// default one (Push/Pull/Legs).
import { uid } from './format.js'

// [routineName, emoji, [id, sets, reps][]] per routine. `weekdays` (1 = Monday … 7 = Sunday,
// matching S.week's keys) pairs with `dayRoutine`, an index into `routines` — same weekday
// >= routines relationship as WEEKDAYS_BY_SIZE in generate-plan.js, but explicit here so a
// plan can repeat a routine on more than one weekday (see fiveByFive).
export const STARTER_PLANS = {
  ppl: {
    label: 'Push / Pull / Legs',
    weekdays: [1, 3, 5],
    dayRoutine: [0, 1, 2],
    routines: [
      ['Push Day', 'barbell', [['0025', 4, 8], ['0047', 3, 10], ['0426', 3, 10], ['0334', 3, 12], ['0241', 3, 12], ['0251', 3, 10]]],
      ['Pull Day', 'pullup', [['2330', 4, 10], ['0027', 4, 8], ['1323', 3, 10], ['0031', 3, 10], ['0313', 3, 12]]],
      ['Leg Day', 'legs', [['0043', 4, 8], ['0085', 3, 10], ['0739', 3, 12], ['0585', 3, 12], ['0586', 3, 12], ['0605', 4, 15]]]
    ]
  },
  upperLower: {
    label: 'Upper / Lower',
    weekdays: [1, 2, 4, 5],
    dayRoutine: [0, 1, 2, 3],
    routines: [
      ['Upper A', 'barbell', [['0025', 4, 8], ['0027', 4, 8], ['0426', 3, 10], ['2330', 3, 10], ['0334', 3, 12]]],
      ['Lower A', 'legs', [['0043', 4, 8], ['0085', 3, 10], ['0739', 3, 12], ['1372', 4, 15], ['0514', 2, 15]]],
      ['Upper B', 'barbell', [['0047', 4, 8], ['1456', 3, 8], ['1323', 4, 10], ['0241', 3, 12], ['0313', 3, 12]]],
      ['Lower B', 'legs', [['0032', 4, 6], ['0585', 3, 12], ['0586', 3, 12], ['0114', 3, 12]]]
    ]
  },
  fullBody: {
    label: 'Full Body',
    weekdays: [1, 3, 5],
    dayRoutine: [0, 1, 2],
    routines: [
      ['Full Body A', 'dumbbell', [['0043', 4, 8], ['0025', 3, 10], ['2330', 3, 10], ['0334', 3, 12], ['0001', 3, 15]]],
      ['Full Body B', 'dumbbell', [['0032', 3, 6], ['0426', 3, 10], ['1323', 3, 10], ['0585', 3, 12], ['0313', 3, 12]]],
      ['Full Body C', 'dumbbell', [['0085', 4, 8], ['0047', 3, 10], ['0027', 3, 8], ['0586', 3, 12], ['0241', 3, 12]]]
    ]
  },
  fiveByFive: {
    label: '5×5',
    weekdays: [1, 3, 5],
    // Classic StrongLifts-style split: squat every session, bench/row and OHP/deadlift
    // alternate. Real 5x5 alternates A/B week over week; S.week has one routine per weekday
    // with no week-parity concept, so this pins Mon/Fri = A, Wed = B — squat frequency is
    // exact, bench/OHP frequency is an approximation.
    // ponytail: static A/B/A weekday pin instead of true weekly alternation — revisit if
    // S.week ever gains a week-parity/rotation concept.
    dayRoutine: [0, 1, 0],
    routines: [
      ['Workout A', 'barbell', [['0043', 5, 5], ['0025', 5, 5], ['0027', 5, 5]]],
      ['Workout B', 'barbell', [['0043', 5, 5], ['1456', 5, 5], ['0032', 1, 5]]]
    ]
  }
}

// Fresh routine objects (new ids) for one starter plan, defaulting to Push/Pull/Legs.
export const starterRoutines = (key = 'ppl') =>
  (STARTER_PLANS[key] || STARTER_PLANS.ppl).routines
    .map(([name, emoji, list]) => ({ id: uid(), name, emoji, ex: list.map(([id, sets, reps]) => ({ id, sets, reps, weight: 0 })) }))
