# Features (reference)

Technical reference for what's actually implemented — where each feature lives in code, what
state it touches, and any edge cases worth knowing before you change it. For the pitch version
of this list, see the [README](../README.md#features).

## Weekly plan & scheduling

- **Routines** (`S.routines`) — named lists of exercises with sets/reps/weight, a mode (`reps` |
  `time` | `cardio`), optional superset grouping (`sg`), and a per-routine default progression
  policy (`prog`). Edited in `frontend/src/views/RoutineEdit.jsx`.
- **Weekly schedule** (`S.week`) — one routine id per weekday (`0`=Sun … `6`=Sat).
- **Per-day overrides** (`S.dayPlan`) — reschedule or mark a single date as `'rest'` without
  touching the weekly template. Resolved by `effectiveRoutineId()` in
  `frontend/src/lib/history.js:161`.
- **Share / print a plan** — `frontend/src/lib/plan-share.js` serializes routines + week only
  (no workout history, no weigh-ins) to a small file; import merges rather than overwrites.

## Guided workouts

- `frontend/src/views/Workout.jsx` drives an in-progress session, held in `S.active` (device-local
  — stripped server-side on every `PUT /api/data`, see `api/server.js:389`, so it never syncs and
  a killed app just falls back to the day's plan).
- **Set logging shapes**, keyed by mode (`frontend/src/lib/history.js:14`):
  - `reps` → `{ w, r, done }`
  - `time` → `{ sec, w, done }` (work timer, separate from the rest timer)
  - `cardio` → `{ min, speed, done }`
- **Supersets** — consecutive exercises sharing an `sg` id log back-to-back with one rest after
  the pair (`supersetUnits()`, `history.js:227`).
- **Reps per side** — unilateral exercises (`cfg.side`) log the total; the UI derives the split
  for display (`sideReps()`) and steps targets by 2 so a total never lands on an odd number.
- **Screen wake lock** — `frontend/src/lib/wakelock.js`, held for the duration of an active
  workout, released the moment it ends; toggleable in Settings.
- **Rest timer** — client-side countdown; also scheduled server-side
  (`POST /api/push/rest-timer`) so a push notification fires if the tab is backgrounded when it
  ends (`api/server.js:88`).

## Progression engine

All of it lives in `frontend/src/lib/progression.js`, is pure (derives the next prescription from
history on every read, nothing is stored), and is unit-tested (`progression.test.js`).

- **Policies** (`POLICIES`): `off`, `linear`, `greyskull`, `double`, `time`. Resolution order —
  exercise override → routine default → mode default (`policyFor()`).
- **Reading a session** (`readSession()`) — a set counted as done with fewer reps/seconds than
  prescribed is a miss; a set never checked off is a miss; fewer sets than prescribed is a miss.
  A session can't accidentally look like a success.
- **Deloads** — two independent triggers, both handled in `nextPrescription()`:
  - *Stall-based*: `DELOAD_AFTER` consecutive missed sessions for one exercise (per-policy: 1 for
    Greyskull, 3 for linear/double/time).
  - *Calendar-based*: `isDeloadWeek(S.planStart)` fires every 6th week since the plan was
    generated (`DELOAD_CADENCE_WEEKS`, `deriveWeekNumber()`). Checked *ahead of* the success
    branch in every policy mode, not OR'd into the stall check — otherwise a currently-succeeding
    lifter would never see it. The cut is measured from the last session before that week, so
    training a lift twice in the week doesn't reduce it twice. Only set for plans built by `generatePlan()`; a manually-built plan
    has `S.planStart == null` and this is always a no-op.
- **Bodyweight progression** — triggered by the *logged* weight being `<= 0`, not an `isBw` flag
  (a dip done with a belt has real load and follows the normal policies). Progresses in reps up to
  `cfg.repsMax`, then adds a set instead (capped at `MAX_BW_SETS = 6`), then tells you to add
  load or move to a harder variation.
- **Estimated 1RM** — `frontend/src/lib/onerm.js`, computed from the best *eligible* set (caps at
  12 reps — the formula isn't trusted past that).

## Exercise library

- 1,324 exercises from [hasaneyldrm/exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset),
  indexed by id in `EXIDX` (`frontend/src/lib/exercises.js`). Each record carries body part
  (`bp`), equipment (`eq`), image/GIF filenames, and dataset-derived flags for cardio and
  bodyweight-no-load.
- **Custom exercises** — `S.customEx`, merged into `EXIDX` at runtime via `registerCustom()` so
  every lookup works unchanged whether an id is built-in or user-created.
- **Equipment filter** — options are derived from the *already-filtered* list (`equipmentOf()`),
  so every combination shown always has results behind it.
- **Effort per set** — optional third column, RIR or RPE (`S.effort`, one scale at a time; each
  set keeps whichever scale it was logged with — never rewritten). Doesn't feed progression or
  1RM; purely descriptive, surfaced in Stats.

## Body weight & stats

- `S.bodyweight` — append-only log, `{ w, d }`. `targetW` draws the goal line on the chart in
  `Home.jsx`/`Stats.jsx`; entries are colored by whether they move toward it.
- **Muscle map** (`frontend/src/components/BodyMap.jsx`) — shades a body diagram from the sets
  logged over a chosen window; can preview what an in-progress routine will hit.
- **Activity heatmap** (`frontend/src/components/Heatmap.jsx`) — GitHub-style year view, shaded by
  time trained.

## Auth & sync

- **Passkeys (WebAuthn)** — `@simplewebauthn/server` on the backend; no passwords exist anywhere
  in the system. See [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) for the credential/session shapes.
- **Offline-first sync** — `frontend/src/store/useStore.js`. Local state is source of truth;
  writes debounce 1.5s before `PUT /api/data`, `gym_dirty` in `localStorage` tracks a failed push
  so a later pull doesn't clobber unsynced local changes with stale server data.
- **Guest mode** — same store, `user` stays `null`; nothing ever leaves the device.

## Notifications

- Web Push (VAPID), `frontend/src/lib/push.js` + `api/server.js`. Two kinds:
  - **Rest-timer alerts** — one in-memory timer per user, scheduled/cancelled by the client.
  - **Day-planned reminders** — server cron (10s tick) checks each subscribed user's local time
    against their chosen reminder time and whether they've already logged today
    (`api/server.js:122`).
- Opt-in per profile; VAPID keys generated on first run (`data/vapid.json`), nothing to configure.

## Admin dashboard

- Off by default — a user only sees it if their id is in `ADMIN_UIDS` or `user.admin === true`.
- `GET /api/admin/users` — roster with workout counts, last sync, live presence.
- `GET /api/admin/user?id=` — one user's routines + full workout/bodyweight history.
- **Live presence** — in-memory only, 70s TTL, populated by `POST /api/activity` heartbeats from
  an open workout screen (`api/server.js:241`). Never persisted.
- **Invites** — `INVITE_ONLY` gates registration behind an admin-issued code
  (`db.invites`); codes are exact-string-matched, no rate limiting in the app (left to the reverse
  proxy).

## Onboarding-generated plan

- `frontend/src/lib/generate-plan.js` — pure function, `{trainingGoal, experience, daysPerWeek,
  weight, height}` → a full weekly plan (split, exercises, starting weights, progression policy).
  No network call, no AI — deterministic decision tables only. See
  [docs/designs/onboarding-plan-generator.md](designs/onboarding-plan-generator.md) for the full
  design.
- Starting loads for main lifts are seeded conservatively from bodyweight
  (`BW_MULTIPLIER`) — deliberately biased to undershoot, since an undershoot self-corrects in one
  session via the progression engine and an overshoot doesn't.
- A small BMI-bucket substitution table swaps 2 higher-impact exercises for lower-impact ones
  above a BMI threshold, disclosed in the workout UI as "swapped in for your split" (never
  mentions BMI/weight/height directly).

## Import / export

- `frontend/src/lib/import-csv.js` — FitNotes (Android/iOS), Strong, Hevy workout history; Apple
  Health body-weight exports. Exercise names are fuzzy-matched against the library; anything
  unrecognized becomes a custom exercise rather than being dropped.
- Full JSON export/import of `S` for backup and device-to-device transfer.

## i18n

- 12 UI languages (`frontend/src/locales/`); exercise instructions localized in 10, loaded on
  demand per-language so the base bundle stays small.

## Mobile app (Capacitor)

- Same `frontend/` codebase, no backend — `MOBILE` build flag swaps sync (`useStore.boot()`) for
  a file-mirror (`frontend/src/lib/mobile.js`) that survives WebView storage eviction, and swaps
  web push for native local notifications. See [docs/MOBILE.md](MOBILE.md).
