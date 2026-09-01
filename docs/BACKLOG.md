# Backlog

Concrete, actionable items — smaller-grained than [ROADMAP.md](ROADMAP.md), which tracks
direction. Pulled from `CONTRIBUTING.md`'s "good first issues," the onboarding design doc's open
questions and reviewer concerns, and in-code TODOs/notes. Not prioritized against each other; pick
whichever matches your time and interest, or open a Discussion first if you want feedback before
writing code (see [CONTRIBUTING.md § Where to ask what](../CONTRIBUTING.md#where-to-ask-what)).

## Good first issues

Small, self-contained, no design doc needed:

- ~~**More starter plans**~~ (upper/lower, full-body, 5×5) — done for the manual "Load starter
  plan" action: `starter.js` now has 4 named plans (`STARTER_PLANS`) behind a picker sheet
  (`starterPlanSheet` in `sheets.jsx`). The onboarding generator (`generate-plan.js`'s `SPLITS`,
  auto-picked by `daysPerWeek` with no style choice) is untouched — offering a split-style choice
  there is a bigger, separate onboarding-flow change, not this quick one.
- **More exercise-instruction languages** — the dataset already ships several the app doesn't
  wire up yet; see `frontend/src/instr/`.
- **Accessibility passes** on the workout and chart screens.
- **Import from another tracker** not yet supported — extend `frontend/src/lib/import-csv.js`'s
  matcher.

## Needs a design pass first

- **Percentage / training-max programming (5/3/1-style)** — `progression.js`'s `POLICIES` array
  and `policyFor()` resolution are already shaped to add a new policy; the design work is the
  training-max input/storage and the percentage table, not the plumbing.
- **Body measurements** (waist, arms, …) — needs a log shape decision (mirror `S.bodyweight`?) and
  a chart; no owner yet.
- **Per-exercise notes** — free-text field on `ExerciseConfig`; small, but touches the routine
  editor UI and the plan-share export format.
- **Plate calculator** — pure function, natural home next to `frontend/src/lib/onerm.js`; needs a
  decision on configurable plate sets (kg vs lb, what plates the gym actually has).

## Named follow-ups from the onboarding design (not yet scheduled)

From [docs/designs/onboarding-plan-generator.md](designs/onboarding-plan-generator.md) — real,
explicitly out of scope for that round rather than silently dropped:

1. ~~**Guest-mode onboarding**~~ — done: `Continue without account` (`Login.jsx`) now runs
   `startOnboarding()`.
2. ~~**`RegisterInline` parity**~~ (`Settings.jsx`) — done: registering from Settings with no
   existing data now runs the same onboarding chain as `RegisterSheet` in `Login.jsx`; registering
   with existing guest data still just pushes it (unchanged).
3. **Live equipment-filtered exercise selection** — replacing the generator's curated per-slot
   exercise ids with a real query over the library (equipment owned, muscle group, not-already-
   used-this-week). Needs upfront validation that the dataset's equipment/muscle-group tags are
   complete enough to filter reliably before it's worth building — flagged, not started.
4. **Bodyweight-multiplier table sourcing** — `BW_MULTIPLIER` in `generate-plan.js` is a
   placeholder pinned conservative by design; swapping in numbers from an actual strength-standards
   reference (still conservative, not "realistic average" — see the design doc's reasoning on
   asymmetric risk) is an open task.
5. **BMI-substitution table breadth** — only 2 entries today (`BMI_SUBSTITUTIONS`). Expanding this
   is intentionally incremental — each entry needs a real lower-impact equivalent already in the
   library, not just a plausible-sounding swap.
6. **`daysPerWeek → weekday slots` table validation** — the 3/4/5-day slot assignments in
   `generate-plan.js` were pinned during implementation without a separate review pass; worth a
   second look if user feedback suggests a different weekday spread is more realistic.

## Known rough edges (not bugs, but worth a look)

- **Sync conflict resolution is last-write-wins**, not a merge (see
  [ARCHITECTURE.md § Sync](ARCHITECTURE.md#sync-offline-first-last-write-wins)). Two devices
  editing the same field while both offline silently picks whichever synced last. Fine for the
  target use case (one person, a few devices); would need real design work to change.
- **Admin dashboard reads every user's state file on every request** (`GET /api/admin/users`) —
  documented in-code as "cheap enough for a personal instance." Would need caching or pagination
  before it's viable at real multi-tenant scale, which isn't this project's target anyway.
- **In-memory rest timers and live presence don't survive an `api` restart** — acceptable today
  (see [ARCHITECTURE.md § Push notifications](ARCHITECTURE.md#push-notifications)), but would need
  to move out of process memory if the backend ever needed to run as more than one process.
