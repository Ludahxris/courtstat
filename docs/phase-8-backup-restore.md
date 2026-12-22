# Phase 8 — Backup and Restore (development branch)

Status: implemented in isolated GitHub branch; private-site deployment and browser acceptance testing still pending. Production main was not changed.

## Why this matters
CourtStat saves its detailed records inside the browser. Google Sheets receives a 25-column game summary, not every play, shot coordinate, goal or live-game Undo event. Therefore spreadsheet sync does not replace a full backup.

## What Phase 8 adds
- Settings > Backup & Restore > Download Backup creates a JSON file on the device.
- Backup copies eight existing CourtStat localStorage entries: player, game log, live game, Undo stack, goals, Sheets configuration, sync log and synced game IDs.
- Backup and restore do not contact Google Sheets. The downloaded file may contain a player name and Apps Script URL; keep it private.
- Restore loads a JSON file, validates the format and important record shapes, previews the player name / saved-game count / time, and requires a second confirmation before replacing existing local data.
- Restore replaces local data *on the current website origin* and reloads the application. Because the private site and production have different origins, they normally have different browser data.

## Visual data flow
```text
CourtStat browser storage
   | player / games / live / undo / goals / Sheets config / sync state
   v
Snapshot (copy existing JSON values)
   v
Download .json file  ---> store securely outside the browser

Choose .json file
   v
Validate file ---> Preview player, games and date
   v
Explicit restore confirmation
   v
Replace only local browser records ---> reload CourtStat
```

## What we deliberately did not change
No modification to game scoring, saved plays, shot charts, goal tracking, Google Apps Script endpoint, synchronization rules, production index, or production service worker. A backup file does not back up the remote Google Sheet itself.

## Why store original JSON text?
Existing localStorage entries contain structured objects and arrays converted into text. We copy their exact saved text so fields such as shot coordinates survive even if the feature that wrote them changes later.

## What to test before approval
1. In a new private test browser, enter a fictional player and a made three with a shot location.
2. Save a game, set a goal, and download a backup.
3. Change or clear *only the fictional test data*; restore the backup; verify player, old game, shot map, goal and current-game counters.
4. Repeat with a game in progress and verify Undo after reload.
5. Try an invalid file and confirm nothing changes.
6. Verify the Google Sheets configuration stays intact, but no sync request is sent by restore.
7. Repeat on a phone-size screen and offline.
8. Verify the production URL continues to run the original release unchanged.

## Beginner exercise
Open `backup-restore.js` in your development branch. Find `const KEYS`. These are the browser-storage addresses included in each backup. Find `validate(data)`: this checks the file before restore. Find `confirm(...)`: this is the safety gate before overwriting local records.

**Key terminology**: JSON = structured text; localStorage = data stored by a website in one browser; schema = what fields and types a record should contain; branch = separate track for developing changes; pull request = review before joining branches.

## Release rules
- Change branch: `phase-8-backup-restore`.
- Never merge to `main` before explicit owner approval.
- Do not mistake a GitHub branch or pull-request preview for deployment to the separate ChatGPT private testing URL.
- After private-site tests pass, record results and update the learning library with the finished Phase 8 lab.
