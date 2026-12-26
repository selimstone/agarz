# AGARZ FFA Engine Research Notes

This document records the external references reviewed while rebuilding AGARZ's FFA simulation. They are used for architectural and gameplay research only; AGARZ's implementation is adapted to its own TypeScript game-core, WebSocket protocol, room model, database and account system.

## AGARZ gameplay reference

- Video supplied for this task: https://www.youtube.com/watch?v=ll43cmdhkyY
- The video page could not be retrieved or independently inspected in the current research environment. No feature or mechanic in this implementation is claimed to have been verified from that video. A direct visual review is still required before final gameplay parity sign-off.

## Public source-code references

### h4ks-com/h4kmally-server

- Repository: https://github.com/h4ks-com/h4kmally-server
- License: MIT (repository LICENSE file; copyright notice must be retained if code is copied or substantial portions are distributed).
- Reviewed areas: game engine, cell movement, collision resolution, spatial grid, eject movement, virus feeding and virus splitting.
- Useful design references: server-authoritative simulation, velocity decay, mass-based eating, ejected-mass ownership, virus feed counters and projectile lifecycle.
- AGARZ did not copy source files or port Go implementation code. The FFA changes are authored for AGARZ's existing TypeScript model and protocol.

### kcfdaniel/open-agar.io

- Repository: https://github.com/kcfdaniel/open-agar.io
- License: MIT (repository metadata and README).
- Useful design references: server owns game logic, client renders canvas state, mass affects movement speed, and multiplayer chat.
- No source files were copied.

### OgarProject/Ogar

- Repository: https://github.com/OgarProject/Ogar
- License: Apache License 2.0 (LICENSE.md).
- Status: archived by its owner in November 2020.
- Useful design references: legacy Node.js Agar.io server structure, FFA mode and server-side entity/game-mode separation.
- No source files were copied.

## Integration and attribution policy

- Do not copy third-party implementation code into AGARZ without a separate license review and the required notices.
- Keep third-party names, URLs and license details in this file when references materially inform future implementation.
- AGARZ-specific code must preserve the current WebSocket ticket authentication, room leases, Redis coordination, Drizzle database schema, account IDs, wallet ledger and moderation checks.
- Gameplay parity with Agarz.com must be confirmed through direct browser testing; generic Agar.io clones are not proof of Agarz-specific behavior.
