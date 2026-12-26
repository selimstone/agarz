# Roadmap and acceptance gates

Status is intentionally conservative. A phase is complete only when code and its tests exist and pass.

## Current implementation snapshot (not yet runtime-verified)

Code now exists for:

- Monorepo workspace with web, game-server, game-core, protocol and database packages.
- Five configured isolated FFA rooms with a per-room authoritative simulation loop.
- Guest WebSocket join, bounded input protocol, per-connection rate limits and room capacity.
- Food consumption, player consumption, split, eject, virus pop, delayed cell merge, death and timed respawn.
- Spatial-hash candidate lookup for food and player collisions.
- Canvas client with mouse movement, split/eject controls, leaderboard, minimap and room selector.
- PostgreSQL schema for users, profiles, wallets/ledger, skins, clans, matches, records, bans, reports, admin roles and audit logs.
- Transactional Gold debit/credit functions.
- Unit/protocol test files and a GitHub Actions CI workflow.

**Verification status:** No local build/test execution has been performed in this environment. The GitHub Actions workflow query returned no workflow runs for the latest commits. Therefore none of the above code is marked production-ready or test-passing. PostgreSQL migrations have not yet been generated/applied, and real multi-device multiplayer has not been tested.

## Phase 0 — Repository foundation

- [x] Confirm repository, permissions and default branch
- [x] Record public research findings and unknowns
- [x] Define service boundaries and security principles
- [x] Add pnpm workspace and package tooling
- [x] Add GitHub Actions CI workflow definition
- [ ] Obtain a successful CI run
- [ ] Add runnable web and game-server skeletons

## Phase 1 — Playable authoritative core

- [ ] Shared entity model and deterministic fixed-step simulation
- [ ] Food spawning/consumption and world bounds
- [ ] Mouse movement and camera/zoom
- [ ] Split, eject and merge
- [ ] Virus behavior
- [ ] Death/respawn lifecycle
- [ ] Two-client WebSocket integration test

## Phase 2 — Game experience

- [ ] Lobby, room selection and region status
- [ ] Observer mode and leaderboard
- [ ] Timed rounds and match results
- [ ] Replay recording/playback
- [ ] Mobile controls and responsive game shell

## Phase 3 — Accounts and community

- [ ] Registration/login and player profiles
- [ ] Private names and skin upload pipeline
- [ ] Gold ledger and configurable score exchange
- [ ] Global/team/clan chat and moderation
- [ ] Clans, records and public rankings
- [ ] Market/Premium only after safe payment and legal design

## Phase 4 — Admin and operations

- [ ] Role-based admin access
- [ ] User search, bans and appeal/unban flow
- [ ] Reports, moderation queue and audit logs
- [ ] Room/server configuration
- [ ] Skin and economy administration
- [ ] Metrics, logs, alerts and backup/restore

## Phase 5 — Verification and release

- [ ] Automated unit, integration and browser tests
- [ ] Load and soak tests
- [ ] Security review
- [ ] Docker-based clean install verified
- [ ] Production web + persistent game-server deployment
- [ ] Real multi-device multiplayer smoke test
- [ ] README and operational runbooks complete

## Reporting rule

A checklist item remains open until its acceptance test has been run and the result recorded. A local bot/simulation is not proof of real multi-user networking. A successful web build is not proof that the game server is deployed.
