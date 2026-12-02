const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const contentScript = readFileSync(path.join(__dirname, "..", "content.js"), "utf8");

function createCustomSelect() {
  const control = {
    tagName: "MAT-SELECT",
    localName: "mat-select",
    id: "business-type",
    name: "",
    disabled: false,
    readOnly: false,
    isContentEditable: false,
    labels: [],
    textContent: "",
    getAttribute() {
      return null;
    },
    hasAttribute() {
      return false;
    },
    matches(selector) {
      return selector.includes("mat-select");
    },
    querySelector() {
      return null;
    },
    closest() {
      return null;
    },
    contains() {
      return false;
    },
    getBoundingClientRect() {
      return { width: 100, height: 24 };
    }
  };

  Object.defineProperty(control, "defaultValue", {
    get() {
      throw new TypeError("Cannot read properties of undefined (reading 'local')");
    }
  });
  return control;
}

function loadContentScript(control, warnings) {
  const listeners = new Map();
  const messageListeners = [];
  const scheduled = [];
  const document = {
    body: {},
    forms: [],
    addEventListener(name, listener) {
      listeners.set(name, listener);
    },
    querySelectorAll() {
      return [control];
    },
    querySelector() {
      return null;
    },
    getElementById(id) {
      return id === control.id ? control : null;
    }
  };
  const context = {
    chrome: {
      runtime: {
        id: "test-extension",
        onMessage: {
          addListener(listener) {
            messageListeners.push(listener);
          }
        },
        sendMessage() {}
      },
      storage: { local: { async set() {} } }
    },
    document,
    window: {},
    location: {
      href: "https://qaportal.pranaevents.net/event/branding-opportunity",
      origin: "https://qaportal.pranaevents.net"
    },
    Element: class Element {},
    HTMLInputElement: class HTMLInputElement {},
    HTMLSelectElement: class HTMLSelectElement {},
    HTMLTextAreaElement: class HTMLTextAreaElement {},
    HTMLFormElement: class HTMLFormElement {},
    Node: { ELEMENT_NODE: 1 },
    CSS: { escape: (value) => value },
    getComputedStyle: () => ({ display: "block", visibility: "visible" }),
    setTimeout(callback) {
      scheduled.push(callback);
      return scheduled.length;
    },
    clearTimeout() {},
    console: { warn: (message) => warnings.push(message), error() {} }
  };
  context.globalThis = context;
  vm.runInNewContext(contentScript, context);

  return { context, listeners, messageListeners, scheduled };
}

test("capturing custom components does not read arbitrary defaultValue getters", () => {
  const warnings = [];
  const { messageListeners } = loadContentScript(createCustomSelect(), warnings);
  let response;

  messageListeners[0]({ action: "captureFormProfile" }, {}, (result) => {
    response = result;
  });

  assert.equal(response.fields[0].inputType, "custom-select");
  assert.equal(response.fields[0].defaultValue, "");
  assert.deepEqual(warnings, []);
});

test("draft capture handles a stale extension storage context without an unhandled error", async () => {
  const warnings = [];
  const { context, listeners, scheduled } = loadContentScript(createCustomSelect(), warnings);
  context.chrome.storage = undefined;

  listeners.get("input")();
  await scheduled[0]();

  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /Reload the page/);
});
