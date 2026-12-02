(() => {
  const local = {
    get: (keys) => chrome.storage.local.get(keys),
    set: (items) => chrome.storage.local.set(items),
    remove: (keys) => chrome.storage.local.remove(keys)
  };
  const sync = {
    get: (keys) => chrome.storage.sync.get(keys),
    set: (items) => chrome.storage.sync.set(items),
    remove: (keys) => chrome.storage.sync.remove(keys)
  };

  async function loadAppState() {
    const { PROFILE_STORAGE_KEY, validateStoredProfiles } = globalThis.SnapFillerProfileData;
    const { SETTINGS_STORAGE_KEY, validateStoredSettings } = globalThis.SnapFillerSettingsData;
    const stored = await local.get([PROFILE_STORAGE_KEY, SETTINGS_STORAGE_KEY]);
    return {
      profiles: stored[PROFILE_STORAGE_KEY] === undefined
        ? Object.create(null)
        : validateStoredProfiles(stored[PROFILE_STORAGE_KEY]),
      settings: validateStoredSettings(stored[SETTINGS_STORAGE_KEY])
    };
  }

  async function saveAppState(profiles, settings) {
    const { PROFILE_STORAGE_KEY, validateStoredProfiles } = globalThis.SnapFillerProfileData;
    const { SETTINGS_STORAGE_KEY, validateStoredSettings } = globalThis.SnapFillerSettingsData;
    const validatedProfiles = validateStoredProfiles(profiles);
    const validatedSettings = validateStoredSettings(settings);
    await local.set({
      [PROFILE_STORAGE_KEY]: validatedProfiles,
      [SETTINGS_STORAGE_KEY]: validatedSettings
    });
    return { profiles: validatedProfiles, settings: validatedSettings };
  }

  async function saveSettings(settings) {
    const { SETTINGS_STORAGE_KEY, validateStoredSettings } = globalThis.SnapFillerSettingsData;
    const validatedSettings = validateStoredSettings(settings);
    await local.set({ [SETTINGS_STORAGE_KEY]: validatedSettings });
    return validatedSettings;
  }

  globalThis.SnapFillerStorage = { local, sync, loadAppState, saveAppState, saveSettings };
})();
