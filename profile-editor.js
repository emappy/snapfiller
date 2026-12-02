(() => {
  function createProfileEditor(options) {
    const {
      profileFields,
      createIconButton,
      iconPaths,
      fieldTypes,
      setStatus,
      displayProfileValue,
      parseProfileValue,
      normalizeProfileFieldType,
      getProfileEditorFields,
      getPendingCapture
    } = options;

    function createFieldLabel(text, control) {
      const label = document.createElement("label");
      label.append(document.createTextNode(text), control);
      return label;
    }

    function addProfileField(field = {}) {
      const row = document.createElement("article");
      row.className = "profile-field-card is-editing";
      row._profileMetadata = field.metadata || {};

      const dragHandle = createIconButton(
        `Reorder ${field.name || "field"}`,
        iconPaths.grip,
        "field-reorder-handle"
      );
      dragHandle.draggable = true;

      const preview = document.createElement("div");
      preview.className = "profile-field-preview";
      preview.hidden = true;
      const previewName = document.createElement("strong");
      const previewDivider = document.createElement("span");
      previewDivider.className = "profile-field-divider";
      previewDivider.setAttribute("aria-hidden", "true");
      const previewValue = document.createElement("span");
      previewValue.className = "profile-field-preview-value";
      const typeBadge = document.createElement("span");
      typeBadge.className = "field-type-badge";
      preview.append(previewName, previewDivider, previewValue, typeBadge);

      const controls = document.createElement("div");
      controls.className = "profile-field-controls";
      const nameInput = document.createElement("input");
      nameInput.type = "text";
      nameInput.value = field.name || "";
      nameInput.placeholder = "e.g. Property Name";
      nameInput.setAttribute("aria-label", "Field name");

      const typeSelect = document.createElement("select");
      typeSelect.setAttribute("aria-label", "Field type");
      fieldTypes.forEach((type) => {
        const option = document.createElement("option");
        option.value = type;
        option.textContent = type.replace(/(^|-)([a-z])/g, (_match, separator, letter) =>
          `${separator ? " " : ""}${letter.toUpperCase()}`
        );
        typeSelect.appendChild(option);
      });
      typeSelect.value = normalizeProfileFieldType(field.type);

      const valueLabel = document.createElement("div");
      valueLabel.className = "field-value-control";
      const valueTitle = document.createElement("span");
      valueTitle.className = "field-control-label";
      valueTitle.textContent = "Value to fill";
      const valueInput = document.createElement("input");
      valueInput.setAttribute("aria-label", "Value to fill");
      const valueTextarea = document.createElement("textarea");
      valueTextarea.rows = 3;
      valueTextarea.setAttribute("aria-label", "Value to fill");
      const checkboxLabel = document.createElement("label");
      checkboxLabel.className = "checkbox-label";
      const checkboxInput = document.createElement("input");
      checkboxInput.type = "checkbox";
      checkboxLabel.append(checkboxInput, document.createTextNode("Checked"));
      valueLabel.append(valueTitle, valueInput, valueTextarea, checkboxLabel);
      controls.append(
        createFieldLabel("Field name", nameInput),
        createFieldLabel("Field type", typeSelect),
        valueLabel
      );

      const actions = document.createElement("div");
      actions.className = "profile-field-actions";
      const editButton = createIconButton(
        `Edit ${field.name || "field"}`,
        iconPaths.edit
      );
      const deleteButton = createIconButton(
        `Delete ${field.name || "field"}`,
        iconPaths.delete,
        "danger"
      );
      actions.append(editButton, deleteButton);
      row.append(dragHandle, preview, controls, actions);
      profileFields.appendChild(row);

      let currentFieldValue = field.value === undefined ? "" : field.value;
      const readCurrentFieldValue = () => {
        if (typeSelect.value === "checkbox") return checkboxInput.checked;
        if (typeSelect.value === "textarea") return valueTextarea.value;
        return valueInput.value;
      };
      const updateValueControl = (preserveCurrent = false) => {
        if (preserveCurrent) currentFieldValue = readCurrentFieldValue();
        const type = typeSelect.value;
        valueInput.hidden = type === "checkbox" || type === "textarea";
        valueTextarea.hidden = type !== "textarea";
        checkboxLabel.hidden = type !== "checkbox";
        if (type === "checkbox") {
          checkboxInput.checked = typeof currentFieldValue === "boolean"
            ? currentFieldValue
            : currentFieldValue === "true";
        } else if (type === "textarea") {
          valueTextarea.value = displayProfileValue(currentFieldValue);
        } else {
          const inputType = ["number", "email", "date", "password", "tel", "url", "datetime-local", "time", "month"].includes(type)
            ? type
            : "text";
          valueInput.type = inputType;
          valueInput.value = displayProfileValue(currentFieldValue);
          valueInput.placeholder = type === "select" || type === "radio"
            ? "Enter the option value to select"
            : "Value to fill";
        }
      };
      typeSelect.value = normalizeProfileFieldType(field.type);
      updateValueControl();

      const updatePreview = () => {
        const fieldName = nameInput.value.trim() || "Unnamed field";
        const type = typeSelect.value;
        const value = type === "checkbox" ? (checkboxInput.checked ? "Checked" : "Not checked")
          : type === "textarea" ? valueTextarea.value
            : valueInput.value;
        previewName.textContent = fieldName;
        typeBadge.textContent = typeSelect.options[typeSelect.selectedIndex].textContent;
        previewValue.textContent = displayProfileValue(value) || "Not set";
        const isEditing = row.classList.contains("is-editing");
        const editLabel = isEditing ? `Finish editing ${fieldName}` : `Edit ${fieldName}`;
        editButton.setAttribute("aria-label", editLabel);
        editButton.title = editLabel;
        editButton.querySelector("path").setAttribute(
          "d",
          isEditing ? iconPaths.check : iconPaths.edit
        );
        editButton.classList.toggle("primary", isEditing);
        deleteButton.setAttribute("aria-label", `Delete ${fieldName}`);
        deleteButton.title = `Delete ${fieldName}`;
        dragHandle.setAttribute("aria-label", `Reorder ${fieldName}`);
        dragHandle.title = `Drag or use the arrow keys to reorder ${fieldName}`;
      };
      const setEditing = (isEditing) => {
        row.classList.toggle("is-editing", isEditing);
        preview.hidden = isEditing;
        controls.hidden = !isEditing;
        updatePreview();
        if (isEditing) nameInput.focus();
      };
      const moveRow = (direction) => {
        const adjacent = direction < 0 ? row.previousElementSibling : row.nextElementSibling;
        if (!adjacent) return;
        if (direction < 0) profileFields.insertBefore(row, adjacent);
        else profileFields.insertBefore(adjacent, row);
        dragHandle.focus();
        setStatus(`${nameInput.value.trim() || "Field"} moved ${direction < 0 ? "up" : "down"}.`);
      };

      typeSelect.addEventListener("change", () => {
        updateValueControl(true);
        updatePreview();
      });
      [nameInput, valueInput, valueTextarea, checkboxInput].forEach((control) => {
        control.addEventListener("input", updatePreview);
        control.addEventListener("change", updatePreview);
      });
      editButton.addEventListener("click", () => setEditing(!row.classList.contains("is-editing")));
      deleteButton.addEventListener("click", () => row.remove());
      dragHandle.addEventListener("keydown", (event) => {
        if (event.key === "ArrowUp") {
          event.preventDefault();
          moveRow(-1);
        } else if (event.key === "ArrowDown") {
          event.preventDefault();
          moveRow(1);
        }
      });
      dragHandle.addEventListener("dragstart", (event) => {
        row.classList.add("is-dragging");
        if (event.dataTransfer) {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", "");
        }
      });
      dragHandle.addEventListener("dragend", () => {
        row.classList.remove("is-dragging");
      });
      row.addEventListener("dragover", (event) => {
        const draggedRow = profileFields.querySelector(".is-dragging");
        if (!draggedRow || draggedRow === row) return;
        event.preventDefault();
        const insertAfter = event.clientY > row.getBoundingClientRect().top + row.offsetHeight / 2;
        profileFields.insertBefore(draggedRow, insertAfter ? row.nextSibling : row);
      });
      updatePreview();
      if (field.editing === false) setEditing(false);
      return row;
    }

    function renderProfileFields(profile = {}) {
      profileFields.replaceChildren();
      getProfileEditorFields(profile).forEach((field) => addProfileField({ ...field, editing: false }));
    }

    function collectProfileEditor() {
      const values = Object.create(null);
      const fields = [];
      const usedNames = new Set();
      const rows = Array.from(profileFields.querySelectorAll(".profile-field-card"));

      for (const [index, row] of rows.entries()) {
        const controls = row.querySelector(".profile-field-controls");
        const nameInput = controls.querySelector('input[aria-label="Field name"]');
        const typeSelect = controls.querySelector('select[aria-label="Field type"]');
        const name = nameInput.value.trim();
        const type = normalizeProfileFieldType(typeSelect.value);
        const value = type === "checkbox"
          ? controls.querySelector('input[type="checkbox"]').checked
          : type === "textarea"
            ? controls.querySelector("textarea").value
            : controls.querySelector('input[aria-label="Value to fill"]').value;
        if (!name && !value) continue;
        if (!name) throw new Error("Every profile field needs a name.");
        if (usedNames.has(name)) throw new Error(`The profile field "${name}" is duplicated.`);

        usedNames.add(name);
        if (type === "checkbox") {
          values[name] = value;
        } else if (type === "number") {
          const numericValue = Number(value);
          if (value !== "" && !Number.isFinite(numericValue)) {
            throw new Error(`Enter a valid number for "${name}".`);
          }
          values[name] = value === "" ? "" : numericValue;
        } else if (["select", "custom-select"].includes(type)) {
          values[name] = parseProfileValue(displayProfileValue(value));
        } else {
          values[name] = displayProfileValue(value);
        }
        const metadata = { ...row._profileMetadata };
        fields.push({
          ...metadata,
          order: index,
          label: name,
          profileKey: name,
          inputType: type,
          currentValue: values[name],
          ...(metadata.name ? {} : { name })
        });
      }

      if (!fields.length && !getPendingCapture()?.fields?.length) {
        throw new Error("Add at least one profile field.");
      }
      return { values, fields };
    }

    return { addProfileField, renderProfileFields, collectProfileEditor };
  }

  globalThis.SnapFillerProfileEditor = { createProfileEditor };
})();
