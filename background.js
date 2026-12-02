const LAST_TARGET_TAB_KEY = "snapFillerLastTargetTabId";
const LEGACY_LOCAL_KEYS = [
  ["pemsLastTargetTabId", LAST_TARGET_TAB_KEY],
  ["pemsProfiles", "snapFillerProfiles"],
  ["pemsSettings", "snapFillerSettings"],
  ["pemsDraft", "snapFillerDraft"],
  ["pemsDummyData", "snapFillerDummyData"],
  ["pemsPendingFormCapture", "snapFillerPendingFormCapture"]
];
let storageMigrationPromise;
const APP_MENU_VIEWS = {
  openCustom: "custom",
  importData: "import",
  settings: "settings",
  about: "about"
};
const PAGE_PROFILE_MENU_PREFIX = "pageProfile:";
const EDITABLE_PROFILE_MENU_PREFIX = "editableProfile:";
const PAGE_AUTO_FILL_MENU_ID = "pageAutoFill";
const EDITABLE_AUTO_FILL_MENU_ID = "editableAutoFill";
const PAGE_CAPTURE_MENU_ID = "pageCapture";
const EDITABLE_CAPTURE_MENU_ID = "editableCapture";
let contextMenuRefreshPromise = Promise.resolve();
let pageMenuVisible = null;
let pageMenuReady = false;

async function migrateStorageArea(area, keyPairs) {
  const keys = keyPairs.flatMap(([oldKey, newKey]) => [oldKey, newKey]);
  const stored = await area.get(keys);
  const updates = {};
  const removals = [];
  for (const [oldKey, newKey] of keyPairs) {
    if (stored[newKey] === undefined && stored[oldKey] !== undefined) {
      updates[newKey] = stored[oldKey];
    }
    if (stored[oldKey] !== undefined) removals.push(oldKey);
  }
  if (Object.keys(updates).length) await area.set(updates);
  if (removals.length) await area.remove(removals);
}

async function migrateLegacyStorage() {
  await Promise.all([
    migrateStorageArea(chrome.storage.local, LEGACY_LOCAL_KEYS),
    migrateStorageArea(chrome.storage.sync, [["pemsValues", "snapFillerValues"]])
  ]);
}

function ensureStorageMigration() {
  if (!storageMigrationPromise) storageMigrationPromise = migrateLegacyStorage();
  return storageMigrationPromise;
}

function createMenuItem(item) {
  return new Promise((resolve, reject) => {
    chrome.contextMenus.create(item, () => {
      if (chrome.runtime.lastError) {
        reject(new Error(`Could not create SnapFiller menu item "${item.title}": ${chrome.runtime.lastError.message}`));
        return;
      }
      resolve();
    });
  });
}

