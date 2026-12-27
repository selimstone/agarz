# FFA Client Mechanics Audit and Safe Zone Integration

## Scope

The reference `main.js` is a browser client bundle. It helps identify client rendering, input handling, and message shapes; it does not contain the authoritative original server implementation or prove server-only gameplay rules. AGARZ implements compatible behavior independently and keeps the game server authoritative.

## Existing AGARZ systems retained

- FFA room lifecycle and match rotation
- Player cells, mass, split/eject, food, viruses, death and respawn
- Camera smoothing, snapshot interpolation, canvas rendering and HUD
- Mini map, player coordinates, leaderboard and match records
- Chat, teams, clans, skins, Gold boosts and winner rewards
- Spectator mode, followed-player camera and replay capture
- Announcements, room administration and server ownership

## Added Safe Zone flow

Safe Zone is configured only through `app_settings.key = game_system`, under `value.rooms.<roomId>`, and only through the Owner-authorized `/admin/system` API. No new settings table is introduced. It is disabled by default, with zero damage, to preserve existing room behavior.

The game server derives a match-time-based circular zone, interpolates shrink phases, publishes the current and target geometry in live snapshots and replay frames, and applies mass drain outside the zone. The browser only renders the supplied geometry.

## Runtime settings

- `safeZoneEnabled`: enable or disable the zone
- `safeZoneStartDelaySeconds`: delay after match start
- `safeZoneShrinkIntervalSeconds`: duration of each shrink phase
- `safeZoneShrinkFactor`: radius multiplier per phase
- `safeZoneMinimumRadius`: minimum radius
- `safeZoneDamagePerSecond`: server-side mass drain outside the zone; zero is visual-only

## Limits of reference recovery

The deobfuscated browser client is not the original game server. It cannot establish original random placement, exact damage formulas, or multi-zone generation rules. This implementation deliberately uses one centered circle and exposes the geometry as an array so a future, independently verified multi-zone design can be added without changing the client contract.
