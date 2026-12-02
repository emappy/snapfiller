const assert = require("node:assert/strict");
const { beforeEach, test } = require("node:test");

const localData = Object.create(null);
const syncData = Object.create(null);

function createStorageArea(data) {
  return {
    async get(keys) {
      const result = Object.create(null);
      for (const key of Array.isArray(keys) ? keys : [keys]) {
        if (Object.hasOwn(data, key)) result[key] = data[key];
      }
      return result;
    },
    async set(items) {
      Object.assign(data, items);
    },
    async remove(keys) {
      for (const key of Array.isArray(keys) ? keys : [keys]) delete data[key];
    }
  };
}

globalThis.chrome = {
  storage: {
    local: createStorageArea(localData),
    sync: createStorageArea(syncData)
  }
};

require("../profile-data.js");
require("../profile-management.js");
require("../settings-data.js");
require("../storage.js");
require("../importers.js");

const {
  SnapFillerProfileData,
  SnapFillerProfileManager,
  SnapFillerSettingsData,
  SnapFillerStorage,
  SnapFillerImporters
} = globalThis;

beforeEach(() => {
  for (const key of Object.keys(localData)) delete localData[key];
  for (const key of Object.keys(syncData)) delete syncData[key];
});

test("profile storage accepts prototype-like keys without changing prototypes", () => {
  const parsed = JSON.parse('{"__proto__":{"values":{"field":"value"},"fields":[]}}');
  const profiles = SnapFillerProfileData.validateStoredProfiles(parsed);

  assert.equal(Object.getPrototypeOf(profiles), null);
  assert.equal(profiles.__proto__.values.field, "value");
  assert.throws(
    () => SnapFillerProfileData.validateStoredProfiles({ Broken: { fields: [null] } }),
    /Saved profile data is invalid/
  );
});

test("profile management preserves defaults on rename and clears them on delete", () => {
  const profiles = Object.assign(Object.create(null), {
    Home: { name: "Home", values: { address: "Old" }, createdAt: 123 }
  });
  const settings = { defaultProfile: "Home", selectedProfile: "Home" };
  const saved = SnapFillerProfileManager.saveProfile({
    profiles,
    settings,
    name: "New Home",
    selectedName: "Home",
    profileData: { values: { address: "New" }, fields: [] },
    pendingCapture: null,
    createCopy: false
  });

  assert.equal(Object.hasOwn(saved.profiles, "Home"), false);
  assert.equal(saved.profiles["New Home"].createdAt, 123);
  assert.equal(saved.settings.defaultProfile, "New Home");
  assert.equal(saved.settings.selectedProfile, "New Home");

  const deleted = SnapFillerProfileManager.deleteProfile(
    saved.profiles,
    saved.settings,
    "New Home"
  );
  assert.equal(deleted.settings.defaultProfile, "");
  assert.equal(deleted.settings.selectedProfile, "");
  assert.equal(SnapFillerProfileManager.deleteProfile(deleted.profiles, deleted.settings, "missing"), null);
});

test("profile management saves a conflict as a copy when requested", () => {
  const profiles = Object.assign(Object.create(null), {
    Current: { name: "Current", values: { field: "old" } },
    Existing: { name: "Existing", values: { field: "keep" } }
  });
  const result = SnapFillerProfileManager.saveProfile({
    profiles,
    settings: { defaultProfile: "Current" },
    name: "Existing",
    selectedName: "Current",
    profileData: { values: { field: "copy" }, fields: [] },
    pendingCapture: null,
    createCopy: true
  });

  assert.equal(result.targetName, "Existing (2)");
  assert.equal(result.profiles.Current.values.field, "old");
  assert.equal(result.profiles.Existing.values.field, "keep");
  assert.equal(result.profiles["Existing (2)"].values.field, "copy");
  assert.equal(result.settings.defaultProfile, "Current");
});

test("profile imports report skipped conflicts and preserve existing profiles", () => {
  const profiles = Object.assign(Object.create(null), {
    Existing: { name: "Existing", values: { field: "original" } }
  });
  const imported = Object.assign(Object.create(null), {
    Existing: { name: "Existing", values: { field: "replacement" } },
    Added: { name: "Added", values: { field: "new" } }
  });
  const result = SnapFillerProfileManager.importProfiles(
    profiles,
    { defaultProfile: "missing" },
    imported,
    false
  );

  assert.deepEqual(result.conflicts, ["Existing"]);
  assert.equal(result.importedCount, 1);
  assert.equal(result.skippedCount, 1);
  assert.equal(result.profiles.Existing.values.field, "original");
  assert.equal(result.settings.defaultProfile, "Existing");

  const replaced = SnapFillerProfileManager.importProfiles(
    profiles,
    { defaultProfile: "Existing" },
    imported,
    true
  );
  assert.equal(replaced.importedCount, 2);
  assert.equal(replaced.skippedCount, 0);
  assert.equal(replaced.profiles.Existing.values.field, "replacement");
});