async function createContextMenus() {
  pageMenuReady = false;
  pageMenuVisible = null;
  return new Promise((resolve, reject) => {
    chrome.contextMenus.removeAll(() => {
      if (chrome.runtime.lastError) {
        reject(new Error(`Could not clear SnapFiller context menus: ${chrome.runtime.lastError.message}`));
        return;
      }
      resolve();
    });
  }).then(async () => {
    const stored = await chrome.storage.local.get("snapFillerProfiles");
    const profiles = stored.snapFillerProfiles || {};
    const profileNames = Object.keys(profiles).sort((a, b) => a.localeCompare(b));
    const actionItems = [
      { id: "openCustom", title: "Open Custom" },
      { id: "captureFormProfile", title: "Capture Form Profile" },
      { id: "importData", title: "Import Data" },
      { id: "settings", title: "Settings" },
      { id: "about", title: "About SnapFiller" }
    ];
    for (const item of actionItems) {
      await createMenuItem({ ...item, contexts: ["action"] });
    }

    const profileMenus = [
      {
        id: "editableMenuRoot",
        autoFillMenuId: EDITABLE_AUTO_FILL_MENU_ID,
        captureMenuId: EDITABLE_CAPTURE_MENU_ID,
        profilePrefix: EDITABLE_PROFILE_MENU_PREFIX,
        contexts: ["editable"]
      },
      {
        id: "pageMenuRoot",
        autoFillMenuId: PAGE_AUTO_FILL_MENU_ID,
        captureMenuId: PAGE_CAPTURE_MENU_ID,
        profilePrefix: PAGE_PROFILE_MENU_PREFIX,
        contexts: ["page"],
        visible: false
      }
    ];
    for (const menu of profileMenus) {
      await createMenuItem({
        id: menu.id,
        title: "SnapFiller",
        contexts: menu.contexts,
        ...(menu.visible === false ? { visible: false } : {})
      });
      await createMenuItem({
        id: menu.autoFillMenuId,
        parentId: menu.id,
        title: "Auto Fill",
        contexts: menu.contexts
      });
      await createMenuItem({
        id: menu.captureMenuId,
        parentId: menu.id,
        title: "Capture",
        contexts: menu.contexts
      });

      if (!profileNames.length) {
        await createMenuItem({
          id: `${menu.id}NoProfiles`,
          parentId: menu.id,
          title: "No saved profiles",
          contexts: menu.contexts,
          enabled: false
        });
        continue;
      }

      for (const name of profileNames) {
        await createMenuItem({
          id: `${menu.profilePrefix}${encodeURIComponent(name)}`,
          parentId: menu.id,
          title: name,
          contexts: menu.contexts
        });
      }
    }

    pageMenuReady = true;
    setPageMenuVisibility(false);
  });
}

function setPageMenuVisibility(visible) {
  if (!pageMenuReady) return;
  const nextVisibility = visible === true;
  if (pageMenuVisible === nextVisibility) return;
  pageMenuVisible = nextVisibility;
  chrome.contextMenus.update("pageMenuRoot", { visible: nextVisibility }, () => {
    if (chrome.runtime.lastError) {
      console.error("Could not update SnapFiller page menu visibility:", chrome.runtime.lastError.message);
    }
  });
}

function refreshContextMenus() {
  contextMenuRefreshPromise = contextMenuRefreshPromise
    .catch(() => {})
    .then(async () => {
      await ensureStorageMigration();
      await createContextMenus();
    })
    .catch((error) => console.error("SnapFiller context menu refresh failed:", error));
  return contextMenuRefreshPromise;
}

chrome.runtime.onInstalled.addListener(() => {
  refreshContextMenus();
});

chrome.runtime.onStartup.addListener(() => {
  refreshContextMenus();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local" && changes.snapFillerProfiles) {
    refreshContextMenus();
  }
});

async function rememberTargetTab(tab) {
  if (tab?.id) {
    await chrome.storage.local.set({ [LAST_TARGET_TAB_KEY]: tab.id });
  }
}

async function openCustom(view, notice = "") {
  const query = notice ? `?notice=${encodeURIComponent(notice)}` : "";
  const url = `${chrome.runtime.getURL("dashboard.html")}${query}#${view}`;
  await chrome.tabs.create({ url });
}

async function sendToTab(tabId, message, frameId = 0) {
  const messageOptions = { frameId };
  try {
    const response = await chrome.tabs.sendMessage(tabId, message, messageOptions);
    if (response !== undefined) return response;
  } catch (error) {
    const messageText = error?.message || "";
    if (!messageText.includes("Receiving end does not exist")
        && !messageText.includes("Could not establish connection")) {
      throw error;
    }
  }

  await chrome.scripting.executeScript({
    target: { tabId, frameIds: [frameId] },
    files: ["data-generator.js", "content.js"]
  });
  return chrome.tabs.sendMessage(tabId, message, messageOptions);
}

