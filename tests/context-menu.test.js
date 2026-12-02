const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

test("context menus update saved profiles and show an empty state", async () => {
  const events = {};
  const menuItems = new Map();
  const localData = {
    snapFillerProfiles: {
      "Property Profile A": {},
      "Property Profile B": {}
    }
  };
  const makeEvent = (name) => ({
    addListener(handler) {
      events[name] = handler;
    }
  });
  const local = {
    async get(keys) {
      return Object.fromEntries(
        (Array.isArray(keys) ? keys : [keys])
          .filter((key) => key in localData)
          .map((key) => [key, localData[key]])
      );
    },
    async set(items) {
      Object.assign(localData, items);
    },
    async remove(keys) {
      for (const key of Array.isArray(keys) ? keys : [keys]) delete localData[key];
    }
  };
  const chrome = {
    runtime: {
      lastError: null,
      onInstalled: makeEvent("installed"),
      onStartup: makeEvent("startup"),
      onMessage: makeEvent("message"),
      getURL: (path) => path
    },
    storage: {
      local,
      sync: { ...local },
      onChanged: makeEvent("changed")
    },
    action: { onClicked: makeEvent("action") },
    tabs: {
      onRemoved: makeEvent("removed"),
      create: async () => {},
      sendMessage: async () => ({}),
      get: async () => ({})
    },
    scripting: { executeScript: async () => {} },
    contextMenus: {
      onClicked: makeEvent("menuClicked"),
      removeAll(callback) {
        menuItems.clear();
        callback();
      },
      create(item, callback) {
        menuItems.set(item.id, item);
        callback();
      },
      update(_id, _props, callback) {
        callback();
      }
    }
  };
  const context = { chrome, console, URL, setTimeout, clearTimeout };
  const source = `${fs.readFileSync("background.js", "utf8")}\nglobalThis.refreshMenus = refreshContextMenus; globalThis.waitForMenus = () => contextMenuRefreshPromise;`;
  vm.runInNewContext(source, context);

  await context.refreshMenus();
  assert(menuItems.has("pageProfile:Property%20Profile%20A"));
  assert(menuItems.has("pageProfile:Property%20Profile%20B"));
  assert(!menuItems.has("pageMenuRootNoProfiles"));

  localData.snapFillerProfiles = { "Property Profile C": {} };
  events.changed({ snapFillerProfiles: { newValue: localData.snapFillerProfiles } }, "local");
  await context.waitForMenus();
  assert(menuItems.has("pageProfile:Property%20Profile%20C"));
  assert(!menuItems.has("pageProfile:Property%20Profile%20A"));

  localData.snapFillerProfiles = {};
  events.changed({ snapFillerProfiles: { newValue: {} } }, "local");
  await context.waitForMenus();
  assert(menuItems.has("editableMenuRootNoProfiles"));
  assert(menuItems.has("pageMenuRootNoProfiles"));
});
