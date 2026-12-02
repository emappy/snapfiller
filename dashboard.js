const {
  PROFILE_STORAGE_KEY,
  PROFILE_FIELD_TYPES,
  displayProfileValue,
  parseProfileValue,
  normalizeProfileFieldType,
  getProfileEditorFields
} = globalThis.SnapFillerProfileData;
const {
  SETTINGS_STORAGE_KEY,
  DEFAULT_RANDOM_DATA_SETTINGS,
  BACKUP_FORMAT,
  BACKUP_VERSION,
  defaultSettings,
  validateRandomDataSettings,
  validateBackup
} = globalThis.SnapFillerSettingsData;
const ICON_PATHS = Object.freeze({
  edit: "M11.5 2.5l2 2L6 12 3 13l1-3 7.5-7.5zM9.8 4.2l2 2",
  delete: "M3 4.5h10M6 4.5V3h4v1.5m2 0 .6 9H3.4l.6-9m2.5 2v4.5m3-4.5v4.5",
  check: "M3 8.5 6.5 12 13 4",
  grip: "M5 3.5h.01M5 8h.01M5 12.5h.01M10 3.5h.01M10 8h.01M10 12.5h.01"
});
const statusElement = document.getElementById("status");
const profileSelect = document.getElementById("profileSelect");
const profileNameInput = document.getElementById("profileName");
const profileFields = document.getElementById("profileFields");
const defaultProfileSelect = document.getElementById("defaultProfile");
const mappingsContainer = document.getElementById("mappings");

let profiles = Object.create(null);
let settings = {};
let pendingCapture = null;

function setStatus(message) {
  statusElement.textContent = message;
}

function createIconButton(label, path, className = "") {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `icon-button ${className}`.trim();
  button.setAttribute("aria-label", label);
  button.title = label;

  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 16 16");
  icon.setAttribute("aria-hidden", "true");
  const iconPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
  iconPath.setAttribute("d", path);
  iconPath.setAttribute("fill", "none");
  iconPath.setAttribute("stroke", "currentColor");
  iconPath.setAttribute("stroke-linecap", "round");
  iconPath.setAttribute("stroke-linejoin", "round");
  iconPath.setAttribute("stroke-width", "1.3");
  icon.appendChild(iconPath);
  button.appendChild(icon);
  return button;
}

