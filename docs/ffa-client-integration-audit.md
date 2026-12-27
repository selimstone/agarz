# FFA Client Mechanics Audit and Safe Zone Integration

## Scope

The reference `main.js` is a browser client bundle. It is useful for understanding rendering, input handling, and the client/server message shape, but it does not contain the authoritative server implementation or the complete rules for the original game's mechanics. AGARZ therefore implements compatible behavior independently instead of copying the obfuscated bundle.

## Existing AGARZ systems confirmed during this audit

| Area                          | Existing implementation                                                                           |
| ----------------------------- | ------------------------------------------------------------------------------------------------- |
| FFA rooms and match lifecycle | Configurable rooms, match creation/rotation, player records, winners, and room records            |
| Game simulation               | Server-authoritative movement, split/eject, food, viruses, cell merge, player consumption         |
| Client rendering              | Canvas rendering, camera smoothing, snapshot interpolation, skins, names, and relationship colors |
| Mini map                      | Player dots, self/team/clan identification, optional nearby enemies, and player labels            |
| Controls                      | Pointer movement, zoom, split/eject shortcuts, Gold boosts, macro and automatic movement          |
| Leaderboard and HUD           | Top players, score, player count, last winner, room record, Gold balance                          |
| Social                        | Everyone/team/clan chat, team/clan identity, player reporting                                     |
| Observer mode                 | Read-only socket flow, leaderboard selection, followed-player camera                              |
| Persistence and replay        | Match records, player records, periodic replay frames, replay routes                              |

These systems were retained. This change does not replace their existing implementations.

## Gap addressed by this PR

Before this change, the live game snapshot did not contain Safe Zone state and the game client did not draw a Safe Zone boundary. The reference client exposed legacy/current/multi-zone message shapes, but those payloads do not reveal the original server's placement, timing, or damage rules.

This PR adds an independently implemented, server-authoritative Safe Zone schedule:

- A circular zone is derived from match start time and room configuration.
- The current radius interpolates toward the next phase instead of jumping abruptly.
- Snapshot and replay frame payloads carry a `safeZones` array with current and target geometry.
- The arena and mini map render the current boundary and next target boundary.
- Optional outside-zone mass drain is calculated on the game server, never trusted to the browser.
- Safe Zone behavior is disabled by default to preserve existing room balance. It can be enabled per FFA room through the existing `game_system.rooms` runtime settings object.

## Runtime room settings

For a room such as `ffa-1`, the existing `game_system.rooms` JSON can include:

```json
{
  "ffa-1": {
    "safeZoneEnabled": true,
    "safeZoneStartDelaySeconds": 60,
    "safeZoneShrinkIntervalSeconds": 90,
    "safeZoneShrinkFactor": 0.82,
    "safeZoneMinimumRadius": 600,
    "safeZoneDamagePerSecond": 15
  }
}
```

Values are clamped by the game server. `safeZoneDamagePerSecond: 0` keeps the zone visual-only; a positive value enables server-side mass drain for cells outside every active safe zone.

## Deliberately not inferred

The client reference does not provide enough evidence to reconstruct the original server's random zone relocation, exact phase timings, outside-zone damage formula, or multi-zone generation algorithm. This PR uses one centered primary zone and keeps the wire format as an array so multiple configured zones can be added later without changing the client contract. Those original server-only rules are not claimed to have been recovered.

## Verification

The game-core test suite covers disabled configuration, smooth phase interpolation, minimum radius, boundary checks, cell-specific damage, death/respawn handoff, and lag-spike damage capping. The repository CI workflow additionally runs formatting, workspace typecheck, all tests, PostgreSQL migration validation, and full workspace builds.
