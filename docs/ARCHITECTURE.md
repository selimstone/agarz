# Architecture

## Goals and non-goals

AGARZ REPLICA is an independent implementation of a browser-based cell arena. It may reproduce publicly observable interaction patterns, but it must use original branding, artwork, UI assets and independently written code.

Primary goals:

1. Server-authoritative real-time multiplayer.
2. Responsive Canvas client with low-latency input.
3. Modular web/account/admin systems separated from simulation.
4. Testable domain rules and versioned network protocol.
5. Operational observability, abuse controls and recoverable persistence.

## Workspace boundaries

### apps/web

Next.js application for landing pages, authentication UI, game shell, profile, market, rankings and admin console. The browser renders the world and sends player intent; it never decides authoritative game outcomes.

### apps/game-server

Long-lived Node.js process using WebSocket. Owns room lifecycle, input validation, simulation scheduling, collision resolution, player lifecycle and state replication. It is not deployed as a serverless request handler.

### packages/game-core

Pure TypeScript domain logic: entities, movement, mass/radius conversion, food, viruses, split/eject, merge, collision and scoring. Keep core simulation independent of transport, database and UI.

### packages/protocol

Versioned, runtime-validated messages. Client messages express intent (aim angle, split, eject); server messages contain snapshots/events and acknowledgements. Reject unknown versions, malformed payloads, oversized messages and impossible input rates.

### packages/database

PostgreSQL schema, migrations and repositories for users, profiles, balances/ledger, skins, clans, reports, bans, match records, admin roles and audit events.

## Runtime flow

1. Browser authenticates through the web backend and obtains a short-lived game ticket.
2. Browser opens a WebSocket connection to a selected game region and presents the ticket.
3. Game server validates ticket, origin, protocol version and account restrictions.
4. Client sends bounded input intents with sequence numbers.
5. Server validates and applies inputs on a fixed-step simulation loop.
6. Server resolves food consumption, player collisions, viruses, split/eject and death.
7. Server emits compact snapshots/events; clients interpolate remote entities and reconcile their own acknowledged inputs.
8. Durable account/economy/match results are persisted through controlled server-side services.

## Initial simulation/network targets

These are starting engineering targets, not claims about AgarZ internals:

- Simulation: fixed 30 Hz initially; benchmark before increasing.
- Snapshot: 15–20 Hz initially, with interest management.
- Client rendering: requestAnimationFrame, independent from server tick.
- Input: sequence-numbered and rate-limited; never trust client timestamps as authority.
- Reconciliation: acknowledge last processed input; bounded client prediction buffer.
- Spatial queries: uniform spatial grid / spatial hash before considering more complex indexes.
- Room isolation: each room owns its entities and simulation state.
- Backpressure: drop superseded snapshots rather than allowing unbounded socket queues.

## Domain rules

- Mass is authoritative and radius is derived from mass using one shared, tested function.
- Player consumption requires server-side size/mass eligibility and overlap rules.
- Split/eject have server-side cooldowns, minimum mass, maximum cell count and world-bound checks.
- Viruses and ejected mass are server-owned entities.
- Merge eligibility and merge timers are server-side.
- Gold and score purchases are atomic ledger operations; no client-supplied balance is accepted.
- Match results are finalized once, idempotently.

Exact numeric balance values remain configurable and should be tuned from controlled gameplay tests, not guessed as AgarZ values.

## Persistence and coordination

PostgreSQL is the durable source of truth for accounts, profiles, balances, skins metadata, clans, moderation, records, replay frames and audit logs. The Drizzle schema lives in `packages/database/src/schema.ts`; versioned SQL migrations live in `packages/database/migrations`. The web API and game server both use the shared database package: the game server persists matches, replay frames, player records, tournament results and account-linked game actions. Wallet debit/credit operations use database transactions and an append-only ledger. A deployment is ready only when every required migration is applied to its target database. Redis is for ephemeral presence, rate-limit counters, matchmaking/room discovery and cross-process coordination. A room's live physics state remains in the game process; Redis is not queried per entity per tick.

## Admin and security

- Separate admin UI from privileged server APIs.
- Roles are checked on every request, not only in the UI.
- Initial roles: owner, administrator, moderator, support, read-only auditor.
- Enforce MFA for privileged accounts when identity provider supports it.
- Log actor, action, target, reason, timestamp and safe before/after metadata.
- Require reason and confirmation for bans, balance adjustments and destructive actions.
- Never expose secrets, password hashes, session tokens or private skin upload URLs in logs.
- Use parameterized database access, schema validation, CSRF protection for cookie-authenticated mutations, secure cookies, CSP and origin checks.
- Add chat/skin moderation, report queues, upload limits and abuse rate limits.

## Scaling

The current prototype process supports five configured FFA rooms in memory, each with a capacity limit. Start with one game-server process and explicit room capacity. Measure CPU, memory, tick drift, snapshot bandwidth and socket count. Scale horizontally by assigning rooms to game-server instances; use Redis or a dedicated coordinator for discovery and routing. Do not split a single room across processes until measurements justify distributed simulation.

## Testing strategy

- Unit tests: deterministic game-core rules and edge cases.
- Property tests: mass conservation where applicable, world bounds, cell count limits, no negative balances.
- Protocol tests: schema validation, version compatibility and malformed payload rejection.
- Integration tests: two or more WebSocket clients in one room, eating, split, eject, death and reconnect.
- Persistence tests: transactions, idempotent match settlement and ledger invariants.
- Browser tests: join/play/observer/replay shell, responsive layouts and admin authorization.
- Load tests: concurrent clients, room tick stability and network backpressure.
- Production smoke tests: real deployed game server and real clients; mocks do not count.

## Deployment

The web application may run on a web platform such as Vercel. The persistent WebSocket game server requires a long-lived Node/container host. PostgreSQL and Redis are managed or containerized separately. Deploy web and game server independently and expose health/readiness endpoints.
