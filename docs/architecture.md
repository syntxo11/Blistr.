# How Blistr records a dose

[Overview](../README.md) · [Rendering](rendering.md) · [Verification](performance.md)

A tablet on the screen has two identities. One is its position on the current blister. The other is the record of a confirmation, which must survive a refill or a change to the layout.

## One tap, two views

1. [The gesture controller](../src/focus-pack.js) distinguishes a pocket press from a tilt or a horizontal swipe. It passes the selected medication, pack number and pocket index to the app.
2. [The app](../src/app.js) checks that the active pack still matches the gesture. It records a tear variant and resolves the pocket's stable identity via [pack-size.js](../src/engine/pack-size.js).
3. [The scheduling module](../src/medications/schedule.js) expands a local calendar day into occurrences. Past days use saved schedule revisions. An existing confirmation retains its original time and quantity after edits.
4. [The confirmation module](../src/medications/confirm.js) matches a press to an available occurrence. It can also receive an explicit occurrence from a reminder. A press with no scheduled match still appears in the activity history.
5. [Today and Calendar](../src/engine/doses.js) share a presentation layer. The collapsed list prioritizes a partially recorded dose, then the nearest pending occurrence.

### Why refill history matters

Suppose a two-pocket sample entry is scheduled for 10:30 and a second entry for 10:32. The user marks the last pocket at 10:30, opens the next pack, then marks another pocket at 10:32. Matching only by clock time would split the two confirmations across entries.

The event history preserves the first match across an immediate refill. The rule checks consecutive pack numbers, the same medication, an unfinished occurrence and a five-minute window. A regression test runs this exact case in [portfolio.test.mjs](../tests/portfolio.test.mjs). These rules describe record keeping. They do not determine what a person should take.

## Platform boundary

| Part | Responsibility |
| --- | --- |
| [SwiftUI host](../ios/App/App/App.swift) | Scene lifecycle, inactive-state cover and Capacitor view |
| [Haptics adapter](../src/platform/haptics.js) | Select a native impact or browser vibration when available |
| [Application controller](../src/app.js) | Navigation, forms, persistence, view updates and foreground reminders |
| [Storage access](../src/engine/profile.js) | Browser or web view local storage |
| [Backup format](../src/engine/backup.js) | Password-protected export, schema validation and restore |
| [Vault](../src/engine/vault.js) | Owned skins, favorites and committed openings |
| [Material Studio](../material-studio/src) | Authoring and preview with its own state and independent engine version |

The Xcode target embeds the contents of `dist/`. The demo site adds the interactive viewer and Material Studio under `_site/`. This keeps editing tools and the extra copy of the Studio artwork out of the phone bundle. The site uses relative asset paths and a service worker scoped to its own project path.

## Collection invariants

A drag can reverse before the 30% threshold. Beyond it, the same opening continues. Pulse advances in four taps. A pending draw is saved before the reward is exposed. The collection is local and can be reset by clearing storage. This mechanism provides continuity, not an anti-cheat guarantee.

Cosmetics are independent of dose confirmations. There is no payment flow, timed currency or reward for recording medication. The gallery exposes 38 skins. Older IDs have migration mappings to preserve saved selections.

## Privacy and release limits

- Use fictional data in the preview. Web storage is origin-scoped. Different sites on a shared hosting origin can have access to the same storage. A project path is not a security boundary.
- The active local profile is not encrypted by the app. A password protects the exported backup only. Deleting browser or app data can remove local records.
- There is no account service, cloud sync or background reminder scheduler. In-app alerts require an active, visible page. Never rely on this preview for medical reminders.
- Before a device release, verify data protection, native file export and import, notification permissions, time zone changes, accessibility and performance on real hardware. Test the inactive cover during lock, app switching and system permission prompts.
