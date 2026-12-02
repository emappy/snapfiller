(() => {
  const { isRecord, validateStoredProfiles } = globalThis.SnapFillerProfileData;
  const SETTINGS_STORAGE_KEY = "snapFillerSettings";
  const DEFAULT_RANDOM_DATA_SETTINGS = Object.freeze({
    unitCountMin: 12,
    unitCountMax: 72,
    estimatedValueMin: 8500000,
    estimatedValueMax: 42000000
  });
  const BACKUP_FORMAT = "snapfiller-backup";
  const BACKUP_VERSION = 1;
  const DEFAULT_LOCAL_SETTINGS = Object.freeze({
    defaultProfile: "",
    selectedProfile: "",
    skipNonEmpty: false,
    fieldMappings: [],
    randomData: DEFAULT_RANDOM_DATA_SETTINGS
  });

  function defaultSettings() {
    return {
      ...DEFAULT_LOCAL_SETTINGS,
      fieldMappings: [],
      randomData: { ...DEFAULT_RANDOM_DATA_SETTINGS }
    };
  }

  function validateRandomDataSettings(randomData = {}) {
    if (!randomData || typeof randomData !== "object" || Array.isArray(randomData)) {
      throw new Error("Random data settings must be an object.");
    }
    const result = { ...DEFAULT_RANDOM_DATA_SETTINGS, ...randomData };
    for (const key of Object.keys(DEFAULT_RANDOM_DATA_SETTINGS)) {
      if (!Number.isSafeInteger(result[key]) || result[key] < 0) {
        throw new Error("Random data ranges must contain non-negative whole numbers.");
      }
    }
    if (result.unitCountMin > result.unitCountMax) {
      throw new Error("Minimum units cannot be greater than maximum units.");
    }
    if (result.estimatedValueMin > result.estimatedValueMax) {
      throw new Error("Minimum estimated value cannot be greater than maximum estimated value.");
    }
    return result;
  }

  function validateStoredSettings(value) {
    if (value === undefined) return defaultSettings();
    if (!isRecord(value)) {
      throw new Error("Saved settings have an invalid format. Stored data was preserved.");
    }
    if (value.fieldMappings !== undefined
        && (!Array.isArray(value.fieldMappings)
          || value.fieldMappings.some((mapping) =>
            !isRecord(mapping)
            || typeof mapping.fieldLabel !== "string"
            || typeof mapping.profileKey !== "string"))) {
      throw new Error("Saved field mappings are invalid. Stored settings were preserved.");
    }
    if (value.skipNonEmpty !== undefined && typeof value.skipNonEmpty !== "boolean") {
      throw new Error("Saved autofill settings are invalid. Stored settings were preserved.");
    }
    for (const key of ["defaultProfile", "selectedProfile"]) {
      if (value[key] !== undefined && typeof value[key] !== "string") {
        throw new Error("Saved profile selection is invalid. Stored settings were preserved.");
      }
    }
    return {
      ...value,
      fieldMappings: value.fieldMappings || [],
      randomData: validateRandomDataSettings(
        value.randomData === undefined ? DEFAULT_RANDOM_DATA_SETTINGS : value.randomData
      )
    };
  }

  function validateBackup(backup) {
    if (!isRecord(backup) || backup.format !== BACKUP_FORMAT || backup.version !== BACKUP_VERSION) {
      throw new Error("This is not a supported SnapFiller backup.");
    }
    if (!isRecord(backup.profiles) || !isRecord(backup.settings)) {
      throw new Error("The backup must contain profiles and settings.");
    }
    if (backup.dummyData !== undefined && !isRecord(backup.dummyData)) {
      throw new Error("The backup contains invalid dummy data.");
    }
    if (backup.values !== undefined && !isRecord(backup.values)) {
      throw new Error("The backup contains invalid custom values.");
    }

    const profiles = validateStoredProfiles(backup.profiles);
    const settings = validateStoredSettings(backup.settings);
    if (settings.defaultProfile && !profiles[settings.defaultProfile]) {
      settings.defaultProfile = "";
    }
    if (settings.selectedProfile && !profiles[settings.selectedProfile]) {
      settings.selectedProfile = "";
    }
    return {
      profiles,
      settings,
      dummyData: backup.dummyData || {},
      values: backup.values || {}
    };
  }

  globalThis.SnapFillerSettingsData = {
    SETTINGS_STORAGE_KEY,
    DEFAULT_RANDOM_DATA_SETTINGS,
    BACKUP_FORMAT,
    BACKUP_VERSION,
    defaultSettings,
    validateRandomDataSettings,
    validateStoredSettings,
    validateBackup
  };
})();