function showView(name) {
  const viewName = name === "dashboard" || name === "profiles" ? "custom" : name;
  const view = document.querySelector(`[data-view="${CSS.escape(viewName)}"].view`);
  const selectedView = view ? viewName : "custom";

  document.querySelectorAll(".view").forEach((section) => {
    section.hidden = section.dataset.view !== selectedView;
  });
  document.querySelectorAll("nav [data-view]").forEach((button) => {
    if (button.dataset.view === selectedView) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
}

function navigateToView(name) {
  location.hash = name;
  showView(name);
}

const profileEditor = globalThis.SnapFillerProfileEditor.createProfileEditor({
  profileFields,
  createIconButton,
  iconPaths: ICON_PATHS,
  fieldTypes: PROFILE_FIELD_TYPES,
  setStatus,
  displayProfileValue,
  parseProfileValue,
  normalizeProfileFieldType,
  getProfileEditorFields,
  getPendingCapture: () => pendingCapture
});
const {
  addProfileField,
  renderProfileFields,
  collectProfileEditor
} = profileEditor;

async function loadStoredState() {
  const state = await SnapFillerStorage.loadAppState();
  profiles = state.profiles;
  settings = state.settings;
}

function renderProfileSelectors(selectedName) {
  const names = Object.keys(profiles).sort();
  for (const select of [profileSelect, defaultProfileSelect]) {
    const selected = select === profileSelect
      ? selectedName !== undefined
        ? selectedName
        : profileSelect.value || settings.selectedProfile || settings.defaultProfile || ""
      : settings.defaultProfile || "";
    select.replaceChildren();
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = select === profileSelect ? "Choose a profile" : "No default profile";
    select.appendChild(placeholder);

    names.forEach((name) => {
      const option = document.createElement("option");
      option.value = name;
      option.textContent = name;
      select.appendChild(option);
    });
    select.value = selected;
  }

  document.getElementById("deleteProfile").disabled = !profileSelect.value;
}

function renderSavedProfiles() {
  const container = document.getElementById("savedProfiles");
  container.replaceChildren();
  const names = Object.keys(profiles).sort((a, b) => a.localeCompare(b));
  if (!names.length) {
    const emptyState = document.createElement("p");
    emptyState.className = "empty-state";
    emptyState.textContent = "No profiles yet. Add a profile or import data to get started.";
    container.appendChild(emptyState);
    return;
  }

  names.forEach((name) => {
    const card = document.createElement("article");
    card.className = "profile-card";
    const details = document.createElement("div");
    const title = document.createElement("h3");
    title.textContent = name;
    if (settings.defaultProfile === name) {
      const badge = document.createElement("span");
      badge.className = "field-type-badge";
      badge.textContent = "Default";
      title.appendChild(badge);
    }
    details.append(title);

    const actions = document.createElement("div");
    actions.className = "profile-card-actions";
    const editButton = createIconButton(`Edit ${name}`, ICON_PATHS.edit);
    editButton.addEventListener("click", () => beginProfileEdit(name));
    const deleteButton = createIconButton(`Delete ${name}`, ICON_PATHS.delete, "danger");
    deleteButton.addEventListener("click", () => deleteProfileByName(name));
    actions.append(editButton, deleteButton);
    card.append(details, actions);
    container.appendChild(card);
  });
}

function showProfileEditor(name, profile = {}, selectedProfileName = name) {
  document.getElementById("savedProfilesPanel").hidden = true;
  document.getElementById("profileEditor").hidden = false;
  document.getElementById("profileEditorHeading").textContent =
    selectedProfileName ? "Edit Profile" : "Add New Profile";
  profileNameInput.value = name || "";
  profileSelect.value = selectedProfileName || "";
  renderProfileFields(profile);
  const hasSavedProfile = Boolean(selectedProfileName && profiles[selectedProfileName]);
  document.getElementById("deleteProfile").disabled = !hasSavedProfile;
  document.getElementById("deleteProfile").hidden = !hasSavedProfile;
}

function beginProfileEdit(name) {
  if (!profiles[name]) return;
  showProfileEditor(name, profiles[name]);
}

function beginNewProfile(name) {
  showProfileEditor(name, {}, "");
  const field = addProfileField({ name: "", type: "text", value: "", editing: true });
  field.querySelector('input[aria-label="Field name"]').focus();
}

function returnToProfileList() {
  document.getElementById("profileEditor").hidden = true;
  document.getElementById("savedProfilesPanel").hidden = false;
  profileSelect.value = "";
  profileNameInput.value = "";
  renderProfileFields();
}

function renderSettings() {
  defaultProfileSelect.value = settings.defaultProfile || "";
  document.getElementById("skipNonEmpty").checked = settings.skipNonEmpty === true;
  const randomData = { ...DEFAULT_RANDOM_DATA_SETTINGS, ...(settings.randomData || {}) };
  document.getElementById("unitCountMin").value = randomData.unitCountMin;
  document.getElementById("unitCountMax").value = randomData.unitCountMax;
  document.getElementById("propertyValueMin").value = formatInteger(randomData.estimatedValueMin);
  document.getElementById("propertyValueMax").value = formatInteger(randomData.estimatedValueMax);
  document.getElementById("clearAllData").checked = false;
  mappingsContainer.replaceChildren();
  (settings.fieldMappings || []).forEach((mapping) =>
    addMappingRow(mapping.fieldLabel, mapping.profileKey)
  );
}

function formatInteger(value) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
}

function parseIntegerInput(input, label) {
  const rawValue = input.value.trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(rawValue)) {
    throw new Error(`${label} must be a non-negative whole number.`);
  }
  const value = Number(rawValue.replace(/,/g, ""));
  if (!Number.isSafeInteger(value)) {
    throw new Error(`${label} must be a safe whole number.`);
  }
  return value;
}

function formatIntegerInput(input) {
  const rawValue = input.value.trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(rawValue)) return;
  const value = Number(rawValue.replace(/,/g, ""));
  if (Number.isSafeInteger(value)) input.value = formatInteger(value);
}

for (const id of ["propertyValueMin", "propertyValueMax"]) {
  document.getElementById(id).addEventListener("blur", (event) => {
    formatIntegerInput(event.currentTarget);
  });
}

function addMappingRow(fieldLabel = "", profileKey = "") {
  const row = document.createElement("div");
  row.className = "field-row mapping-row";

  const labelInput = document.createElement("input");
  labelInput.type = "text";
  labelInput.value = fieldLabel;
  labelInput.placeholder = "Form field label";
  labelInput.setAttribute("aria-label", "Form field label to map");

  const keyInput = document.createElement("input");
  keyInput.type = "text";
  keyInput.value = profileKey;
  keyInput.placeholder = "Profile key";
  keyInput.setAttribute("aria-label", "Profile key to use");

  const arrow = document.createElement("span");
  arrow.className = "mapping-arrow";
  arrow.setAttribute("aria-hidden", "true");
  arrow.textContent = "→";

  const removeButton = createIconButton("Remove field mapping", ICON_PATHS.delete);
  removeButton.addEventListener("click", () => row.remove());

  row.append(labelInput, arrow, keyInput, removeButton);
  mappingsContainer.appendChild(row);
}

