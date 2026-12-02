const datasetSelect = document.getElementById("datasets");
const datasetNameInput = document.getElementById("datasetName");
const fieldsContainer = document.getElementById("fields");
const statusElement = document.getElementById("status");
const newDatasetButton = document.getElementById("newDataset");
const addFieldButton = document.getElementById("addField");
const saveDatasetButton = document.getElementById("saveDataset");
const deleteDatasetButton = document.getElementById("deleteDataset");

const storageKey = "snapFillerDummyData";

function setStatus(message) {
  statusElement.textContent = message;
}

async function getDatasets() {
  const data = await SnapFillerStorage.local.get(storageKey);
  const datasets = data[storageKey];
  if (datasets === undefined) return {};
  if (datasets === null || typeof datasets !== "object" || Array.isArray(datasets)) {
    throw new Error("Saved dummy data has an invalid format. Stored data was preserved.");
  }
  return datasets;
}

async function renderDatasets(selectedName = "") {
  const datasets = await getDatasets();
  datasetSelect.replaceChildren();

  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "Choose a dataset";
  datasetSelect.appendChild(placeholder);

  Object.keys(datasets).sort().forEach((name) => {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    datasetSelect.appendChild(option);
  });

  datasetSelect.value = selectedName;
  deleteDatasetButton.disabled = !datasetSelect.value;
}

function addFieldRow(fieldName = "", fieldValue = "") {
  const row = document.createElement("div");
  row.className = "field-row";

  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.value = fieldName;
  nameInput.placeholder = "Field name";
  nameInput.setAttribute("aria-label", "Field name");

  const valueInput = document.createElement("input");
  valueInput.type = "text";
  valueInput.value = fieldValue;
  valueInput.placeholder = "Dummy value";
  valueInput.setAttribute("aria-label", `Value for ${fieldName || "field"}`);
  nameInput.addEventListener("input", () => {
    valueInput.setAttribute("aria-label", `Value for ${nameInput.value || "field"}`);
  });

  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.className = "danger";
  removeButton.textContent = "Remove";
  removeButton.setAttribute("aria-label", `Remove ${fieldName || "field"}`);
  removeButton.addEventListener("click", () => row.remove());

  row.append(nameInput, valueInput, removeButton);
  fieldsContainer.appendChild(row);
}

function renderFields(fields = []) {
  fieldsContainer.replaceChildren();
  fields.forEach((field) => addFieldRow(field.name, field.value));
}

function collectFields() {
  const rows = Array.from(fieldsContainer.querySelectorAll(".field-row"));
  const fields = [];
  const names = new Set();

  for (const row of rows) {
    const [nameInput, valueInput] = row.querySelectorAll("input");
    const name = nameInput.value.trim();
    const value = valueInput.value;
    if (!name && !value) continue;
    if (!name) throw new Error("Every value needs a field name.");

    const normalizedName = name.toLowerCase();
    if (names.has(normalizedName)) {
      throw new Error(`The field "${name}" appears more than once.`);
    }
    names.add(normalizedName);
    fields.push({ name, value });
  }

  if (!fields.length) throw new Error("Add at least one field and value.");
  return fields;
}

datasetSelect.addEventListener("change", async () => {
  const name = datasetSelect.value;
  datasetNameInput.value = name;
  deleteDatasetButton.disabled = !name;

  if (!name) {
    renderFields();
    setStatus("Create a dataset or choose a saved one.");
    return;
  }

  const datasets = await getDatasets();
  renderFields(datasets[name]?.fields || []);
  setStatus(`Loaded "${name}".`);
});

newDatasetButton.addEventListener("click", () => {
  datasetSelect.value = "";
  datasetNameInput.value = "";
  deleteDatasetButton.disabled = true;
  renderFields([{ name: "", value: "" }]);
  setStatus("Enter a name and add dummy values.");
  datasetNameInput.focus();
});

addFieldButton.addEventListener("click", () => {
  addFieldRow();
  fieldsContainer.lastElementChild?.querySelector("input")?.focus();
});

saveDatasetButton.addEventListener("click", async () => {
  try {
    const name = datasetNameInput.value.trim();
    if (!name) throw new Error("Enter a dataset name.");

    const fields = collectFields();
    const datasets = await getDatasets();
    if (datasets[name] && name !== datasetSelect.value
        && !window.confirm(`A dataset named "${name}" already exists. Replace it?`)) {
      return;
    }

    datasets[name] = { name, fields, updatedAt: Date.now() };
    await SnapFillerStorage.local.set({ [storageKey]: datasets });
    await renderDatasets(name);
    setStatus(`Saved "${name}" with ${fields.length} fields.`);
  } catch (error) {
    setStatus(error.message || "Could not save dataset.");
  }
});

deleteDatasetButton.addEventListener("click", async () => {
  const name = datasetSelect.value;
  if (!name || !window.confirm(`Delete the dataset "${name}"?`)) return;

  try {
    const datasets = await getDatasets();
    if (!datasets[name]) {
      await renderDatasets();
      setStatus("That dataset no longer exists.");
      return;
    }

    delete datasets[name];
    await SnapFillerStorage.local.set({ [storageKey]: datasets });
    await renderDatasets();
    datasetNameInput.value = "";
    renderFields();
    setStatus(`Deleted "${name}".`);
  } catch (error) {
    setStatus(error.message || "Could not delete dataset.");
  }
});

renderDatasets().catch((error) => {
  setStatus(error.message || "Could not load saved datasets.");
});
