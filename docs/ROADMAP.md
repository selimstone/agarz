# Roadmap and acceptance gates

Status is intentionally conservative. A phase is complete only when code and its tests exist and pass.

## Phase 0 — Repository foundation
- [x] Confirm repository, permissions and default branch
- [x] Record public research findings and unknowns
- [x] Define service boundaries and security principles
- [ ] Add workspace/tooling and CI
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