async function refreshApp() {
  await loadStoredState();
  renderProfileSelectors();
  renderSavedProfiles();
  renderSettings();
}

function clearProfileEditor() {
  profileSelect.value = "";
  profileNameInput.value = "";
  renderProfileFields();
  document.getElementById("deleteProfile").disabled = true;
  document.getElementById("deleteProfile").hidden = true;
  document.getElementById("profileEditor").hidden = true;
  document.getElementById("savedProfilesPanel").hidden = false;
}

function promptForCapturedProfile(capture) {
  pendingCapture = capture;
  profileSelect.value = "";
  profileNameInput.value = "";
  document.getElementById("deleteProfile").disabled = true;
  document.getElementById("deleteProfile").hidden = true;
  document.getElementById("capturedFieldSummary").textContent =
    `Captured ${capture.fields.length} fields from ${safeHostname(capture.url)}.`;
  const dialog = document.getElementById("captureProfileDialog");
  if (!dialog.open) dialog.showModal();
  const nameInput = document.getElementById("captureProfileName");
  nameInput.value = "";
  nameInput.focus();
  setStatus("Name the captured form profile.");
}

function safeHostname(url) {
  try {
    return new URL(url || location.href).hostname || "the current page";
  } catch {
    return "the current page";
  }
}

async function openPendingCapture() {
  const stored = await SnapFillerStorage.local.get("snapFillerPendingFormCapture");
  const capture = stored.snapFillerPendingFormCapture;
  if (!capture?.fields?.length) return;
  await SnapFillerStorage.local.remove("snapFillerPendingFormCapture");
  promptForCapturedProfile(capture);
}

document.querySelectorAll("[data-view]:not(.view), [data-navigate]").forEach((control) => {
  control.addEventListener("click", (event) => {
    if (control.tagName === "A") event.preventDefault();
    navigateToView(control.dataset.view || control.dataset.navigate);
  });
});

window.addEventListener("hashchange", () => {
  showView(location.hash.slice(1));
});

profileSelect.addEventListener("change", async () => {
  try {
    const name = profileSelect.value;
    if (name && profiles[name]) beginProfileEdit(name);

    settings.selectedProfile = name;
    settings = await SnapFillerStorage.saveSettings(settings);
  } catch (error) {
    setStatus(error.message || "Could not select the profile.");
  }
});

document.getElementById("newProfile").addEventListener("click", () => {
  const name = window.prompt("Enter a name for the new profile:");
  if (name === null) return;
  const trimmedName = name.trim();
  if (!trimmedName) {
    setStatus("Enter a profile name to continue.");
    return;
  }
  pendingCapture = null;
  beginNewProfile(trimmedName);
  setStatus("Add fields and values, then save the profile.");
});

document.getElementById("addProfileField").addEventListener("click", () => {
  const row = addProfileField({ name: "", type: "text", value: "", editing: true });
  row.querySelector('input[aria-label="Field name"]')?.focus();
});

document.getElementById("cancelProfileEdit").addEventListener("click", () => {
  pendingCapture = null;
  returnToProfileList();
});

document.getElementById("saveProfile").addEventListener("click", async () => {
  try {
    const name = profileNameInput.value.trim();
    if (!name) throw new Error("Enter a profile name.");
    const profileData = collectProfileEditor();
    const selectedName = profileSelect.value;
    const hasNameConflict = Object.prototype.hasOwnProperty.call(profiles, name)
      && name !== selectedName;
    const createCopy = hasNameConflict
      && !window.confirm(`A profile named "${name}" already exists. Choose OK to overwrite it, or Cancel to save a new copy.`);
    const result = SnapFillerProfileManager.saveProfile({
      profiles,
      settings,
      name,
      selectedName,
      profileData,
      pendingCapture,
      createCopy
    });
    await SnapFillerStorage.saveAppState(result.profiles, result.settings);
    profiles = result.profiles;
    settings = result.settings;
    const targetName = result.targetName;
    if (pendingCapture) {
      pendingCapture = null;
      await SnapFillerStorage.local.remove("snapFillerPendingFormCapture");
      document.getElementById("captureProfileDialog").close();
    }
    profileNameInput.value = targetName;
    document.getElementById("captureProfileName").value = "";
    renderProfileSelectors(targetName);
    renderSavedProfiles();
    renderSettings();
    returnToProfileList();
    setStatus(`Saved profile "${targetName}".`);
  } catch (error) {
    setStatus(error.message || "Could not save profile.");
  }
});

