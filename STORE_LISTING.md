# TaskBuddyLab — Chrome Web Store listing kit (By MRehan)

## Basics
- **Name:** TaskBuddyLab
- **Summary (≤132 chars):** New tab to-do list with tasks, reminders, bookmarks and shortcuts on cinematic wallpapers — synced across your Chrome devices.
- **Category:** Workflow & Planning
- **Language:** English
- **Publisher:** By MRehan — contact email: `therehanco@gmail.com`

## Description
TaskBuddyLab turns your new tab into a living homepage. Google search, clock and date, bookmarks bar and shortcuts stay right where you expect them — on a cinematic wallpaper — while thirty animated buddies live on your screen: walking, flying, cycling, dancing, chatting and celebrating, each one looking after one of your tasks.

• Three modes: Normal (clean new tab), Creative (cinematic + full cast), Dashboard (productivity view) — one shared task list
• Natural quick add: "Call mom tomorrow 5pm !high #family"
• Deadlines, priorities, categories, tags, rich notes, pinning, search, filters and bulk actions
• Reminders 60/30/10/3/1 minutes before and at the deadline — or your own schedule — with Complete and Snooze right in the notification
• Quiet hours, snooze, toolbar badge, deadline signs carried in by your buddies
• Thirty UI designs + thirty popup styles + a "Create your own" designer + thirty original cinematic wallpapers, per mode
• Thirty original characters with personalities you can rename and tune — or switch to quiet mode
• Synced across your Chrome devices through the user's own Chrome Sync, with automatic local backups. No account, no tracking, no AI service.

> The full, SEO-tuned store description and all store images live in `D:\Tool Builder\TaskBuddyLab Content\` (store-listing.txt).

## Permission justifications
| Permission | Justification |
|---|---|
| `storage`, `unlimitedStorage` | Stores the user's tasks, settings and layouts locally (unlimited so large lists, backups and uploaded backgrounds fit) and syncs them to the user's own Chrome Sync storage. Nothing is sent to the developer. |
| `alarms` | Checks task deadlines so reminders can fire when no TaskBuddyLab page is open. |
| `notifications` | Shows deadline reminders with Complete/Snooze buttons. |
| `bookmarks`, `favicon` | Powers the bookmarks bar: reads the user's bookmarks locally to display them with favicons. Nothing leaves the device. |
| `tabGroups` | Lets the bookmarks bar open bookmarks in a new tab group (user-initiated). |
| `chrome_url_overrides.newtab` | The product's main surface is the new tab page; users can switch back to Chrome's new tab in settings. |
| Optional `topSites` | Only if the user enables "most visited" shortcut tiles; read locally. |
| `search` | The new tab's search box hands the query to Chrome (`chrome.search.query`), which searches with the user's own default search engine. |

Remote code: **No.** All code is in the package.

## Privacy practices (dashboard answers)
- Data collected by the developer: **none** (nothing is transmitted to By MRehan).
- User content (tasks) is stored locally and in the user's own Chrome Sync storage; never sent to the developer, sold or transferred.
- Optional search suggestions send typed search text to Google only after the optional permission is granted on first search use.
- Privacy policy URL: host `pages/privacy.html` publicly and enter its URL: `[to be added]`.
- Certify: not sold to third parties; not used for unrelated purposes; not used for creditworthiness.

## Assets to prepare
- Icon 128×128: `assets/icons/icon128.png` (included)
- Screenshots 1280×800 (Normal, Creative and Dashboard recommended), promo tile 440×280, optional marquee 1400×560.

## Pre-submission checks
- [ ] Placeholders in `pages/about.html` and `pages/privacy.html` replaced
- [ ] `manifest.json` version bumped if re-uploading
- [ ] Load test shows no console errors on any mode
- [ ] ZIP has `manifest.json` at its root and excludes `dev/`