async function fillProfileFromPageMenu(tab, requestedProfileName, frameId = 0) {
  if (!tab?.id) throw new Error("The current tab is unavailable.");
  await rememberTargetTab(tab);

  const stored = await chrome.storage.local.get([
    "snapFillerProfiles",
    "snapFillerSettings"
  ]);
  const profiles = stored.snapFillerProfiles || {};
  const settings = stored.snapFillerSettings || {};
  const profileName = requestedProfileName || [
    settings.selectedProfile,
    settings.defaultProfile
  ].find((name) => name && profiles[name])
    || Object.keys(profiles).sort((a, b) => a.localeCompare(b))[0];
  const profile = profiles[profileName];
  if (!profile) throw new Error("Save or select a profile before using page fill.");

  if (requestedProfileName && settings.selectedProfile !== requestedProfileName) {
    settings.selectedProfile = requestedProfileName;
    await chrome.storage.local.set({ snapFillerSettings: settings });
  }

  const result = await sendToTab(tab.id, {
    action: "autofillProfile",
    profile,
    scope: "form"
  }, frameId);
  if (result?.error) throw new Error(result.error);
  if (!result || result.filled === 0) {
    throw new Error("No profile values matched the current form.");
  }
  return result;
}

async function autofillFormFromPageMenu(tab, frameId = 0) {
  if (!tab?.id) throw new Error("The current tab is unavailable.");
  await rememberTargetTab(tab);

  const { snapFillerSettings = {} } = await chrome.storage.local.get("snapFillerSettings");
  const result = await sendToTab(tab.id, {
    action: "autofillGenerated",
    options: {
      scope: "form",
      fieldMappings: snapFillerSettings.fieldMappings || [],
      randomData: snapFillerSettings.randomData || {},
      forceRefill: true
    }
  }, frameId);
  if (result?.error) throw new Error(result.error);
  if (!result || result.filled === 0) {
    throw new Error("SnapFiller found no fillable fields in the current form.");
  }
  return result;
}

function getProfileNameFromMenuItem(menuItemId) {
  if (typeof menuItemId !== "string") return null;
  const prefix = [PAGE_PROFILE_MENU_PREFIX, EDITABLE_PROFILE_MENU_PREFIX]
    .find((candidate) => menuItemId.startsWith(candidate));
  return prefix ? decodeURIComponent(menuItemId.slice(prefix.length)) : null;
}

async function captureTabValues(tabId) {
  const capture = await sendToTab(tabId, { action: "captureFormProfile" });
  if (capture?.error) throw new Error(capture.error);
  return {
    fields: capture?.fields || [],
    values: capture?.values || {}
  };
}

async function captureLastForm() {
  const data = await chrome.storage.local.get(LAST_TARGET_TAB_KEY);
  const tabId = data[LAST_TARGET_TAB_KEY];
  if (typeof tabId !== "number") {
    throw new Error("Open a form page first so SnapFiller knows which tab to capture.");
  }

  const tab = await chrome.tabs.get(tabId);
  const capture = await captureTabValues(tabId);
  return { ...capture, url: tab.url };
}

async function captureCurrentForm(tab, frameId = 0) {
  if (!tab?.id) throw new Error("The current tab is unavailable.");
  await rememberTargetTab(tab);
  const result = await sendToTab(tab.id, { action: "captureFormProfile" }, frameId);
  if (result?.error) throw new Error(result.error);
  if (!result?.fields?.length) throw new Error("No form fields were found on the current page.");

  await chrome.storage.local.set({
    snapFillerPendingFormCapture: {
      tabId: tab.id,
      url: tab.url || "",
      capturedAt: Date.now(),
      fields: result.fields,
      values: result.values || {}
    }
  });
  await openCustom("custom");
}

async function fillSavedProfileOnLastTab(profileName) {
  const data = await chrome.storage.local.get([
    LAST_TARGET_TAB_KEY,
    "snapFillerProfiles"
  ]);
  const tabId = data[LAST_TARGET_TAB_KEY];
  if (typeof tabId !== "number") {
    throw new Error("Open a form page and capture a profile before filling it.");
  }
  const profile = data.snapFillerProfiles?.[profileName];
  if (!profile) throw new Error(`The profile "${profileName}" no longer exists.`);

  const result = await sendToTab(tabId, {
    action: "autofillProfile",
    profile
  });
  if (result?.error) throw new Error(result.error);
  return result;
}

