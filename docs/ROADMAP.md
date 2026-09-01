# Roadmap

Rough and community-driven — this is a fuller version of the [README's roadmap
section](../README.md#roadmap), with the reasoning and current state behind each line. Ideas and
PRs welcome; see [CONTRIBUTING.md](../CONTRIBUTING.md). For granular, actionable items pulled from
this roadmap and from in-code notes, see [BACKLOG.md](BACKLOG.md).

## Shipped

- [x] **Standalone mobile app** — Android APK to sideload; iOS as a self-hosted PWA (no App Store
  listing planned — see [ARCHITECTURE.md § Mobile build](ARCHITECTURE.md#mobile-build-same-code-no-backend)).
- [x] **Automatic progression** — linear, Greyskull LP, double progression, with stall-based and
  now calendar-based deloads.
- [x] **Estimated 1RM** per exercise, capped past 12 reps.
- [x] **Importers** — FitNotes, Strong, Hevy (including recorded RPE), Apple Health body weight.
- [x] **Effort per set** — RIR or RPE, optional, doesn't feed progression or 1RM.
- [x] **Onboarding-generated plan** (v1.2.5+, see
  [docs/designs/onboarding-plan-generator.md](designs/onboarding-plan-generator.md)) — signup asks
  goal/experience/days-per-week/height/weight and hands back a real personalized week instead of an
  empty one, closer to Fitbod/Freeletics-style onboarding than the prior fixed-template picker.

## In progress / designed, not yet shipped

- **Percentage / training-max programming (5/3/1-style)** on top of the existing progression
  engine — the policy interface in `progression.js` (`policyFor()`, `POLICIES`) is already built
  to add a new named policy without touching the others.
- **More starter plans** (upper/lower, full-body, 5×5) — shipped for the manual "Load starter
  plan" action (`starter.js`'s `STARTER_PLANS`, picked via a sheet). Still open: letting the
  onboarding generator's `SPLITS` table (`frontend/src/lib/generate-plan.js`, currently one fixed
  split per `daysPerWeek`) offer a style choice too — that needs a new onboarding question, not
  just a table entry.

## Not started

- **Body measurements** (waist, arms, …) alongside body weight — would need a new log shape
  parallel to `S.bodyweight` and its own chart; no design doc yet.
- **Per-exercise notes** — free-text field on `ExerciseConfig`, no design doc yet.
- **Plate calculator** — pure function over a target weight + available plates; no design doc yet,
  likely lives in `frontend/src/lib/` next to `onerm.js`.
- **Exercise instructions in German & Portuguese** — blocked upstream: the
  [exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset) doesn't ship these
  translations yet, even though the app UI is already fully translated into both. Not fixable
  from this repo alone.

## Explicitly deferred (from the onboarding design review)

Called out in [docs/designs/onboarding-plan-generator.md](designs/onboarding-plan-generator.md)
as real gaps, intentionally scoped out of that round rather than solved partially. First two now
closed — see [BACKLOG.md](BACKLOG.md):

- **Live equipment-filtered exercise selection** (generator "Approach B") — the shipped generator
  picks curated exercise ids per slot; querying the 1,324-exercise library live by owned equipment
  was scoped out as a larger, separate effort (~3-4 days) once the equipment/muscle-group tag
  coverage is validated as complete enough to filter on reliably.

## Non-goals

Worth stating explicitly, since they come up in Discussions:

- **No account on a third-party server, ever** — this is the entire premise of the project (see
  README § Why), not a missing feature.
- **No AI/LLM calls** — the onboarding plan generator is a deterministic decision table by design,
  specifically so it works with zero network dependency and zero API cost on a self-hosted box.
- **No telemetry** — including for the roadmap itself: prioritization here comes from Discussions
  and issues, not usage analytics, because none are collected.