test("settings validation rejects malformed mappings and invalid ranges", () => {
  assert.equal(
    SnapFillerSettingsData.validateStoredSettings(undefined).randomData.unitCountMin,
    12
  );
  assert.throws(
    () => SnapFillerSettingsData.validateStoredSettings({ fieldMappings: "invalid" }),
    /Saved field mappings are invalid/
  );
  assert.throws(
    () => SnapFillerSettingsData.validateRandomDataSettings({
      unitCountMin: 8,
      unitCountMax: 4
    }),
    /Minimum units cannot be greater/
  );
});

test("storage rejects malformed app state without overwriting existing data", async () => {
  const profiles = Object.create(null);
  profiles.__proto__ = { name: "__proto__", values: { field: "safe" }, fields: [] };
  const settings = SnapFillerSettingsData.defaultSettings();

  await SnapFillerStorage.saveAppState(profiles, settings);
  const loaded = await SnapFillerStorage.loadAppState();
  assert.equal(loaded.profiles.__proto__.values.field, "safe");

  const before = JSON.stringify(localData);
  await assert.rejects(() => SnapFillerStorage.saveAppState("invalid", settings));
  assert.equal(JSON.stringify(localData), before);

  localData.snapFillerSettings = { fieldMappings: "invalid" };
  await assert.rejects(() => SnapFillerStorage.loadAppState(), /Saved field mappings are invalid/);
});

test("backup validation preserves valid profile maps and rejects malformed profiles", () => {
  const profiles = JSON.parse('{"__proto__":{"values":{"field":"value"},"fields":[]}}');
  const backup = SnapFillerSettingsData.validateBackup({
    format: "snapfiller-backup",
    version: 1,
    profiles,
    settings: SnapFillerSettingsData.defaultSettings()
  });

  assert.equal(backup.profiles.__proto__.values.field, "value");
  assert.throws(
    () => SnapFillerSettingsData.validateBackup({
      format: "snapfiller-backup",
      version: 1,
      profiles: { Broken: { fields: [null] } },
      settings: {}
    }),
    /Saved profile data is invalid/
  );
});

test("JSON and CSV imports reject malformed data and retain special field names", async () => {
  const csv = await SnapFillerImporters.importFile({
    name: "profiles.csv",
    size: 43,
    text: async () => ["Profile,__proto__,Name", "constructor,safe,Ada"].join("\n")
  });
  assert.equal(Object.getPrototypeOf(csv), null);
  assert.equal(csv.constructor.values.__proto__, "safe");

  const json = await SnapFillerImporters.importFile({
    name: "profiles.json",
    size: 49,
    text: async () => '{"profiles":{"Listing":{"values":{"Title":"Suite"}}}}'
  });
  assert.equal(json.Listing.values.Title, "Suite");
  await assert.rejects(
    () => SnapFillerImporters.importFile({ name: "invalid.json", size: 1, text: async () => "{" })
  );
  await assert.rejects(
    () => SnapFillerImporters.importFile({
      name: "invalid.xlsx",
      size: 4,
      arrayBuffer: async () => new ArrayBuffer(4)
    }),
    /valid \.xlsx workbook/
  );
  const truncatedZip = new Uint8Array(22);
  const view = new DataView(truncatedZip.buffer);
  view.setUint32(0, 0x06054b50, true);
  view.setUint16(10, 1, true);
  view.setUint32(16, truncatedZip.length, true);
  await assert.rejects(
    () => SnapFillerImporters.importFile({
      name: "truncated.xlsx",
      size: truncatedZip.length,
      arrayBuffer: async () => truncatedZip.buffer
    }),
    /malformed ZIP directory/
  );
  await assert.rejects(
    () => SnapFillerImporters.importFile({
      name: "too-large.json",
      size: 10 * 1024 * 1024 + 1,
      text: async () => assert.fail("oversized file must not be read")
    }),
    /smaller than 10 MiB/
  );

  const entryName = new TextEncoder().encode("xl/workbook.xml");
  const centralOffset = 30 + entryName.length + 1;
  const endOffset = centralOffset + 46 + entryName.length;
  const zipBomb = new Uint8Array(endOffset + 22);
  const zipView = new DataView(zipBomb.buffer);
  zipView.setUint32(0, 0x04034b50, true);
  zipView.setUint16(8, 8, true);
  zipView.setUint32(18, 1, true);
  zipView.setUint16(26, entryName.length, true);
  zipBomb.set(entryName, 30);
  zipView.setUint32(centralOffset, 0x02014b50, true);
  zipView.setUint16(centralOffset + 10, 8, true);
  zipView.setUint32(centralOffset + 20, 1, true);
  zipView.setUint32(centralOffset + 24, 50 * 1024 * 1024 + 1, true);
  zipView.setUint16(centralOffset + 28, entryName.length, true);
  zipView.setUint32(centralOffset + 42, 0, true);
  zipBomb.set(entryName, centralOffset + 46);
  zipView.setUint32(endOffset, 0x06054b50, true);
  zipView.setUint16(endOffset + 10, 1, true);
  zipView.setUint32(endOffset + 16, centralOffset, true);
  await assert.rejects(
    () => SnapFillerImporters.importFile({
      name: "expanded-too-large.xlsx",
      size: zipBomb.length,
      arrayBuffer: async () => zipBomb.buffer
    }),
    /expanded \.xlsx workbook exceeds the 50 MiB limit/
  );
});
