(() => {
  const { uniqueProfileName } = globalThis.SnapFillerProfileData;

  function hasProfile(profiles, name) {
    return Object.prototype.hasOwnProperty.call(profiles, name);
  }

  function saveProfile({
    profiles,
    settings,
    name,
    selectedName,
    profileData,
    pendingCapture,
    createCopy
  }) {
    const nextProfiles = Object.assign(Object.create(null), profiles);
    const nextSettings = { ...settings };
    let targetName = name;

    if (createCopy && hasProfile(nextProfiles, targetName) && targetName !== selectedName) {
      targetName = uniqueProfileName(targetName, nextProfiles);
    }

    const previousProfile = profiles[selectedName] || profiles[targetName] || {};
    if (selectedName && selectedName !== targetName && !createCopy) {
      delete nextProfiles[selectedName];
      if (nextSettings.defaultProfile === selectedName) {
        nextSettings.defaultProfile = targetName;
      }
    }

    const now = Date.now();
    nextProfiles[targetName] = {
      ...previousProfile,
      name: targetName,
      values: profileData.values,
      fields: profileData.fields,
      createdAt: previousProfile.createdAt
        || previousProfile.capturedAt
        || pendingCapture?.capturedAt
        || now,
      ...(pendingCapture ? {
        url: pendingCapture.url,
        capturedAt: pendingCapture.capturedAt || now
      } : {}),
      updatedAt: now
    };
    if (!nextSettings.defaultProfile) nextSettings.defaultProfile = targetName;
    nextSettings.selectedProfile = targetName;
    return { profiles: nextProfiles, settings: nextSettings, targetName };
  }

  function deleteProfile(profiles, settings, name) {
    if (!name || !hasProfile(profiles, name)) return null;
    const nextProfiles = Object.assign(Object.create(null), profiles);
    const nextSettings = { ...settings };
    delete nextProfiles[name];
    if (nextSettings.defaultProfile === name) nextSettings.defaultProfile = "";
    if (nextSettings.selectedProfile === name) nextSettings.selectedProfile = "";
    return { profiles: nextProfiles, settings: nextSettings };
  }

  function importProfiles(profiles, settings, importedProfiles, replaceExisting) {
    const nextProfiles = Object.assign(Object.create(null), profiles);
    const conflicts = Object.keys(importedProfiles).filter((name) =>
      hasProfile(nextProfiles, name)
    );
    let importedCount = 0;
    let skippedCount = 0;

    Object.entries(importedProfiles).forEach(([name, profile]) => {
      if (hasProfile(nextProfiles, name) && !replaceExisting) {
        skippedCount++;
        return;
      }
      nextProfiles[name] = profile;
      importedCount++;
    });
    if (!importedCount) {
      throw new Error("No profiles were imported. Matching names already exist; enable replace to overwrite them.");
    }

    const nextSettings = { ...settings };
    if (!nextSettings.defaultProfile || !hasProfile(nextProfiles, nextSettings.defaultProfile)) {
      nextSettings.defaultProfile = Object.keys(nextProfiles)[0];
    }
    return {
      profiles: nextProfiles,
      settings: nextSettings,
      conflicts,
      importedCount,
      skippedCount
    };
  }

  globalThis.SnapFillerProfileManager = { saveProfile, deleteProfile, importProfiles };
})();
