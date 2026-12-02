# SnapFiller

**Capture Once. Fill Anywhere.**

SnapFiller is a Manifest V3 extension for Chrome and Microsoft Edge. It captures reusable form profiles and can fill supported fields with fresh, realistic test data.

## Features

- Left-click the toolbar icon to generate new dummy data and fill the active page.
- Use **Custom** to manage profiles, create autofill templates, and open **Import Data**.
- Import profiles and records from JSON, CSV, or Excel in the Import Data page.
- Limit imports to 10 MiB per file and expanded XLSX data to 50 MiB.
- Use **Settings** for autofill behavior, random data ranges, the dummy data library, backup/restore, and reset controls.
- Right-click the icon to open Custom, import data, configure settings, or view About.
- Right-click a form control and hover over **SnapFiller** to choose **Auto Fill**, **Capture**, or a saved profile. **Capture** opens Custom to name and save the current form as a profile.
- Manage saved profiles from a dedicated list; add or edit typed fields, reorder them, and confirm before deleting.
- Capture fields with labels, names, IDs, placeholders, selectors, types, current/default values, options, selection state, order, and grouping.
- Supports text, password, email, phone, number, date, textarea, select, multi-select, radio, checkbox, and common ARIA/Angular/React/Vue custom controls.
- Import JSON, CSV, and `.xlsx` profile data.
- Keep reusable dummy-data sets separate from form profiles.
- Back up and restore profiles, settings, and reusable data; reset settings without deleting data, or optionally clear all saved data.

## Install for development

1. Open `chrome://extensions` in Chrome or `edge://extensions` in Microsoft Edge.
2. Enable **Developer mode**.
3. Choose **Load unpacked** and select this project folder.
4. Open a supported form, then click the SnapFiller toolbar icon to fill it.
5. Right-click the toolbar icon to capture a form or open Custom. Right-click a form control, hover over **SnapFiller**, then choose **Auto Fill**, **Capture**, or a saved profile.

SnapFiller requests access to all sites so its page context menu can detect editable controls, native selects, and custom dropdowns. Automatic draft snapshots remain restricted to the configured QA portal; page values are otherwise read only when a user invokes capture or fill.

## Project structure

```text
manifest.json             Extension metadata, permissions, and scripts
background.js             Toolbar actions, context menu, storage migration
content.js                Form discovery, capture, and profile/generated filling
data-generator.js         Fresh field-aware dummy-data generation
dashboard.html/css        Custom, import, settings, and About application UI
dashboard.js              Application navigation and page orchestration
profile-editor.js          Profile field editing and reordering UI
profile-data.js            Profile normalization and validation
profile-management.js      Profile save, delete, rename, and import operations
settings-data.js           Settings defaults, range rules, and backup validation
storage.js                 Chrome storage access for the extension UI
dummy-data.html/js/css     Reusable dummy-data library opened from Settings
importers.js              JSON, CSV, and XLSX import support
icons/                    SnapFiller toolbar and UI icons
tests/                    Node.js tests for data validation and context menus
CHANGELOG.md              Unreleased project changes
```

## Tests

Run the built-in Node.js tests with `node --test` (Node.js 18 or newer).

## License

SnapFiller is licensed under the MIT License. See [LICENSE](./LICENSE).

## Storage

Profiles, settings, drafts, pending captures, and dummy-data sets use the `snapFiller*` keys in `chrome.storage.local`. The compatibility value cache uses `snapFillerValues` in `chrome.storage.sync`. On extension update/startup, existing data is migrated to the renamed keys without replacing already-present SnapFiller data.
