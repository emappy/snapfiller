(() => {
  if (globalThis.__snapFillerLoaded) return;
  globalThis.__snapFillerLoaded = true;
  const FORM_CONTROL_SELECTOR = "input:not([type='hidden']):not([type='submit']):not([type='button']):not([type='reset']):not([type='image']):not([type='file']), textarea, select, mat-select, [role='combobox'], [aria-haspopup='listbox'], mat-checkbox, [role='checkbox'], [contenteditable='true'], [role='textbox']";
  const BROWSER_EDITABLE_CONTROL_SELECTOR = "textarea, [contenteditable='true'], input:not([type='hidden']):not([type='checkbox']):not([type='radio']):not([type='submit']):not([type='button']):not([type='reset']):not([type='image']):not([type='file'])";
  let lastContextControl = null;
  let extensionContextWarningShown = false;
  const DRAFT_CAPTURE_ORIGIN = "https://qaportal.pranaevents.net";

  function isExtensionContextInvalidated(error) {
    return error?.message === "Extension context invalidated.";
  }

  function warnExtensionContextInvalidated() {
    if (extensionContextWarningShown) return;
    extensionContextWarningShown = true;
    console.warn("SnapFiller was updated while this page was open. Reload the page to resume extension features.");
  }

  function setNativeValue(element, value) {
    const prototype = element instanceof HTMLSelectElement
      ? HTMLSelectElement.prototype
      : element instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;

    const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
    if (setter) {
      setter.call(element, value);
    } else {
      element.value = value;
    }
  }

  function dispatchInput(element) {
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function visibleAndEditable(element) {
    const nestedCheckbox = element.querySelector("input[type='checkbox']");
    if (element.disabled
        || element.getAttribute("aria-disabled") === "true"
        || nestedCheckbox?.disabled) return false;
    if (element.readOnly && !isDateControl(element)) return false;
    if (element.readOnly && isDateControl(element)) return isVisibleControl(element);
    if (isCheckboxControl(element)) return checkboxIsVisible(element);
    return isVisibleControl(element);
  }

  function isVisibleControl(element) {
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return style.display !== "none"
      && style.visibility !== "hidden"
      && rect.width > 0
      && rect.height > 0;
  }

  function fieldLabel(element) {
    if (element.id) {
      const explicit = document.querySelector(`label[for="${CSS.escape(element.id)}"]`);
      if (explicit?.textContent.trim()) return explicit.textContent.trim();
    }

    if (element.labels?.length) {
      const text = Array.from(element.labels)
        .map((label) => label.textContent.trim())
        .find(Boolean);
      if (text) return text;
    }

    const labelledBy = element.getAttribute("aria-labelledby");
    if (labelledBy) {
      const text = labelledBy.split(/\s+/)
        .map((id) => document.getElementById(id)?.textContent.trim())
        .find(Boolean);
      if (text) return text;
    }

    const materialLabel = element.closest("mat-form-field")?.querySelector("mat-label");
    if (materialLabel?.textContent.trim()) return materialLabel.textContent.trim();

    const wrappingLabel = element.closest("label");
    if (wrappingLabel?.textContent.trim()) return wrappingLabel.textContent.trim();

    const aria = element.getAttribute("aria-label")?.trim();
    if (aria) return aria;

    const placeholder = element.getAttribute("placeholder")?.trim();
    if (placeholder) return placeholder;

    if (isCheckboxControl(element)) {
      const wrapper = element.closest("label, mat-checkbox, [role='checkbox'], [class*='checkbox']");
      const text = normalizeLabel(wrapper?.textContent || "");
      if (text) return text;
    }

    return element.name || element.id || element.getAttribute("title") || "Unnamed field";
  }

  function fieldHints(element) {
    const labelledBy = (element.getAttribute("aria-labelledby") || "")
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent || "");
    const labels = element.labels
      ? Array.from(element.labels).map((label) => label.textContent || "")
      : [];
    const attributes = [
      element.name,
      element.id,
      element.getAttribute("placeholder"),
      element.getAttribute("aria-label"),
      element.getAttribute("title"),
      element.getAttribute("autocomplete"),
      element.getAttribute("data-testid"),
      element.getAttribute("formcontrolname")
    ];
    return normalizeLabel([
      fieldLabel(element),
      ...labels,
      ...labelledBy,
      ...attributes
    ].filter(Boolean).join(" "));
  }

  function normalizeLabel(value) {
    return value.replace(/\*/g, " ").replace(/\s+/g, " ").trim();
  }

  function isCheckboxControl(element) {
    return (element instanceof HTMLInputElement && element.type === "checkbox")
      || element.matches("mat-checkbox, [role='checkbox']");
  }

  function isRadioControl(element) {
    return element instanceof HTMLInputElement && element.type === "radio";
  }

  function isContentEditableControl(element) {
    return element.isContentEditable
      || element.getAttribute("contenteditable") === "true"
      || (element.getAttribute("role") === "textbox"
        && !(element instanceof HTMLInputElement)
        && !(element instanceof HTMLTextAreaElement));
  }

  function isDateControl(element) {
    return (element instanceof HTMLInputElement
        && ["date", "datetime-local", "month", "time", "week"].includes(element.type))
      || element.hasAttribute("matDatepicker")
      || element.getAttribute("aria-haspopup") === "dialog";
  }

  function radioGroupLabel(element) {
    const group = element.closest("fieldset, [role='radiogroup']");
    const legend = group?.querySelector("legend");
    if (legend?.textContent.trim()) return legend.textContent.trim();

    const labelledBy = group?.getAttribute("aria-labelledby")
      || element.getAttribute("aria-labelledby");
    if (labelledBy) {
      const text = labelledBy.split(/\s+/)
        .map((id) => document.getElementById(id)?.textContent.trim())
        .find(Boolean);
      if (text) return text;
    }

    return group?.getAttribute("aria-label")
      || element.name
      || fieldLabel(element);
  }

  function getFormControls() {
    return Array.from(document.querySelectorAll(FORM_CONTROL_SELECTOR)).filter((element) =>
      (!element.matches("mat-checkbox, [role='checkbox']")
        || !element.querySelector("input[type='checkbox']"))
      && (!element.matches("[contenteditable='true'], [role='textbox']")
        || !element.querySelector("input, textarea, select"))
    );
  }

  function formControlForTarget(target) {
    if (!(target instanceof Element)) return null;
    const controls = getFormControls();
    const customControl = target.closest(
      "mat-select, [role='combobox'], [aria-haspopup='listbox'], mat-checkbox, [role='checkbox']"
    );
    if (customControl && controls.includes(customControl)) return customControl;

    const control = target.closest(FORM_CONTROL_SELECTOR);
    if (control && controls.includes(control)) return control;

    const labelControl = target.closest("label")?.control;
    if (labelControl && controls.includes(labelControl)) return labelControl;
    return controls.find((candidate) => candidate.contains(target)) || null;
  }

  function usesEditableContext(target, control) {
    if (!(target instanceof Element) || !control) return false;
    return Boolean(
      target.closest(BROWSER_EDITABLE_CONTROL_SELECTOR)
      || control.matches(BROWSER_EDITABLE_CONTROL_SELECTOR)
      || control.querySelector(BROWSER_EDITABLE_CONTROL_SELECTOR)
    );
  }

  document.addEventListener("contextmenu", (event) => {
    lastContextControl = formControlForTarget(event.target);
    const runtime = globalThis.chrome?.runtime;
    if (!runtime?.id) {
      warnExtensionContextInvalidated();
      return;
    }

    try {
      runtime.sendMessage({
        type: "pageContextTarget",
        isFormControl: Boolean(lastContextControl),
        editableContext: usesEditableContext(event.target, lastContextControl)
      }, () => {
        if (!runtime.lastError) return;
        if (isExtensionContextInvalidated(runtime.lastError)) {
          warnExtensionContextInvalidated();
          return;
        }
        console.error("SnapFiller could not update page context menu visibility:", runtime.lastError.message);
      });
    } catch (error) {
      if (isExtensionContextInvalidated(error)) {
        warnExtensionContextInvalidated();
        return;
      }
      throw error;
    }
  }, true);

  function getScopedFormControls(scope) {
    const controls = getFormControls();
    if (scope === "all") return controls;

    const target = lastContextControl?.isConnected
      ? lastContextControl
      : formControlForTarget(document.activeElement);
    if (!target) return [];

    if (scope === "input") {
      if (isRadioControl(target)) return radioGroupFor(target);
      return controls.includes(target) ? [target] : [];
    }

    if (scope === "form") {
      const form = target.form || target.closest("form, [role='form'], fieldset");
      if (!form) return [];
      return controls.filter((control) =>
        form.contains(control) || (form instanceof HTMLFormElement && control.form === form)
      );
    }
    return controls;
  }

  function isCustomDropdown(element) {
    return !(element instanceof HTMLSelectElement)
      && (element.matches("mat-select, [role='combobox'], [aria-haspopup='listbox']"));
  }

  function controlValue(element) {
    if (isCheckboxControl(element)) return checkboxIsChecked(element);
    if (isRadioControl(element)) return element.checked ? element.value : "";
    if (element instanceof HTMLSelectElement) {
      if (element.multiple) {
        return Array.from(element.selectedOptions).map((option) => option.value);
      }
      return element.options[element.selectedIndex]?.text || element.value;
    }
    if (isCustomDropdown(element)) {
      const value = element.getAttribute("aria-valuetext")
        || element.querySelector("mat-select-trigger")?.textContent
        || element.textContent;
      const normalizedValue = normalizeLabel(value || "");
      return normalizedValue === normalizeLabel(fieldLabel(element)) ? "" : normalizedValue;
    }
    if (isContentEditableControl(element)) return element.innerText || element.textContent || "";
    return element.value;
  }

  function getFields() {
    const fields = [];
    const radioGroups = new Map();

    getFormControls().filter(visibleAndEditable).forEach((element, index) => {
      if (isRadioControl(element)) {
        const key = element.name || element.id || `radio-${index}`;
        let group = radioGroups.get(key);
        if (!group) {
          group = {
            key,
            label: normalizeLabel(radioGroupLabel(element)),
            type: "radio",
            options: [],
            value: ""
          };
          radioGroups.set(key, group);
          fields.push(group);
        }
        group.options.push({
          value: element.value,
          text: normalizeLabel(fieldLabel(element))
        });
        if (element.checked) group.value = element.value;
        return;
      }

      const label = normalizeLabel(fieldLabel(element));
      const key = element.id || element.name || label || `${element.tagName.toLowerCase()}-${index}`;
      const options = element instanceof HTMLSelectElement
        ? Array.from(element.options).map((option) => ({
            value: option.value,
            text: option.text
          })).filter((option) => option.value !== "" || option.text)
        : [];

      fields.push({
        key,
        label,
        type: element instanceof HTMLSelectElement
          ? "select"
          : isCheckboxControl(element) ? "checkbox"
            : isCustomDropdown(element) ? "custom-select"
              : isContentEditableControl(element) ? "textarea" : (element.type || "text"),
        multiple: element instanceof HTMLSelectElement && element.multiple,
        options,
        frameUrl: location.href
      });
    });

    return fields;
  }

  function captureValues() {
    const values = {};

    for (const element of getFormControls()) {
      if (!visibleAndEditable(element)) continue;

      if (isRadioControl(element) && !element.checked) continue;

      const label = normalizeLabel(isRadioControl(element)
        ? radioGroupLabel(element)
        : fieldLabel(element));
      const key = isRadioControl(element)
        ? element.name || element.id
        : element.id || element.name;
      const value = controlValue(element);

      if (value !== "" && value !== null && value !== undefined) {
        if (key) values[key] = value;
        if (label) values[label] = value;
      }
    }
    return values;
  }

  function captureProfileValues() {
    const values = {};
    for (const element of getFormControls()) {
      if (!visibleAndEditable(element) || (isRadioControl(element) && !element.checked)) continue;
      const value = controlValue(element);
      if (value === "" || value === null || value === undefined) continue;

      const key = isRadioControl(element)
        ? element.name || element.id || radioGroupLabel(element)
        : element.id || element.name || normalizeLabel(fieldLabel(element));
      if (key) values[key] = value;
    }
    return values;
  }

  function cssSelectorFor(element) {
    if (element.id && document.getElementById(element.id) === element) {
      return `#${CSS.escape(element.id)}`;
    }

    const parts = [];
    let current = element;
    while (current && current.nodeType === Node.ELEMENT_NODE && current !== document.body) {
      let part = current.localName;
      const parent = current.parentElement;
      if (parent) {
        const sameTag = Array.from(parent.children)
          .filter((child) => child.localName === current.localName);
        if (sameTag.length > 1) part += `:nth-of-type(${sameTag.indexOf(current) + 1})`;
      }
      parts.unshift(part);
      current = parent;
    }
    return `body > ${parts.join(" > ")}`;
  }

  function formGroupFor(element) {
    const form = element.form || element.closest("form");
    const formIndex = form ? Array.from(document.forms).indexOf(form) : -1;
    const group = element.closest("fieldset, [role='group'], [role='radiogroup'], [formgroupname]");
    const legend = group?.querySelector("legend");
    const groupLabel = normalizeLabel(
      legend?.textContent
      || group?.getAttribute("aria-label")
      || group?.getAttribute("formgroupname")
      || ""
    );
    return {
      form: form?.id || form?.getAttribute("name") || (formIndex >= 0 ? `form-${formIndex + 1}` : ""),
      group: groupLabel || group?.id || ""
    };
  }

  function defaultFieldValue(element) {
    if (isCheckboxControl(element)) {
      const input = element instanceof HTMLInputElement
        ? element
        : element.querySelector("input[type='checkbox']");
      return input ? input.defaultChecked : element.getAttribute("aria-checked") === "true";
    }
    if (isRadioControl(element)) return element.defaultChecked ? element.value : undefined;
    if (element instanceof HTMLSelectElement) {
      const defaults = Array.from(element.options)
        .filter((option) => option.defaultSelected)
        .map((option) => element.multiple ? option.value : option.text);
      if (defaults.length) return element.multiple ? defaults : defaults[0];
      return element.multiple ? [] : "";
    }
    if (isContentEditableControl(element)) return element.textContent || "";
    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
      return element.defaultValue;
    }
    return "";
  }

  function getFormStructure() {
    return getFormControls().map((element, index) => {
      const label = normalizeLabel(fieldLabel(element));
      const type = element instanceof HTMLSelectElement
        ? "select"
        : isCheckboxControl(element) ? "checkbox"
          : isRadioControl(element) ? "radio"
            : isCustomDropdown(element) ? "custom-select"
              : isContentEditableControl(element) ? "contenteditable"
                : element.type || element.tagName.toLowerCase();
      const options = element instanceof HTMLSelectElement
        ? Array.from(element.options).map((option) => ({
            label: normalizeLabel(option.text),
            value: option.value,
            selected: option.selected,
            defaultSelected: option.defaultSelected,
            disabled: option.disabled
          }))
        : [];
      const radioValue = isRadioControl(element) && element.checked ? element.value : "";

      return {
        order: index,
        label,
        name: element.name || element.getAttribute("name") || "",
        id: element.id || "",
        placeholder: element.getAttribute("placeholder") || "",
        inputType: type,
        cssSelector: cssSelectorFor(element),
        currentValue: isRadioControl(element) ? radioValue : controlValue(element),
        defaultValue: defaultFieldValue(element),
        checked: isCheckboxControl(element) ? checkboxIsChecked(element)
          : isRadioControl(element) ? element.checked : undefined,
        multiple: element instanceof HTMLSelectElement && element.multiple,
        selectedOptions: element instanceof HTMLSelectElement
          ? Array.from(element.selectedOptions).map((option) => ({
              label: normalizeLabel(option.text),
              value: option.value
            }))
          : [],
        options,
        group: formGroupFor(element),
        fieldHints: fieldHints(element)
      };
    });
  }

  function findCapturedElement(field) {
    const selector = field.cssSelector || field.selector;
    if (selector) {
      try {
        const element = document.querySelector(selector);
        if (element) return element;
      } catch {
        // A stored selector may no longer be valid on the current page.
      }
    }
    if (field.id) {
      const element = document.getElementById(field.id);
      if (element) return element;
    }
    if (field.name) {
      const element = Array.from(document.getElementsByName(field.name))
        .find((candidate) => candidate.matches("input, textarea, select, mat-select, [role='combobox'], [contenteditable='true']"));
      if (element) return element;
    }
    const label = String(field.label || "").toLowerCase();
    return getFormControls().find((element) => fieldHints(element).toLowerCase().includes(label)) || null;
  }

  async function autofillProfile(profile, scope) {
    const values = { ...(profile.values || {}) };
    for (const field of profile.fields || []) {
      const element = findCapturedElement(field);
      if (!element) continue;

      const keys = [field.profileKey, field.id, field.name, field.label].filter(Boolean);
      let value = keys.map((key) => values[key]).find((candidate) => candidate !== undefined);
      if (value === undefined || value === "") value = field.currentValue;
      if ((value === undefined || value === "") && field.defaultValue !== undefined) {
        value = field.defaultValue;
      }
      if (value === undefined || value === "") continue;

      const currentKey = element.id || element.name;
      if (currentKey) values[currentKey] = value;
      const currentLabel = normalizeLabel(fieldLabel(element));
      if (currentLabel) values[currentLabel] = value;
    }
    return autofill(values, { scope });
  }

  async function saveDraft() {
    if (location.origin !== DRAFT_CAPTURE_ORIGIN) return;
    const storageArea = globalThis.chrome?.storage?.local;
    if (!storageArea) {
      warnExtensionContextInvalidated();
      return;
    }
    const values = captureValues();
    try {
      await storageArea.set({
        snapFillerDraft: {
          url: location.href,
          capturedAt: Date.now(),
          values
        }
      });
    } catch (error) {
      if (isExtensionContextInvalidated(error)) {
        warnExtensionContextInvalidated();
        return;
      }
      throw error;
    }
  }

  document.addEventListener("input", () => {
    clearTimeout(window.__snapFillerDraftTimer);
    window.__snapFillerDraftTimer = setTimeout(saveDraft, 300);
  }, true);

  document.addEventListener("change", () => {
    clearTimeout(window.__snapFillerDraftTimer);
    window.__snapFillerDraftTimer = setTimeout(saveDraft, 300);
  }, true);

  document.addEventListener("submit", () => {
    saveDraft();
  }, true);

  function selectDropdown(element, desired) {
    const wanted = (Array.isArray(desired) ? desired : [desired])
      .map((value) => String(value).trim().toLowerCase())
      .filter(Boolean);
    if (!wanted.length) {
      if (!element.multiple || !Array.isArray(desired)) return false;
      Array.from(element.options).forEach((option) => {
        option.selected = false;
      });
      dispatchInput(element);
      return true;
    }

    const findOption = (normalized) => {
      const exact = Array.from(element.options).find((option) =>
        option.value.trim().toLowerCase() === normalized
        || option.text.trim().toLowerCase() === normalized
      );
      if (exact) return exact;

      const partial = Array.from(element.options).filter((option) =>
        option.text.trim()
        && (option.text.trim().toLowerCase().includes(normalized)
          || normalized.includes(option.text.trim().toLowerCase()))
      );
      return partial.length === 1 ? partial[0] : null;
    };

    const matchedOptions = wanted.map(findOption);
    if (matchedOptions.some((option) => !option)) return false;

    if (element.multiple) {
      const selectedValues = new Set(matchedOptions.map((option) => option.value));
      Array.from(element.options).forEach((option) => {
        option.selected = selectedValues.has(option.value);
      });
    } else {
      element.value = matchedOptions[0].value;
    }
    dispatchInput(element);
    return true;
  }

  function visibleOption(option) {
    const style = getComputedStyle(option);
    const rect = option.getBoundingClientRect();
    return style.display !== "none"
      && style.visibility !== "hidden"
      && rect.width > 0
      && rect.height > 0;
  }

  function findDropdownOption(desired) {
    const normalized = normalizeLabel(desired).toLowerCase();
    const options = Array.from(document.querySelectorAll(
      "mat-option, [role='option'], [role='menuitem']"
    )).filter(visibleOption);

    const exact = options.find((option) => {
      const text = normalizeLabel(option.textContent || "").toLowerCase();
      const value = (option.getAttribute("value") || "").trim().toLowerCase();
      return text === normalized || value === normalized;
    });
    if (exact) return exact;

    const partial = options.filter((option) => {
      const text = normalizeLabel(option.textContent || "").toLowerCase();
      return text && (text.startsWith(normalized) || normalized.startsWith(text));
    });
    return partial.length === 1 ? partial[0] : null;
  }

  async function waitForDropdownOption(desired) {
    for (let attempt = 0; attempt < 20; attempt++) {
      const option = findDropdownOption(desired);
      if (option) return option;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return null;
  }

  async function selectCustomDropdown(element, desired) {
    if (!desired.trim()) return false;

    element.click();
    const option = await waitForDropdownOption(desired);
    if (!option) {
      element.click();
      return false;
    }

    option.click();
    await new Promise((resolve) => setTimeout(resolve, 100));
    return true;
  }

  function mappingKeyForField(hints, mappings = []) {
    const normalizedHints = hints.toLowerCase();
    const mapping = mappings.find((item) => {
      const label = String(item.fieldLabel || "").trim().toLowerCase();
      return label && (normalizedHints.includes(label) || label.includes(normalizedHints));
    });
    return mapping ? String(mapping.profileKey || "") : "";
  }

  function pickRandom(items) {
    return items[Math.floor(Math.random() * items.length)];
  }

  function selectableOptions(select) {
    const options = Array.from(select.options).filter((option) =>
      !option.disabled
      && option.value.trim() !== ""
      && !/^(select|choose|please select|--+)/i.test(option.text.trim())
    );
    return options.length ? options : Array.from(select.options).filter((option) => !option.disabled);
  }

  function selectRandomNativeDropdown(element) {
    const options = selectableOptions(element);
    if (!options.length) return false;
    if (element.multiple) {
      const selectedOptions = new Set();
      const count = Math.min(options.length, Math.floor(Math.random() * 3) + 1);
      while (selectedOptions.size < count) selectedOptions.add(pickRandom(options));
      Array.from(element.options).forEach((option) => {
        option.selected = selectedOptions.has(option);
      });
    } else {
      element.value = pickRandom(options).value;
    }
    dispatchInput(element);
    return true;
  }

  function visibleDropdownOptions(element) {
    const controlledIds = [
      element.getAttribute("aria-controls"),
      element.getAttribute("aria-owns")
    ].filter(Boolean).flatMap((value) => value.split(/\s+/));
    const controlled = controlledIds
      .map((id) => document.getElementById(id))
      .filter(Boolean);
    const roots = controlled.length ? controlled : [document];
    const selector = "mat-option, [role='option'], [role='menuitem'], .ant-select-item-option, .v-list-item";
    return roots.flatMap((root) => Array.from(root.querySelectorAll(selector)))
      .filter((option) => visibleOption(option)
        && option.getAttribute("aria-disabled") !== "true"
        && !option.disabled
        && normalizeLabel(option.textContent || "")
        && !/^(select|choose|please select|--+)/i.test(normalizeLabel(option.textContent || "")));
  }

  async function selectRandomCustomDropdown(element, fallbackValue) {
    element.click();
    let options = [];
    for (let attempt = 0; attempt < 20; attempt++) {
      options = visibleDropdownOptions(element);
      if (options.length) break;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }

    if (options.length) {
      pickRandom(options).click();
      await new Promise((resolve) => setTimeout(resolve, 50));
      dispatchInput(element);
      return true;
    }

    if (element instanceof HTMLInputElement && fallbackValue !== undefined) {
      setNativeValue(element, String(fallbackValue));
      dispatchInput(element);
      return true;
    }
    element.click();
    return false;
  }

  function formatDateForInput(dateValue, inputType) {
    if (inputType === "date") return dateValue;
    if (inputType === "datetime-local") return `${dateValue}T${String(Math.floor(Math.random() * 9) + 8).padStart(2, "0")}:00`;
    if (inputType === "month") return dateValue.slice(0, 7);
    if (inputType === "time") return `${String(Math.floor(Math.random() * 9) + 8).padStart(2, "0")}:00`;
    if (inputType === "week") {
      const date = new Date(`${dateValue}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() + 4 - (date.getUTCDay() || 7));
      const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
      const week = Math.ceil((((date - yearStart) / 86400000) + 1) / 7);
      return `${date.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
    }
    return dateValue;
  }

  function radioGroupFor(element) {
    const controls = element.form
      ? Array.from(element.form.elements)
      : Array.from(document.querySelectorAll("input[type='radio']"));
    return controls.filter((control) =>
      control instanceof HTMLInputElement
      && control.type === "radio"
      && control.name === element.name
      && (element.name || control === element)
    );
  }

  async function autofillGenerated(options = {}) {
    if (!globalThis.SnapFillerDataGenerator) throw new Error("The SnapFiller data generator was not loaded.");

    const dataset = globalThis.SnapFillerDataGenerator.createDataset(options.randomData || {});
    const mappings = Array.isArray(options.fieldMappings) ? options.fieldMappings : [];
    const elements = options.scope
      ? getScopedFormControls(options.scope)
      : getFormControls();
    const processedRadioGroups = new Set();
    let filled = 0;
    let skipped = 0;

    for (const element of elements) {
      if (!visibleAndEditable(element)) continue;
      if (element instanceof HTMLInputElement && ["password", "file"].includes(element.type)) {
        skipped++;
        continue;
      }

      const hints = fieldHints(element);
      const mappingKey = mappingKeyForField(hints, mappings);
      if (!options.forceRefill && options.skipNonEmpty && hasCurrentValue(element)) {
        skipped++;
        continue;
      }

      if (isRadioControl(element)) {
        const group = radioGroupFor(element).filter(visibleAndEditable);
        const groupKey = `${element.form ? Array.from(document.forms).indexOf(element.form) : "page"}:${element.name || element.id || elements.indexOf(element)}`;
        if (processedRadioGroups.has(groupKey)) continue;
        processedRadioGroups.add(groupKey);
        if (!group.length) {
          skipped++;
          continue;
        }
        const selected = pickRandom(group);
        if (!selected.checked) selected.click();
        dispatchInput(selected);
        filled++;
        continue;
      }

      if (element instanceof HTMLSelectElement) {
        if (selectRandomNativeDropdown(element)) filled++;
        else skipped++;
        continue;
      }

      const descriptor = {
        hints,
        type: element.type || element.getAttribute("role") || element.tagName.toLowerCase(),
        inputType: element instanceof HTMLInputElement
          ? element.type
          : isCheckboxControl(element) ? "checkbox"
          : element instanceof HTMLTextAreaElement || isContentEditableControl(element)
            ? "textarea" : element.getAttribute("role") || "",
        min: element.min || "",
        max: element.max || "",
        step: element.step || ""
      };
      const value = globalThis.SnapFillerDataGenerator.valueForField(descriptor, dataset, mappingKey);

      if (isCustomDropdown(element)) {
        if (await selectRandomCustomDropdown(element, value)) filled++;
        else skipped++;
      } else if (isCheckboxControl(element)) {
        setCheckboxChecked(element, value === true);
        if (checkboxIsChecked(element) === (value === true)) filled++;
        else skipped++;
      } else {
        const outputValue = ["date", "datetime-local", "month", "time", "week"].includes(descriptor.inputType)
          ? formatDateForInput(value, descriptor.inputType)
          : value;
        if (isContentEditableControl(element)) {
          element.textContent = String(outputValue);
          dispatchInput(element);
        } else {
          setNativeValue(element, String(outputValue));
          dispatchInput(element);
        }
        filled++;
      }
    }

    return { filled, skipped };
  }

  async function autofill(values, options = {}) {
    const elements = options.scope
      ? getScopedFormControls(options.scope)
      : getFormControls();
    let filled = 0;
    let skipped = 0;

    for (const element of elements) {
      if (!visibleAndEditable(element)) continue;

      const label = normalizeLabel(fieldLabel(element));
      const key = isRadioControl(element)
        ? element.name || element.id
        : element.id || element.name;
      const valueLabel = isRadioControl(element)
        ? normalizeLabel(radioGroupLabel(element))
        : label;
      const candidates = [key, valueLabel, label].filter(Boolean);
      const match = candidates
        .map((candidate) => values[candidate])
        .find((value) => value !== undefined && value !== null && value !== "");

      if (match === undefined) {
        skipped++;
        continue;
      }
      if (options.skipNonEmpty && hasCurrentValue(element)) {
        skipped++;
        continue;
      }

      if (element instanceof HTMLSelectElement) {
        if (selectDropdown(element, match)) filled++;
        else skipped++;
      } else if (isCustomDropdown(element)) {
        if (await selectCustomDropdown(element, String(match))) filled++;
        else skipped++;
      } else if (isCheckboxControl(element)) {
        const desired = match === true
          || match === 1
          || String(match).toLowerCase() === "true"
          || String(match) === "1";
        setCheckboxChecked(element, desired);
        if (checkboxIsChecked(element) === desired) filled++;
        else skipped++;
      } else if (isRadioControl(element)) {
        const desired = String(match).trim().toLowerCase();
        const selected = element.value.trim().toLowerCase() === desired
          || normalizeLabel(fieldLabel(element)).toLowerCase() === desired;
        if (selected) {
          if (!element.checked) element.click();
          dispatchInput(element);
          filled++;
        }
      } else {
        if (isContentEditableControl(element)) {
          element.textContent = String(match);
          dispatchInput(element);
        } else {
          setNativeValue(element, String(match));
          dispatchInput(element);
        }
        filled++;
      }
    }

    return { filled, skipped };
  }

  function getVisibleCheckboxes() {
    return getFormControls().filter((element) => {
      if (!isCheckboxControl(element)) return false;
      const nestedInput = element.querySelector("input[type='checkbox']");
      const disabled = element.disabled
        || element.getAttribute("aria-disabled") === "true"
        || nestedInput?.disabled;
      return !disabled && checkboxIsVisible(element);
    });
  }

  function checkboxIsVisible(element) {
    if (visibleOption(element)) return true;

    const labels = element.labels ? Array.from(element.labels) : [];
    const wrappers = [
      ...labels,
      element.closest("label, mat-checkbox, [role='checkbox'], [class*='checkbox']"),
      element.parentElement?.closest("label, mat-checkbox, [role='checkbox'], [class*='checkbox']")
    ].filter(Boolean);
    return wrappers.some(visibleOption);
  }

  function checkboxIsChecked(element) {
    const input = element instanceof HTMLInputElement
      ? element
      : element.querySelector("input[type='checkbox']");
    if (input) return input.checked;
    return element.getAttribute("aria-checked") === "true";
  }

  function setCheckboxChecked(element, checked) {
    if (checkboxIsChecked(element) !== checked) element.click();
  }

  function hasCurrentValue(element) {
    if (isCheckboxControl(element)) return checkboxIsChecked(element);
    if (isRadioControl(element)) {
      if (!element.name) return element.checked;
      const radioControls = element.form
        ? Array.from(element.form.elements)
        : Array.from(document.querySelectorAll("input[type='radio']"));
      return radioControls
        .filter((radio) => radio instanceof HTMLInputElement && radio.type === "radio")
        .some((radio) => radio.name === element.name && radio.checked);
    }
    if (element instanceof HTMLSelectElement) {
      return element.multiple
        ? element.selectedOptions.length > 0
        : element.value !== "";
    }
    const value = controlValue(element);
    return Array.isArray(value) ? value.length > 0 : String(value || "").trim() !== "";
  }

  function captureCheckboxValues() {
    const values = {};
    const checkboxes = getVisibleCheckboxes();
    let selected = 0;
    for (const element of checkboxes) {
      const label = normalizeLabel(fieldLabel(element));
      const key = element.id || element.name;
      const checked = checkboxIsChecked(element);
      if (checked) selected++;
      if (key) values[key] = checked;
      if (label) values[label] = checked;
    }
    return { values, total: checkboxes.length, selected };
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.action === "getFields") {
      sendResponse({ fields: getFields() });
      return true;
    }
    if (message.action === "getCapturedValues") {
      sendResponse({ values: captureValues() });
      return true;
    }
    if (message.action === "captureFormProfile") {
      sendResponse({
        fields: getFormStructure(),
        values: captureProfileValues(),
        url: location.href
      });
      return true;
    }
    if (message.action === "getCheckboxValues") {
      sendResponse(captureCheckboxValues());
      return true;
    }
    if (message.action === "autofill") {
      autofill(message.values || {}, message.options || {}).then(sendResponse);
      return true;
    }
    if (message.action === "autofillGenerated") {
      autofillGenerated(message.options || {})
        .then(sendResponse)
        .catch((error) => sendResponse({ error: error.message || "Generated autofill failed." }));
      return true;
    }
    if (message.action === "autofillProfile") {
      autofillProfile(message.profile || {}, message.scope)
        .then(sendResponse)
        .catch((error) => sendResponse({ error: error.message || "Could not fill the saved profile." }));
      return true;
    }
  });
})();
