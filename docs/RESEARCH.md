# Agarz.com — Public Research Notes

**Research date:** 2026-12-25  
**Scope:** Publicly accessible website pages, public how-to-play content, public videos and open-source multiplayer architecture references.

## Verified from the public website

The public English landing page exposes:
- Hall of Fame, Best Players, Best Clans, Last Records
- How to play and Last Updates
- Name and Premium search
- Premium buy/sell, Buy Premium, Record Trading
- Support, Discord and Twitch links
- Player name, skin, team and skin browsing inputs
- Play, Observer and Replay actions
- Settings and Others sections
- In-game chat, emoji picker, audience selectors for Everyone / Team / Clan, shout and report controls
- Chat commands for room navigation and Gold-related actions

The public Turkish how-to-play page documents:
- Mouse movement
- Eating food and smaller players; avoiding larger players
- Space to split
- W to eject one food; hold E for continuous ejection
- Green objects/farming
- Gold accrual after score 1000
- A spends 10 Gold for 50 score; S spends 100 Gold for 250 score
- Timed round winner determined by highest score
- Registered accounts can accumulate Gold, save private names and upload private skins
- Team chat uses `-t`; clan chat uses `-c`
- Premium is associated with earning more Gold

The English landing page additionally lists Z/X macro keys and observer controls 1/Q/2. The Turkish home page lists W/E/R eject controls, A/S Gold spending, 1/Q/2 observer controls, Z/X macros and T auto-move. These differences may reflect language/page/version differences and must be verified in hands-on gameplay before implementation.

## Public video observations

A public 2024 tournament-system video describes local display preferences such as showing/hiding skins, names and scores, changing own name color and outline thickness, and transparency mode. This is evidence of a community tool/video feature, not proof that these controls are built into the official game.

## Not publicly verified

The following cannot be established from public page text alone:
- Actual game server protocol, tick rate, room capacity and region topology
- Internal database schema and account authentication implementation
- Full market transaction rules and payment provider integration
- Admin panel routes, role hierarchy and privileged APIs
- Exact collision thresholds, virus behavior and merge timers
- Full mobile interaction behavior
- Whether every menu item is currently active

Do not probe private endpoints, bypass authentication, or attempt to access hidden admin functionality. Only public and authorized interfaces are in scope.

## Sources

- https://agarz.com/
- https://agarz.com/en
- https://agarz.com/tr/howtoplay
- https://agarz.com/en/howtoplay
- https://www.youtube.com/watch?v=mUHR4LEuKOI
- https://github.com/i-radwan/agar.io (public architecture notes for an independent Agar.io-style implementation)

## Implementation consequence

Build the familiar cell-game fundamentals independently, then add separately scoped modules for rooms, timed rounds, Gold, private skins/names, clans, chat, records, replay and moderation. Do not reproduce AgarZ logos, proprietary artwork, private source code or protected assets.