async function deleteProfileByName(name) {
  if (!name || !profiles[name] || !window.confirm(`Delete the profile "${name}"?`)) return;
  try {
    const result = SnapFillerProfileManager.deleteProfile(profiles, settings, name);
    if (!result) return;
    await SnapFillerStorage.saveAppState(result.profiles, result.settings);
    profiles = result.profiles;
    settings = result.settings;
    clearProfileEditor();
    renderProfileSelectors();
    renderSavedProfiles();
    renderSettings();
    setStatus(`Deleted profile "${name}".`);
  } catch (error) {
    setStatus(error.message || "Could not delete the profile.");
  }
}

document.getElementById("deleteProfile").addEventListener("click", () => {
  deleteProfileByName(profileSelect.value);
});

document.getElementById("saveCapturedProfile").addEventListener("click", () => {
  const name = document.getElementById("captureProfileName").value.trim();
  if (!name) {
    setStatus("Enter a profile name.");
    document.getElementById("captureProfileName").focus();
    return;
  }
  const capture = pendingCapture;
  if (!capture?.fields?.length) {
    setStatus("The captured form is no longer available.");
    return;
  }
  showProfileEditor(name, { fields: capture.fields, values: capture.values || {} }, "");
  pendingCapture = capture;
  document.getElementById("captureProfileDialog").close();
  document.getElementById("saveProfile").click();
});

document.getElementById("cancelCaptureProfile").addEventListener("click", async () => {
  pendingCapture = null;
  document.getElementById("captureProfileDialog").close();
  renderProfileFields();
  setStatus("Form profile capture cancelled.");
});

document.getElementById("captureProfileDialog").addEventListener("cancel", () => {
  pendingCapture = null;
  renderProfileFields();
});

document.getElementById("addMapping").addEventListener("click", () => {
  addMappingRow();
  mappingsContainer.lastElementChild?.querySelector("input")?.focus();
});

document.getElementById("saveSettings").addEventListener("click", async () => {
  try {
    const mappings = [];
    const rows = Array.from(mappingsContainer.querySelectorAll(".mapping-row"));
    for (const row of rows) {
      const [labelInput, keyInput] = row.querySelectorAll("input");
      const fieldLabel = labelInput.value.trim();
      const profileKey = keyInput.value.trim();
      if (!fieldLabel && !profileKey) continue;
      if (!fieldLabel || !profileKey) {
        setStatus("Complete both sides of each field mapping.");
        return;
      }
      mappings.push({ fieldLabel, profileKey });
    }

    settings.defaultProfile = defaultProfileSelect.value;
    settings.skipNonEmpty = document.getElementById("skipNonEmpty").checked;
    settings.fieldMappings = mappings;
    settings.randomData = validateRandomDataSettings({
      unitCountMin: document.getElementById("unitCountMin").valueAsNumber,
      unitCountMax: document.getElementById("unitCountMax").valueAsNumber,
      estimatedValueMin: parseIntegerInput(
        document.getElementById("propertyValueMin"),
        "Minimum estimated value"
      ),
      estimatedValueMax: parseIntegerInput(
        document.getElementById("propertyValueMax"),
        "Maximum estimated value"
      )
    });
    settings = await SnapFillerStorage.saveSettings(settings);
    setStatus("Settings saved.");
  } catch (error) {
    setStatus(error.message || "Could not save settings.");
  }
});

