# Data model (reference)

openGym has **no database server** — everything is plain JSON files under `./data` on the host
(mounted into the `api` container). This document is the schema those files actually follow,
reverse-engineered from `api/server.js` and `frontend/src/store/useStore.js` (the two places that
read/write them) — there's no ORM or migration tool to read it off instead.

Two kinds of file:

| File | Written by | Contains |
| --- | --- | --- |
| `data/db.json` | `api/server.js` | Accounts, passkey credentials, push subscriptions, invite codes — one file, shared. |
| `data/state-<uid>.json` | `api/server.js`, mirrored client-side in `localStorage` / `frontend/src/store/useStore.js` | One user's entire app data: plan, workouts, body weight, settings. One file per user. |
| `data/secret` | `api/server.js` | 32 random bytes (hex), the HMAC key that signs session cookies. Opaque, not JSON. |
| `data/vapid.json` | `api/server.js` | VAPID keypair for Web Push, generated once on first run. |

**Back up `./data` and you've backed up everything.** Passkey private keys never touch the server.

---

## `db.json`

```jsonc
{
  "users":   [ /* User */ ],
  "creds":   [ /* Credential */ ],
  "subs":    [ /* PushSubscription */ ],
  "invites": [ /* Invite */ ]
}
```

### `User`

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | 12 random bytes, base64url. Primary key, also the `state-<id>.json` filename stem. |
| `name` | string | Display name, ≤40 chars, set at registration, never edited server-side. |
| `created` | ISO datetime | Set once at registration. |
| `disabled` | boolean | Absent = false. Set via `POST /api/admin/user/disable`. A disabled user is locked out at `readSession()` regardless of a still-valid cookie. |
| `admin` | boolean | Absent = false. Also granted implicitly if `id` appears in the `ADMIN_UIDS` env var — that grant is never written back to the record. |
| `sv` | number | Session version. Absent = `0`. Incremented by `POST /api/logout/all`; every cookie carries the `sv` it was minted with, so bumping this instantly invalidates every outstanding session for the account. |
| `invitedBy` | string \| absent | The invite code used to register, if `INVITE_ONLY` was on. |
| `lastReminder` | ISO date \| absent | Last date the day-planned push reminder fired for this user; prevents firing twice in one day. |

### `Credential` (one passkey)

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | WebAuthn credential id. Primary key. |
| `userId` | string | → `User.id`. A user can register multiple credentials (one per device), though the UI only ever creates one at signup. |
| `publicKey` | string | Base64url-encoded COSE public key. |
| `counter` | number | WebAuthn signature counter, bumped on every successful login; used to detect cloned authenticators. |
| `transports` | string[] | e.g. `["internal", "hybrid"]`. |

### `PushSubscription`

| Field | Type | Notes |
| --- | --- | --- |
| `userId` | string | → `User.id`. A user can have several (one per device/browser). |
| `endpoint` | string | The push service URL; also the natural dedup key — resubscribing replaces the row with the same endpoint. |
| `keys` | `{ p256dh, auth }` | Per RFC 8291. |
| `created` | ISO datetime | |

Pruned automatically: a `410 Gone` / `404` from the push service on send deletes the row
(`api/server.js:63`).

### `Invite`

| Field | Type | Notes |
| --- | --- | --- |
| `code` | string | 16 hex chars, uppercased. Primary key — validated by exact string compare, not format, so codes created before the length was raised from 8 chars still work. |
| `note` | string | Admin-supplied label, ≤60 chars. |
| `createdBy` | string | → `User.id` of the admin who generated it. |
| `created` | ISO datetime | |
| `usedBy` | string \| absent | → `User.id`, set the moment registration completes. |
| `usedAt` | ISO datetime \| absent | |

