# Release notes

## Unreleased

- Split profile editing, profile data validation, settings validation, and UI storage access into focused modules.
- Move profile save, rename, delete, and import operations into a tested manager; keep the default profile correct after renames.
- Reject malformed stored profiles/settings without overwriting existing data.
- Harden `.xlsx` ZIP-entry bounds checks and imported profile keys.
- Limit imported files to 10 MiB and expanded `.xlsx` content to 50 MiB.
- Drop the redundant `activeTab` permission; all-site access remains required for page-wide autofill.
- Remove the unreferenced legacy popup editor.
