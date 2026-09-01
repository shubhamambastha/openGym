# Architecture (explanation)

How openGym is actually put together and why, one level below the README's "How it works"
diagram. Pairs with [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) (what's stored) and
[FEATURES.md](FEATURES.md) (what each piece does).

## The problem this design solves

Most self-hosted trackers either (a) need a real database + ORM + migrations for what is, per
user, a few hundred KB of data, or (b) give up on multi-device sync entirely. openGym's bet: a
single person's entire training history is small enough that "one JSON file per user, synced by
timestamp" is not a toy solution — it's the right-sized one. That bet is what keeps self-hosting
to `docker compose up` with no database container, no schema migrations, and no ORM dependency.

## Runtime topology

```
┌─────────────┐        ┌───────────────────────────────┐
│  Your phone │──HTTPS─▶│  web (nginx)                  │
│  / laptop   │        │   ├─ serves the built SPA      │
└─────────────┘        │   └─ proxies /api ────────────┐│
                        └────────────────────────────────┘│
                                                           ▼
                                           ┌───────────────────────────┐
                                           │  api (Node, no framework) │
                                           │   └─ ./data (JSON files)  │
                                           └───────────────────────────┘
```

Three containers (`docker-compose.yml`): a one-shot `media` job that fetches the exercise
image/GIF dataset once, `api` (Node, stdlib `http`), and `web` (nginx, built from the React app in
a multi-stage image). **Everything is served from one origin** — nginx proxies `/api/*` to the
Node process — because WebAuthn ties passkeys to a single origin; splitting frontend and backend
across ports/domains would break passkey login outright.

`api/server.js` is 550 lines, one file, no router library: routes are a flat object keyed by
`"METHOD /path"`, dispatched by a single `http.createServer` handler. That's a deliberate
trade — dependency-light and easy to read in one sitting beats extensibility past the ~20 routes
this app actually needs.

## Auth: passkeys, not passwords

WebAuthn via `@simplewebauthn/server`. Two round trips each for register and login (`options` →
client signs a challenge with the platform authenticator → `verify`), backed by an in-memory
challenge store with a 5-minute TTL (`api/server.js:203`).

- **No password exists anywhere in the system.** The server stores only a public key and a
  signature counter per credential; the private key never leaves the device's secure hardware.
- **Sessions are signed cookies, not server-side session storage.** `sign()`/`verifySig()` HMAC a
  `<uid>:<expiry>:<sessionVersion>` payload with a server-generated secret
  (`data/secret`, 32 random bytes, written once on first boot). No session table to prune, no
  Redis — the cookie *is* the session.
- **Instant global revocation without a session store**: `POST /api/logout/all` bumps the user's
  `sv` counter. Every cookie carries the `sv` it was minted with; a mismatch after the bump fails
  verification everywhere at once, including a stolen cookie the server has no other record of.
- **Cookies pre-dating the `sv` field** are read as version 0 (matching a user who has never
  bumped), so the versioning scheme could be introduced without invalidating every existing
  session.

## Storage: JSON files, not a database

Covered in full in [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md); the architectural point is *why*:

- One account's entire app state (plan, workout history, body weight, settings) is one JSON
  document, read and written wholesale. There's no relational structure to normalize because
  there's exactly one reader and one writer of that document at a time in the common case.
- **Atomic writes, no transactions.** `atomicWrite()` writes to `file.tmp` then `rename()`s over
  the target — a reader never observes a half-written file, but there's no cross-file
  transaction and no locking. Two devices racing a write to the same user's state can still stomp
  each other; the design accepts that because the realistic write concurrency is "the same person
  on two devices a few seconds apart," not concurrent writers on a shared account.
- **The server does not understand the schema.** `PUT /api/data` validates only that `state` is
  an object; every field name, type, and default in `DATABASE_SCHEMA.md` is enforced entirely on
  the client (`DEF` in `useStore.js`). This means schema evolution (a new field) needs zero
  backend changes and zero migration — old state files simply get the new field's default merged
  in on load.

## Sync: offline-first, last-write-wins

`frontend/src/store/useStore.js` is the whole model:

1. Every mutation goes through `update()`, which clones state, applies the change, writes it to
   `localStorage` **synchronously**, then debounces a `PUT /api/data` by 1.5s.
2. If the push fails (offline), `gym_dirty` is set in `localStorage`.
3. On boot, `pullState()` fetches server state and only overwrites local state if the server's
   `_ts` is newer *and* there's no pending `gym_dirty` — otherwise it re-pushes local state
   instead, so an offline edit never silently loses to a stale server copy.
4. `S.active` (the in-progress workout) is stripped by the server on every write — it's
   deliberately never synced, so switching devices mid-workout doesn't try to merge two partial
   sessions; you just start fresh on the new device.

This buys multi-device sync with no server-side merge logic, at the cost of a real one: two
devices editing the same field while both offline resolves by whichever syncs last, not a merge.
Acceptable for a single-user (or small-household) tool; not a design that scales to concurrent
editors on one account.

## Progression engine: derive, never store

`frontend/src/lib/progression.js` computes "what should the next set look like?" fresh from
history every time it's asked, rather than persisting a running "current weight" counter per
exercise. The reasoning: a stored counter can drift out of sync with reality (a mistyped set, a
changed policy) and nothing then corrects it; a pure function of the log can't drift because
there's nothing to drift — fix a set in the history and the very next prescription reflects it.
Full mechanics in [FEATURES.md § Progression engine](FEATURES.md#progression-engine).

## Push notifications

Web Push (VAPID) end to end, `data/vapid.json` generated once on first boot — nothing to
configure, no third-party push service account needed. Two producers:

- **Rest timer**: the client schedules and cancels an in-memory server-side timer
  (`restTimers`, a plain `Map`) so a timer still fires if the tab is backgrounded/suspended before
  it completes. This is *not* persisted — a server restart drops in-flight timers, which is an
  acceptable loss for a rest-timer alert.
- **Day-planned reminder**: a single `setInterval` tick every 10s (not 60s — ticks aren't aligned
  to the top of the minute, so 60s could sit on the target minute for up to 59s before firing) scans
  all subscribed users, computes each one's local time from their stored IANA timezone, and fires
  once per user per day.

Both live entirely in the `api` process's memory — no job queue, no cron container. Fine at
personal-instance scale; would not survive a multi-process deployment without moving this state
out of process memory.

## Mobile build: same code, no backend

`frontend/src/lib/mobile.js` + Capacitor: the identical React app, compiled with a `VITE_MOBILE`
flag that swaps the entire sync layer (`useStore.boot()`'s server round trip) for a file mirror in
the app's own data directory, and swaps Web Push for native local notifications. No server-side
code runs at all in this build — it's the same UI and the same `frontend/src/lib/` pure functions
(progression, 1RM, exercise data) with a different persistence adapter underneath. This is why the
training logic lives in framework-free pure functions with tests beside them: they're the one
layer that has to behave identically whether it's called from the self-hosted web build or the
standalone mobile build.

## Trade-offs, named

| Choice | Gained | Given up |
| --- | --- | --- |
| JSON files instead of a database | Zero-dependency self-hosting, human-readable backups (`cp -r data/`), no migrations | No queries beyond "read/write one user's whole file," no cross-user aggregation without reading every file (accepted — the admin dashboard does exactly this, and is documented as "cheap enough for a personal instance") |
| Last-write-wins sync | No server-side merge logic to write or debug | A real conflict (two offline devices, same field, both edited) silently picks a winner instead of merging |
| Deriving progression instead of storing it | Can't drift out of sync with corrected history | Recomputes the whole history on every prescription — fine at hundreds of sessions, would need reconsidering at a much larger log |
| In-memory rest timers / presence | No job queue or extra service | Lost on server restart; acceptable because the alternative (a rest-timer alert) is low-stakes to miss occasionally |
| One flat route table, no framework | The entire request-handling surface fits in one readable file | Doesn't scale past roughly the current route count without wanting a router — a deliberate ceiling, not an oversight |