A used invite is never deleted (kept for the admin dashboard's history); an unused one can be
revoked (`POST /api/admin/invites/revoke`), which removes it outright.

---

## `state-<uid>.json` (`S`)

One file per user — the entire client-side Zustand store, pushed and pulled verbatim as one JSON
blob (`GET`/`PUT /api/data`). The canonical shape is the `DEF` object in
`frontend/src/store/useStore.js:9`; anything not present in a saved file is filled in from `DEF` on
load, so new fields never require a migration.

| Field | Type | Notes |
| --- | --- | --- |
| `unit` | `'kg' \| 'lb'` | |
| `restSec` | number | Default rest timer duration. |
| `sound` | boolean | Rest-timer sound on/off. |
| `keepAwake` | boolean | Screen wake lock during a workout. |
| `lang` | string | UI language code. |
| `theme` | `'dark' \| 'light'` | |
| `accent` | string | One of 8 accent color names. |
| `body` | `'male' \| 'female'` | Which muscle-map figure to draw. |
| `targetW` | number \| null | Body-weight goal line. |
| `bodyweight` | `{ w: number, d: ISOdate }[]` | Append-only weigh-in log. |
| `routines` | `Routine[]` | See below. |
| `week` | `{ [weekday: 0-6]: routineId }` | Weekly template. Keys are numeric weekday strings — never nest anything else under this object (see note below). |
| `dayPlan` | `{ [date: ISOdate]: routineId \| 'rest' }` | Per-date override, resolved ahead of `week`. |
| `exWeights` | `{ [exerciseId]: { w: number, d: ISOdate } }` | Last known working weight per exercise, independent of routine. |
| `workouts` | `Workout[]` | See below. Append-only log of finished sessions, oldest first. |
| `active` | `Workout \| null` | In-progress session. **Device-local**: stripped by the server on every `PUT /api/data` (`delete body.state.active`), so it's never synced or backed up. |
| `customEx` | `CustomExercise[]` | |
| `gifSize` | `'full' \| ...` | Exercise demo media quality. |
| `reminder` | `{ on: boolean, time: 'HH:MM', tz: string \| null }` | Day-planned push reminder config. |
| `effort` | `'none' \| 'rir' \| 'rpe' \| null` | Which effort scale is logged, if any. `null` (not `'none'`) is the unset default — see `effortOf()`. |
| `height` | number \| null | cm. Onboarding-only field; `null` for any account that never ran onboarding. |
| `trainingGoal` | string \| null | One of `TRAINING_GOALS` (`generate-plan.js`). |
| `experience` | string \| null | One of `EXPERIENCE_LEVELS`. |
| `daysPerWeek` | number \| null | 3, 4, or 5. |
| `planStart` | ISOdate \| null | Stamped by `generatePlan()`; drives calendar-based deload weeks. `null` for a manually-built plan — deload-by-calendar is then always a no-op, never an error. |
| `_ts` | number (epoch ms) | Set on every local write; used to resolve sync conflicts (last-write-wins by timestamp, guarded by a `gym_dirty` flag for unsynced local changes). |

**`S.week` is flat by design** — a nested object under a weekday key would break every reader
that iterates its values as routine ids (e.g. Home's "days planned" stat). This is why
`planStart` and the onboarding fields live at the top level of `S` instead.

### `Routine`

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | Random, generated client-side (`uid()`). |
| `name` | string | |
| `emoji` | string | Icon key (hand-drawn icon set, not a literal emoji glyph). |
| `prog` | string \| absent | Default progression policy for exercises in this routine that don't override it. |
| `ex` | `ExerciseConfig[]` | |

### `ExerciseConfig` (one exercise inside a routine)

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | → exercise library id (`EXIDX`), or a `CustomExercise.id`. |
| `sets` | number | |
| `mode` | `'reps' \| 'time' \| 'cardio'` | Absent on old data → derived from the exercise's body part (`modeOf()`). |
| `reps` / `sec` / `min`,`speed` | number | Target, shape depends on `mode`. |
| `weight` | number | Planned/added weight. For a bodyweight exercise this is *added* load (belt/vest), not total. |
| `bodyweight` | boolean \| absent | Overrides the library's default; absent = derive from the exercise. |
| `side` | boolean \| absent | Unilateral — logged total, split shown for display only. |
| `repsMin` / `repsMax` | number \| absent | Range bounds for double progression / bodyweight rep ceiling. |
| `inc` | number \| absent | Override for the default load increment. |
| `prog` | string \| absent | Per-exercise progression policy override. |
| `sg` | string \| absent | Superset group id — shared by consecutive entries that log back-to-back. |
| `sub` | string \| absent | Set only by `generatePlan()`'s BMI substitution — the disclosure reason shown in the workout UI. |

### `Workout` (one finished — or in-progress, for `S.active` — session)

| Field | Type | Notes |
| --- | --- | --- |
| `d` | ISOdate | The day it's logged against. |
| `entries` | `WorkoutEntry[]` | |

### `WorkoutEntry`

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | Exercise id. |
| `sets` | `Set[]` | Shape depends on mode — see [FEATURES.md](FEATURES.md#guided-workouts). |
| `target` | object \| absent | The prescription this session was built from, snapshotted at session start (present from v1.2.2 on). Lets the progression engine judge a session against what it was actually asked to do, not the exercise's *current* plan — and lets old workouts without one fall back to the current config. |
| `topW` | number \| absent | Best weight recorded for 1RM purposes, independent of `sets` (used by `bestWeightFor()`). |
| `sg` | string \| absent | Mirrors the routine's superset group for this session. |

### `CustomExercise`

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | User-scoped, merged into the global `EXIDX` lookup at runtime. |
| `name` | string | |
| `bp` | string | Body part — required, same taxonomy as the library. |
| `description` | string \| absent | Shown instead of an animated demo (customs have no media). |

---

## Consistency model

- **Server is dumb storage.** `PUT /api/data` writes whatever `state` object it's given,
  wholesale — no field-level validation beyond `typeof body.state === 'object'`. The client is
  the only place the shape above is enforced.
- **Last-write-wins by timestamp** (`_ts`), not a merge — `pullState()` only overwrites local state
  if the server's `_ts` is newer *and* there's no pending unsynced local write (`gym_dirty`).
  Two devices editing the same field while both offline: the one that syncs last wins outright.
- **No transactions, no locking.** Two concurrent `PUT`s to the same user's state race at the
  filesystem (`atomicWrite()` does a temp-file-then-rename, so a reader never sees a torn write,
  but two writers can still stomp each other). Fine for the target use case — one person, a
  handful of devices — not a multi-writer datastore.