async function autofillCurrentTab(tab) {
  await rememberTargetTab(tab);
  if (!tab?.id) throw new Error("The current tab is unavailable.");

  const { snapFillerSettings = {} } = await chrome.storage.local.get("snapFillerSettings");
  const result = await sendToTab(tab.id, {
    action: "autofillGenerated",
    options: {
      fieldMappings: snapFillerSettings.fieldMappings || [],
      randomData: snapFillerSettings.randomData || {},
      skipNonEmpty: snapFillerSettings.skipNonEmpty === true,
      forceRefill: true
    }
  });
  if (result?.error) throw new Error(result.error);
  if (!result || result.filled === 0) console.info("SnapFiller found no fillable fields in the current page.");
}

chrome.action.onClicked.addListener((tab) => {
  ensureStorageMigration()
    .then(() => autofillCurrentTab(tab))
    .catch((error) => console.error("SnapFiller autofill failed:", error));
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  ensureStorageMigration()
    .then(async () => {
      if ([PAGE_AUTO_FILL_MENU_ID, EDITABLE_AUTO_FILL_MENU_ID].includes(info.menuItemId)) {
        await autofillFormFromPageMenu(tab, info.frameId || 0);
        return;
      }

      if ([PAGE_CAPTURE_MENU_ID, EDITABLE_CAPTURE_MENU_ID].includes(info.menuItemId)) {
        await captureCurrentForm(tab, info.frameId || 0);
        return;
      }

      const profileName = getProfileNameFromMenuItem(info.menuItemId);
      if (profileName !== null) {
        await fillProfileFromPageMenu(tab, profileName, info.frameId || 0);
        return;
      }

      if (info.menuItemId === "captureFormProfile") {
        await captureCurrentForm(tab);
        return;
      }
      const view = APP_MENU_VIEWS[info.menuItemId];
      if (!view) return;
      await rememberTargetTab(tab);
      await openCustom(view);
    })
    .catch((error) => {
      console.error("SnapFiller menu action failed:", error);
      if (info.menuItemId === "captureFormProfile"
          || [PAGE_CAPTURE_MENU_ID, EDITABLE_CAPTURE_MENU_ID].includes(info.menuItemId)) {
        openCustom("custom", error.message || "Could not capture the current form.")
          .catch((openError) => console.error("Could not open SnapFiller Profiles:", openError));
      } else if ([PAGE_AUTO_FILL_MENU_ID, EDITABLE_AUTO_FILL_MENU_ID].includes(info.menuItemId)) {
        openCustom("custom", `SnapFiller could not autofill: ${error.message || "No fillable fields were found."}`)
          .catch((openError) => console.error("Could not show SnapFiller autofill error:", openError));
      } else if (getProfileNameFromMenuItem(info.menuItemId) !== null) {
        openCustom("custom", `SnapFiller could not fill: ${error.message || "No matching profile values were found."}`)
          .catch((openError) => console.error("Could not show SnapFiller fill error:", openError));
      }
    });
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const data = await chrome.storage.local.get(LAST_TARGET_TAB_KEY);
  if (data[LAST_TARGET_TAB_KEY] === tabId) {
    await chrome.storage.local.remove(LAST_TARGET_TAB_KEY);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "pageContextTarget") {
    const tabId = sender.tab?.id;
    if (typeof tabId !== "number") return false;
    const shouldShowPageMenu = message.isFormControl === true
      && message.editableContext !== true;
    setPageMenuVisibility(shouldShowPageMenu);
    sendResponse({ received: true });
    return false;
  }
  if (message.type === "fillSavedProfile") {
    ensureStorageMigration()
      .then(() => fillSavedProfileOnLastTab(message.profileName))
      .then(sendResponse)
      .catch((error) => sendResponse({ error: error.message || "Could not fill the saved profile." }));
    return true;
  }
  if (message.type !== "captureLastForm") return false;

  ensureStorageMigration()
    .then(captureLastForm)
    .then(sendResponse)
    .catch((error) => sendResponse({ error: error.message || "Could not capture the form." }));
  return true;
});
