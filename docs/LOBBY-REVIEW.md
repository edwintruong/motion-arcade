# Lobby implementation review

Baseline: `e9c3cccdd206a405122f234dd6baf7e93c5e2788`.
Scope: GitHub #10–#17. Existing audio changes are excluded.

## Standards

Independent review found no documented-standard violations. Two judgment calls
were addressed: rematch reset logic is centralized in `resetGame`, and personal
pairing code length/classification is shared. Targeted re-review found no remaining
actionable findings.

## Spec

Independent review found and verified fixes for:

- Duplicate controller token occupying both seats.
- Disconnected guest computer never expiring and releasing its place.
- Opponent/character information hidden in managed lobbies.

Additional regression checks cover explicit leave before changing rooms, preserving
computer identity when replacing a phone, and retaining the phone's own sensitivity
and handedness when pairing to a computer.

Outstanding: #16 requires the original uploaded bank QR image. Its file is not
available in the workspace. The support modal exposes account details and copy,
and accurately reports the missing image; original-image display/download remain
pending. #17 therefore remains open for final support-asset acceptance. Physical
Android/iPhone sensor acceptance remains #9.

## Validation

- Full unit/protocol suite passed 104 tests before final review fixes.
- Final affected server suites passed 34 tests, including new expiry, duplicate-token,
  isolation and replacement-phone regressions. The suite now contains 108 tests.
- Full browser suite: 35 passed, two assertions still expected old P1/P2 display names.
  Those tests now use explicit guest names; all 11 cases in affected session, online
  and directory suites subsequently passed.
- Directory suite then passed all four cases, including explicit leave; the help
  skip/reload case was rerun after making persistence synchronous.
- Two-screen pairing was rerun with stored left-handed / sensitivity preferences.
- Typecheck passes. E2E global setup builds production before testing.
- Chromium and WebKit browser simulations are not physical-device acceptance.

Final review status: Standards 0 unresolved; Spec 1 unresolved external asset (#16).
