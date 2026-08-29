# TODOS

## Infrastructure

### Create DESIGN.md for openGym

**What:** A formal design system doc — color tokens, typography, spacing scale, component vocabulary — derived from the app's existing real UI.

**Why:** `/plan-design-review` on the onboarding-plan-generator design had to reverse-engineer the visual language from `assets/screenshots/home.png` because no `DESIGN.md` exists. Every future design review hits the same gap and re-derives the same tokens from scratch.

**Context:** Run via `/design-consultation`, which is built for exactly this. Not blocking for any specific feature — this is infrastructure that pays off on the second design review, not the first.

**Effort:** M
**Priority:** P3
**Depends on:** None.

## Onboarding / Plan Generator

### Extend onboarding chain to RegisterInline (Settings guest-upgrade path)

**What:** Apply the same `trainingGoal → experience → daysPerWeek → height → weight → generatePlan()` onboarding chain to `Settings.jsx:333`'s `RegisterInline` (reached via "Create passkey profile" in Settings), not just `RegisterSheet` (the Login screen's "Create profile" flow).

**Why:** `RegisterInline` is the guest-with-real-data → real-account upgrade path — a guest who already has real `S.workouts`/`S.bodyweight` history upgrading to a synced account. That's arguably the single highest-value target for a personalized plan (real usage signal, not a cold start), and today they'd get nothing from this feature.

**Context:** `RegisterInline` and `RegisterSheet.go()` are separate, near-verbatim implementations of the same `passkeyRegister → hasData → push/pull` logic today — surfaced during `/plan-eng-review`'s outside-voice pass on the onboarding design doc (`docs/designs/onboarding-plan-generator.md`). Reuses 100% of `generate-plan.js` once that ships. The one real design question this needs before implementation: a guest here already has real data, so the chain likely needs an "override your existing plan?" branch that `RegisterSheet`'s fresh-account case doesn't need — and a decision on whether to duplicate the chain-triggering logic into `RegisterInline` or extract a shared helper first (the two flows are currently independent).

**Effort:** M
**Priority:** P2
**Depends on:** The onboarding-plan-generator design shipping first (`generate-plan.js` needs to exist to reuse).

### Extend onboarding chain to guest mode (Continue without account)

**What:** Give guest signups (`setGuest(true)` in `Login.jsx`) the same onboarding chain as `RegisterSheet`.

**Why:** Guest mode is a real, README-advertised entry point, not an edge case — guests currently land on an empty plan today, same gap `RegisterSheet` had before this round's design.

**Context:** `setGuest(true)` is synchronous with no server round-trip (no passkey flow), unlike `RegisterSheet.go()`. The chain-before-`close()` timing this design's UI section relies on doesn't map directly onto that — this needs its own small design pass, not a copy-paste of the `RegisterSheet` change. Distinct enough from the `RegisterInline` TODO above to track separately (different code path, different timing model, not a variant of the same flow).

**Effort:** M
**Priority:** P2
**Depends on:** None blocking, but benefits from `RegisterSheet`'s chain shipping first as a reference implementation.

### Live equipment-filtering for the plan generator (Approach B)

**What:** Replace `generate-plan.js`'s curated-exercise-ID slot-filling with a real query over the 1,324-exercise library — filtered by equipment owned, muscle group, and not-already-used-this-week — instead of hardcoded IDs per slot.

**Why:** Today, two users with different home-gym equipment get the identical generated plan for the same goal/experience/days-per-week answers. This is the gap between "attribute-driven generation" and the actual Fitbod-style bar named as the design's reference point in `docs/designs/onboarding-plan-generator.md`.

**Context:** This was Approach B in the design doc, explicitly deferred in favor of the smaller Approach A-derived recommended approach for the first cut. The real risk, never validated: whether the exercise dataset's equipment/muscle-group tags are complete enough to filter reliably at this scale — that needs an investigation pass before implementation, not just the filtering logic itself. The integration point is narrow: only `generate-plan.js`'s slot-filling function changes; the decision table, weight/BMI/deload logic, and UI are all untouched.

**Effort:** L
**Priority:** P3
**Depends on:** The core onboarding-plan-generator design shipping first; needs a data-quality investigation phase before implementation.
