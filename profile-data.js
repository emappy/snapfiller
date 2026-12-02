(() => {
  const PROFILE_STORAGE_KEY = "snapFillerProfiles";
  const PROFILE_FIELD_TYPES = Object.freeze([
    "text", "number", "email", "date", "checkbox", "radio", "select",
    "textarea", "password", "tel", "url", "datetime-local", "time",
    "month", "custom-select", "contenteditable"
  ]);

  function isRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function displayProfileValue(value) {
    if (typeof value === "string") return value;
    if (value === undefined || value === null) return "";
    return JSON.stringify(value);
  }

  function parseProfileValue(value) {
    const trimmed = value.trim();
    if (trimmed === "true") return true;
    if (trimmed === "false") return false;
    if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
      try {
        return JSON.parse(trimmed);
      } catch (error) {
        throw new Error(`Invalid JSON value: ${error.message}`);
      }
    }
    return value;
  }

  function normalizeProfileFieldType(type) {
    const normalized = String(type || "text").toLowerCase();
    return PROFILE_FIELD_TYPES.includes(normalized) ? normalized : "text";
  }

  function getProfileFieldValue(field, values = {}) {
    const keys = [field.profileKey, field.id, field.name, field.label].filter(Boolean);
    const key = keys.find((candidate) =>
      Object.prototype.hasOwnProperty.call(values, candidate)
    );
    if (key !== undefined) return values[key];
    if (field.currentValue !== undefined && field.currentValue !== "") return field.currentValue;
    if (field.defaultValue !== undefined) return field.defaultValue;
    if (field.checked !== undefined && normalizeProfileFieldType(field.inputType) === "checkbox") {
      return field.checked;
    }
    return "";
  }

  function getProfileEditorFields(profile = {}) {
    const values = profile.values || {};
    const existingFields = Array.isArray(profile.fields) ? profile.fields : [];
    if (!existingFields.length) {
      return Object.entries(values).map(([name, value]) => ({
        name,
        type: typeof value === "boolean" ? "checkbox" : Array.isArray(value) ? "select" : "text",
        value,
        metadata: {}
      }));
    }

    const usedNames = new Set();
    return existingFields.map((metadata, index) => {
      const sourceName = metadata.label || metadata.name || metadata.id || `Field ${index + 1}`;
      let name = sourceName;
      let suffix = 2;
      while (usedNames.has(name)) {
        name = `${sourceName} (${suffix})`;
        suffix++;
      }
      usedNames.add(name);
      return {
        name,
        type: normalizeProfileFieldType(metadata.inputType || metadata.type),
        value: getProfileFieldValue(metadata, values),
        metadata
      };
    });
  }

  function validateStoredProfiles(value) {
    if (!isRecord(value)) {
      throw new Error("Saved profiles have an invalid format. Stored data was preserved.");
    }
    for (const [name, profile] of Object.entries(value)) {
      if (!name.trim() || !isRecord(profile)) {
        throw new Error(`Saved profile data is invalid for "${name}". Stored data was preserved.`);
      }
      if ((profile.values !== undefined && !isRecord(profile.values))
          || (profile.fields !== undefined
            && (!Array.isArray(profile.fields)
              || profile.fields.some((field) => !isRecord(field))))) {
        throw new Error(`Saved profile data is invalid for "${name}". Stored data was preserved.`);
      }
    }
    return Object.assign(Object.create(null), value);
  }

  function uniqueProfileName(baseName, profiles) {
    let suffix = 2;
    let candidate = `${baseName} (${suffix})`;
    while (profiles[candidate]) {
      suffix++;
      candidate = `${baseName} (${suffix})`;
    }
    return candidate;
  }

  globalThis.SnapFillerProfileData = {
    PROFILE_STORAGE_KEY,
    PROFILE_FIELD_TYPES,
    displayProfileValue,
    parseProfileValue,
    normalizeProfileFieldType,
    getProfileEditorFields,
    validateStoredProfiles,
    uniqueProfileName,
    isRecord
  };
})();