document.getElementById("exportBackup").addEventListener("click", async () => {
  try {
    const [localData, syncData] = await Promise.all([
      SnapFillerStorage.local.get([
        PROFILE_STORAGE_KEY,
        SETTINGS_STORAGE_KEY,
        "snapFillerDummyData"
      ]),
      SnapFillerStorage.sync.get("snapFillerValues")
    ]);
    const backup = {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      profiles: localData[PROFILE_STORAGE_KEY] || {},
      settings: {
        ...defaultSettings(),
        ...(localData[SETTINGS_STORAGE_KEY] || {}),
        randomData: validateRandomDataSettings(localData[SETTINGS_STORAGE_KEY]?.randomData)
      },
      dummyData: localData.snapFillerDummyData || {},
      values: syncData.snapFillerValues || {}
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = `SnapFiller-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
    setStatus("Backup exported.");
  } catch (error) {
    setStatus(error.message || "Could not export a backup.");
  }
});

document.getElementById("chooseBackup").addEventListener("click", () => {
  document.getElementById("backupFile").click();
});

document.getElementById("backupFile").addEventListener("change", async (event) => {
  try {
    const fileInput = event.currentTarget;
    const file = fileInput.files[0];
    if (!file) return;
    fileInput.value = "";
    let parsedBackup;
    try {
      parsedBackup = JSON.parse(await file.text());
    } catch {
      throw new Error("The selected file is not valid JSON.");
    }
    const backup = validateBackup(parsedBackup);
    if (!window.confirm("Restore this backup? It will replace your current profiles, settings, and reusable dummy data.")) {
      setStatus("Backup restore cancelled.");
      return;
    }

    await SnapFillerStorage.local.set({
      [PROFILE_STORAGE_KEY]: backup.profiles,
      [SETTINGS_STORAGE_KEY]: backup.settings,
      snapFillerDummyData: backup.dummyData
    });
    try {
      await SnapFillerStorage.sync.set({ snapFillerValues: backup.values });
    } catch (error) {
      await refreshApp();
      throw new Error(`Profiles, settings, and dummy data were restored, but the synced value cache could not be restored: ${error.message}`);
    }
    profileSelect.value = "";
    await refreshApp();
    setStatus("Backup restored.");
  } catch (error) {
    setStatus(error.message || "Could not restore the backup.");
  }
});

document.getElementById("resetSettings").addEventListener("click", async () => {
  const clearAllData = document.getElementById("clearAllData").checked;
  const confirmation = clearAllData
    ? "Reset settings and permanently clear all saved profiles, custom values, and reusable data?"
    : "Reset settings to defaults? Saved profiles and reusable data will be kept.";
  if (!window.confirm(confirmation)) return;

  try {
    let syncRemovalError = null;
    if (clearAllData) {
      await SnapFillerStorage.local.remove([
        PROFILE_STORAGE_KEY,
        SETTINGS_STORAGE_KEY,
        "snapFillerDummyData",
        "snapFillerDraft",
        "snapFillerPendingFormCapture",
        "snapFillerLastTargetTabId",
        "pemsProfiles",
        "pemsSettings",
        "pemsDummyData",
        "pemsDraft",
        "pemsPendingFormCapture",
        "pemsLastTargetTabId"
      ]);
      try {
        await SnapFillerStorage.sync.remove(["snapFillerValues", "pemsValues"]);
      } catch (error) {
        syncRemovalError = error;
      }
    }

    await SnapFillerStorage.saveSettings(defaultSettings());
    profileSelect.value = "";
    document.getElementById("clearAllData").checked = false;
    await refreshApp();
    setStatus(syncRemovalError
      ? `Settings and local data were reset, but the synced value cache could not be cleared: ${syncRemovalError.message}`
      : clearAllData
        ? "Settings reset and all saved data cleared."
        : "Settings reset. Saved profiles and reusable data were kept.");
  } catch (error) {
    setStatus(error.message || "Could not reset settings.");
  }
});

document.getElementById("importProfiles").addEventListener("click", async () => {
  try {
    const file = document.getElementById("importFile").files[0];
    const importedProfiles = await SnapFillerImporters.importFile(file);
    const replaceExisting = document.getElementById("replaceProfiles").checked;
    const result = SnapFillerProfileManager.importProfiles(
      profiles,
      settings,
      importedProfiles,
      replaceExisting
    );
    await SnapFillerStorage.saveAppState(result.profiles, result.settings);
    profiles = result.profiles;
    settings = result.settings;
    renderProfileSelectors();
    renderSavedProfiles();
    renderSettings();
    const conflictMessage = result.conflicts.length && !replaceExisting
      ? ` Skipped ${result.skippedCount} existing profile${result.skippedCount === 1 ? "" : "s"}.`
      : "";
    setStatus(`Imported ${result.importedCount} profile${result.importedCount === 1 ? "" : "s"}.${conflictMessage}`);
  } catch (error) {
    setStatus(error.message || "Could not import profiles.");
  }
});

async function loadAboutVersion() {
  const response = await fetch(chrome.runtime.getURL("manifest.json"));
  if (!response.ok) throw new Error("Could not read extension version.");
  const manifest = await response.json();
  document.getElementById("version").textContent = manifest.version;
}

async function initialize() {
  const query = new URLSearchParams(location.search);
  if (query.has("notice")) setStatus(query.get("notice"));
  await refreshApp();
  showView(location.hash.slice(1) || "custom");
  await openPendingCapture();
  await loadAboutVersion();
}

initialize().catch((error) => {
  setStatus(error.message || "Could not initialize SnapFiller.");
});
