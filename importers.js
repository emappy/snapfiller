(() => {
  const decoder = new TextDecoder("utf-8");
  const MAX_IMPORT_FILE_SIZE = 10 * 1024 * 1024;
  const MAX_XLSX_EXPANDED_SIZE = 50 * 1024 * 1024;
  const PROFILE_NAME_HEADERS = new Set([
    "profile", "profile name", "profile_name", "record", "record name", "record_name"
  ]);

  function uniqueName(baseName, usedNames) {
    const name = String(baseName || "").trim() || "Imported profile";
    if (!usedNames.has(name.toLowerCase())) {
      usedNames.add(name.toLowerCase());
      return name;
    }

    let suffix = 2;
    let candidate = `${name} (${suffix})`;
    while (usedNames.has(candidate.toLowerCase())) {
      suffix++;
      candidate = `${name} (${suffix})`;
    }
    usedNames.add(candidate.toLowerCase());
    return candidate;
  }

  function profilesFromRows(rows) {
    const [headerRow, ...dataRows] = rows;
    if (!headerRow?.length) throw new Error("The file has no header row.");

    const headers = headerRow.map((value) => String(value ?? "").trim());
    const profileNameIndex = headers.findIndex((header) =>
      PROFILE_NAME_HEADERS.has(header.toLowerCase())
    );
    const usedNames = new Set();
    const profiles = Object.create(null);

    dataRows.forEach((row, index) => {
      if (!row.some((value) => String(value ?? "").trim())) return;

      const requestedName = profileNameIndex >= 0
        ? row[profileNameIndex]
        : `Imported ${index + 1}`;
      const name = uniqueName(requestedName, usedNames);
      const values = Object.create(null);
      headers.forEach((header, columnIndex) => {
        if (!header || columnIndex === profileNameIndex) return;
        values[header] = String(row[columnIndex] ?? "");
      });
      profiles[name] = { name, values, updatedAt: Date.now() };
    });

    if (!Object.keys(profiles).length) throw new Error("No profile rows were found in the file.");
    return profiles;
  }

  function normalizeProfileMap(input) {
    const profiles = Object.create(null);
    const usedNames = new Set();
    for (const [requestedName, source] of Object.entries(input)) {
      if (!source || typeof source !== "object" || Array.isArray(source)) continue;

      const name = uniqueName(source.name || requestedName, usedNames);
      const values = source.values && typeof source.values === "object"
        ? source.values
        : source;
      profiles[name] = {
        ...source,
        name,
        values,
        updatedAt: Date.now()
      };
    }
    if (!Object.keys(profiles).length) throw new Error("No valid profiles were found in the JSON file.");
    return profiles;
  }

  function profilesFromRecords(records) {
    const profiles = Object.create(null);
    const usedNames = new Set();
    records.forEach((record, index) => {
      if (!record || typeof record !== "object" || Array.isArray(record)) return;
      const nameKey = Object.keys(record).find((key) =>
        PROFILE_NAME_HEADERS.has(key.trim().toLowerCase())
      );
      const name = uniqueName(nameKey ? record[nameKey] : `Imported ${index + 1}`, usedNames);
      const values = Object.fromEntries(
        Object.entries(record).filter(([key]) => key !== nameKey)
      );
      if (Object.keys(values).length) {
        profiles[name] = { name, values, updatedAt: Date.now() };
      }
    });
    if (!Object.keys(profiles).length) throw new Error("No profile rows were found in the JSON file.");
    return profiles;
  }

  function parseJson(text) {
    const data = JSON.parse(text);
    if (Array.isArray(data)) {
      if (data.every((item) => item && typeof item === "object" && item.values && typeof item.values === "object")) {
        return normalizeProfileMap(Object.fromEntries(data.map((item, index) => [
          item.name || `Imported ${index + 1}`,
          item
        ])));
      }
      return profilesFromRecords(data);
    }

    if (!data || typeof data !== "object") {
      throw new Error("JSON must contain profiles or a list of records.");
    }

    const profileContainer = data.snapFillerProfiles || data.profiles || data.pemsProfiles;
    if (Array.isArray(profileContainer)) {
      return parseJson(JSON.stringify(profileContainer));
    }
    if (profileContainer && typeof profileContainer === "object") {
      return normalizeProfileMap(profileContainer);
    }
    if (data.values && typeof data.values === "object") {
      return normalizeProfileMap({ [data.name || "Imported profile"]: data });
    }
    return normalizeProfileMap({ [data.name || "Imported profile"]: { values: data.values || data } });
  }

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let value = "";
    let quoted = false;
    const input = text.replace(/^\uFEFF/, "");

    for (let index = 0; index < input.length; index++) {
      const char = input[index];
      if (quoted) {
        if (char === '"' && input[index + 1] === '"') {
          value += '"';
          index++;
        } else if (char === '"') {
          quoted = false;
        } else {
          value += char;
        }
      } else if (char === '"' && value === "") {
        quoted = true;
      } else if (char === ",") {
        row.push(value);
        value = "";
      } else if (char === "\n" || char === "\r") {
        if (char === "\r" && input[index + 1] === "\n") index++;
        row.push(value);
        rows.push(row);
        row = [];
        value = "";
      } else {
        value += char;
      }
    }

    if (quoted) throw new Error("CSV contains an unclosed quoted field.");
    if (value !== "" || row.length) {
      row.push(value);
      rows.push(row);
    }
    return profilesFromRows(rows);
  }

  function findEndOfCentralDirectory(bytes, view) {
    const minimumOffset = Math.max(0, bytes.length - 65557);
    for (let offset = bytes.length - 22; offset >= minimumOffset; offset--) {
      if (view.getUint32(offset, true) === 0x06054b50) return offset;
    }
    throw new Error("This Excel file is not a valid .xlsx workbook.");
  }

  function assertRange(bytes, offset, length, message) {
    if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length)
        || offset < 0 || length < 0 || offset + length > bytes.length) {
      throw new Error(message);
    }
  }

  async function inflateRaw(data, maxOutputSize) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("This browser cannot decompress .xlsx files. Use CSV or JSON instead.");
    }
    const stream = new Blob([data])
      .stream()
      .pipeThrough(new DecompressionStream("deflate-raw"));
    const reader = stream.getReader();
    const chunks = [];
    let outputSize = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      outputSize += value.byteLength;
      if (outputSize > maxOutputSize) {
        await reader.cancel();
        throw new Error("The expanded .xlsx workbook exceeds the 50 MiB limit.");
      }
      chunks.push(value);
    }

    const output = new Uint8Array(outputSize);
    let offset = 0;
    chunks.forEach((chunk) => {
      output.set(chunk, offset);
      offset += chunk.byteLength;
    });
    return output;
  }

  async function readZipEntries(fileBytes) {
    const view = new DataView(fileBytes.buffer, fileBytes.byteOffset, fileBytes.byteLength);
    const endOffset = findEndOfCentralDirectory(fileBytes, view);
    assertRange(fileBytes, endOffset, 22, "The Excel workbook has a malformed ZIP directory.");
    const entryCount = view.getUint16(endOffset + 10, true);
    let cursor = view.getUint32(endOffset + 16, true);
    let expandedSize = 0;
    const entries = new Map();

    for (let index = 0; index < entryCount; index++) {
      assertRange(fileBytes, cursor, 46, "The Excel workbook has a malformed ZIP directory.");
      if (view.getUint32(cursor, true) !== 0x02014b50) {
        throw new Error("The Excel workbook has a malformed ZIP directory.");
      }

      const method = view.getUint16(cursor + 10, true);
      const compressedSize = view.getUint32(cursor + 20, true);
      const uncompressedSize = view.getUint32(cursor + 24, true);
      const nameLength = view.getUint16(cursor + 28, true);
      const extraLength = view.getUint16(cursor + 30, true);
      const commentLength = view.getUint16(cursor + 32, true);
      const localHeaderOffset = view.getUint32(cursor + 42, true);
      assertRange(
        fileBytes,
        cursor,
        46 + nameLength + extraLength + commentLength,
        "The Excel workbook has a malformed ZIP directory."
      );
      const name = decoder.decode(fileBytes.subarray(cursor + 46, cursor + 46 + nameLength));

      assertRange(fileBytes, localHeaderOffset, 30, "The Excel workbook has a malformed ZIP entry.");
      if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) {
        throw new Error("The Excel workbook has a malformed ZIP entry.");
      }
      const localNameLength = view.getUint16(localHeaderOffset + 26, true);
      const localExtraLength = view.getUint16(localHeaderOffset + 28, true);
      const dataOffset = localHeaderOffset + 30 + localNameLength + localExtraLength;
      assertRange(fileBytes, dataOffset, compressedSize, "The Excel workbook has a malformed ZIP entry.");
      const compressed = fileBytes.subarray(dataOffset, dataOffset + compressedSize);
      if (uncompressedSize > MAX_XLSX_EXPANDED_SIZE - expandedSize) {
        throw new Error("The expanded .xlsx workbook exceeds the 50 MiB limit.");
      }

      if (method === 0) {
        if (compressedSize !== uncompressedSize) {
          throw new Error("The Excel workbook has a malformed ZIP entry.");
        }
        entries.set(name, compressed);
        expandedSize += uncompressedSize;
      } else if (method === 8) {
        const inflated = await inflateRaw(compressed, MAX_XLSX_EXPANDED_SIZE - expandedSize);
        if (inflated.byteLength !== uncompressedSize) {
          throw new Error("The Excel workbook has a malformed ZIP entry.");
        }
        entries.set(name, inflated);
        expandedSize += inflated.byteLength;
      } else {
        throw new Error(`Excel compression method ${method} is not supported.`);
      }

      cursor += 46 + nameLength + extraLength + commentLength;
    }
    return entries;
  }

  function parseXml(text) {
    const xml = new DOMParser().parseFromString(text, "application/xml");
    if (xml.querySelector("parsererror")) throw new Error("The Excel workbook contains invalid XML.");
    return xml;
  }

  function normalizeZipPath(path) {
    const parts = [];
    path.split("/").forEach((part) => {
      if (part === "..") parts.pop();
      else if (part && part !== ".") parts.push(part);
    });
    return parts.join("/");
  }

  function columnIndex(reference) {
    const letters = (reference.match(/^[A-Z]+/i) || [""])[0].toUpperCase();
    let result = 0;
    for (const letter of letters) result = result * 26 + letter.charCodeAt(0) - 64;
    return result - 1;
  }

  async function parseXlsx(file) {
    const entries = await readZipEntries(new Uint8Array(await file.arrayBuffer()));
    const readText = (path) => {
      const bytes = entries.get(path);
      return bytes ? decoder.decode(bytes) : null;
    };

    const workbookText = readText("xl/workbook.xml");
    if (!workbookText) throw new Error("The Excel workbook is missing its workbook index.");
    const workbook = parseXml(workbookText);
    const firstSheet = workbook.getElementsByTagNameNS("*", "sheet")[0];
    if (!firstSheet) throw new Error("The Excel workbook has no worksheets.");

    const relationshipId = firstSheet.getAttribute("r:id");
    const relationshipsText = readText("xl/_rels/workbook.xml.rels");
    let worksheetPath = "xl/worksheets/sheet1.xml";
    if (relationshipId && relationshipsText) {
      const relationships = parseXml(relationshipsText);
      const relationship = Array.from(relationships.getElementsByTagNameNS("*", "Relationship"))
        .find((item) => item.getAttribute("Id") === relationshipId);
      if (relationship) {
        const target = relationship.getAttribute("Target");
        worksheetPath = target.startsWith("/")
          ? normalizeZipPath(target)
          : normalizeZipPath(`xl/${target}`);
      }
    }

    const worksheetText = readText(worksheetPath);
    if (!worksheetText) throw new Error("The first worksheet could not be read.");
    const worksheet = parseXml(worksheetText);
    const sharedText = readText("xl/sharedStrings.xml");
    const sharedStrings = sharedText
      ? Array.from(parseXml(sharedText).getElementsByTagNameNS("*", "si")).map((item) =>
          Array.from(item.getElementsByTagNameNS("*", "t"))
            .map((textNode) => textNode.textContent || "")
            .join("")
        )
      : [];

    const rows = Array.from(worksheet.getElementsByTagNameNS("*", "row")).map((row) => {
      const cells = [];
      Array.from(row.getElementsByTagNameNS("*", "c")).forEach((cell) => {
        const index = columnIndex(cell.getAttribute("r") || "");
        const type = cell.getAttribute("t");
        let value = cell.getElementsByTagNameNS("*", "v")[0]?.textContent || "";
        if (type === "s") value = sharedStrings[Number(value)] || "";
        else if (type === "inlineStr") {
          value = Array.from(cell.getElementsByTagNameNS("*", "t"))
            .map((textNode) => textNode.textContent || "")
            .join("");
        } else if (type === "b") value = value === "1" ? "true" : "false";
        cells[index] = value;
      });
      return cells;
    });
    return profilesFromRows(rows);
  }

  async function importFile(file) {
    if (!file) throw new Error("Choose a data file first.");
    if (!Number.isSafeInteger(file.size) || file.size < 0) {
      throw new Error("The selected file has an invalid size.");
    }
    if (file.size > MAX_IMPORT_FILE_SIZE) {
      throw new Error("Choose a file smaller than 10 MiB.");
    }
    const extension = file.name.split(".").pop().toLowerCase();
    if (extension === "json") return parseJson(await file.text());
    if (extension === "csv") return parseCsv(await file.text());
    if (extension === "xlsx") return parseXlsx(file);
    throw new Error("Choose a JSON, CSV, or .xlsx file.");
  }

  globalThis.SnapFillerImporters = { importFile };
})();
