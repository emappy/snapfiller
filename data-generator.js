(() => {
  const people = [
    { first: "Abebe", last: "Kebede" },
    { first: "Hana", last: "Bekele" },
    { first: "Dawit", last: "Tesfaye" },
    { first: "Selamawit", last: "Tadesse" },
    { first: "Mekdes", last: "Alemu" },
    { first: "Samuel", last: "Worku" },
    { first: "Liya", last: "Haile" },
    { first: "Nati", last: "Girma" },
    { first: "Mimi", last: "Abebe" },
    { first: "Daniel", last: "Assefa" }
  ];
  const companies = [
    "Blue Nile Properties",
    "Summit Living Group",
    "Horizon Property Partners",
    "Aster Urban Developments",
    "Cedar Realty Ethiopia"
  ];
  const propertyNames = [
    "Sunrise Apartment",
    "Bole Heights Residence",
    "Luna Garden Homes",
    "Summit View Apartments",
    "Blue Nile Court"
  ];
  const locations = [
    "Bole, Addis Ababa",
    "Kazanchis, Addis Ababa",
    "Kirkos, Addis Ababa",
    "Sar Bet, Addis Ababa",
    "CMC, Addis Ababa"
  ];
  const propertyTypes = ["Apartment", "Condominium", "Office", "Mixed-use"];
  const descriptions = [
    "Modern property with secure access, convenient transport, and nearby services.",
    "Well-maintained building with bright spaces and practical shared facilities.",
    "Recently updated property in a growing neighborhood close to shops and transit.",
    "Comfortable residential community with on-site parking and landscaped areas."
  ];
  let generation = 0;

  function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function pick(items) {
    return items[randomInt(0, items.length - 1)];
  }

  function configuredRange(settings, minKey, maxKey, defaultMin, defaultMax) {
    const min = settings[minKey] === undefined ? defaultMin : settings[minKey];
    const max = settings[maxKey] === undefined ? defaultMax : settings[maxKey];
    if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min < 0 || max < 0) {
      throw new Error("Random data ranges must contain non-negative whole numbers.");
    }
    if (min > max) throw new Error(`${minKey} cannot be greater than ${maxKey}.`);
    return { min, max };
  }

  function createDataset(settings = {}) {
    if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
      throw new Error("Random data settings must be an object.");
    }
    const units = configuredRange(settings, "unitCountMin", "unitCountMax", 12, 72);
    const propertyValue = configuredRange(
      settings,
      "estimatedValueMin",
      "estimatedValueMax",
      8500000,
      42000000
    );
    generation++;
    const person = pick(people);
    const timestamp = Date.now().toString(36);
    const token = `${timestamp}${generation.toString(36)}${randomInt(100, 999)}`;
    const estimatedValue = randomInt(propertyValue.min, propertyValue.max);
    const location = pick(locations);

    return {
      firstName: person.first,
      lastName: person.last,
      fullName: `${person.first} ${person.last}`,
      email: `${person.first}.${person.last}.${token}@example.test`.toLowerCase(),
      phone: `+251 900 ${randomInt(100, 999)} ${randomInt(100, 999)}`,
      company: pick(companies),
      propertyName: pick(propertyNames),
      propertyId: `SNAP-${token.toUpperCase()}`,
      propertyType: pick(propertyTypes),
      location,
      address: `House ${randomInt(10, 240)}, ${location}`,
      unitCount: randomInt(units.min, units.max),
      estimatedValue,
      description: pick(descriptions),
      date: randomDate(""),
      _token: token
    };
  }

  function randomDate(hints, minValue, maxValue) {
    const now = new Date();
    let min = minValue ? new Date(minValue) : new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let max = maxValue ? new Date(maxValue) : new Date(now.getFullYear() + 1, now.getMonth(), now.getDate());
    if (/birth|dob|birthday|date of birth/i.test(hints)) {
      min = new Date(now.getFullYear() - 75, now.getMonth(), now.getDate());
      max = new Date(now.getFullYear() - 18, now.getMonth(), now.getDate());
    }

    if (!Number.isFinite(min.getTime())) min = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (!Number.isFinite(max.getTime())) max = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate());
    if (min.getTime() > max.getTime()) [min, max] = [max, min];
    const day = randomInt(
      Math.ceil(min.getTime() / 86400000),
      Math.floor(max.getTime() / 86400000)
    );
    return new Date(day * 86400000).toISOString().slice(0, 10);
  }

  function numberForField(field, hints, dataset) {
    const minAttribute = Number(field.min);
    const maxAttribute = Number(field.max);
    const min = field.min !== "" && Number.isFinite(minAttribute) ? minAttribute : 0;
    const max = field.max !== "" && Number.isFinite(maxAttribute) ? maxAttribute : 100000000;
    let value;

    if (/unit|room|bed|quantity|count|number of/i.test(hints)) value = dataset.unitCount;
    else if (/age/i.test(hints)) value = randomInt(21, 64);
    else if (/price|cost|value|amount|budget|salary|rent|currency|deposit/i.test(hints)) {
      value = dataset.estimatedValue;
    } else if (/year/i.test(hints)) value = randomInt(2018, new Date().getFullYear());
    else value = randomInt(1, 100);

    value = Math.min(max, Math.max(min, value));
    const step = Number(field.step);
    if (Number.isFinite(step) && step > 0) {
      value = min + Math.round((value - min) / step) * step;
      value = Math.min(max, Math.max(min, value));
    }
    return value;
  }

  function valueForField(field, dataset, mappingKey = "") {
    const hints = `${field.hints || ""} ${mappingKey}`.toLowerCase();
    const inputType = (field.inputType || field.type || "").toLowerCase();

    if (inputType === "checkbox") {
      if (/consent|terms|privacy|agreement|accept|authorize|legal/i.test(hints)) return false;
      return Math.random() < 0.4;
    }
    if (inputType === "email" || /e-?mail/i.test(hints)) return dataset.email;
    if (inputType === "tel" || /phone|mobile|telephone|fax/i.test(hints)) return dataset.phone;
    if (["date", "datetime-local", "month", "time", "week"].includes(inputType)) {
      return randomDate(hints, field.min, field.max);
    }
    if (inputType === "number" || inputType === "range") {
      return numberForField(field, hints, dataset);
    }
    if (inputType === "url" || /website|web site|url/i.test(hints)) {
      return `https://www.${dataset.company.toLowerCase().replace(/[^a-z0-9]+/g, "")}.example.test`;
    }
    if (/property.?type|building.?type|asset.?type|category/i.test(hints)) return dataset.propertyType;
    if (/property.?id|building.?id|asset.?id|reference.?number|record.?id/i.test(hints)) return dataset.propertyId;
    if (/property.?name|building.?name|asset.?name|residence|complex.?name/i.test(hints)) return dataset.propertyName;
    if (/company|organization|employer|business|owner.?company/i.test(hints)) return dataset.company;
    if (/unit|room|bed|quantity|count|number of/i.test(hints)) return dataset.unitCount;
    if (/price|cost|estimated.?value|amount|budget|salary|rent|currency|deposit/i.test(hints)) {
      return dataset.estimatedValue;
    }
    if (/description|details|notes|comment|summary|about/i.test(hints)) return dataset.description;
    if (/address|street/i.test(hints)) return dataset.address;
    if (/location|city|region|province|state|country|area|sub.?city|woreda/i.test(hints)) {
      return dataset.location;
    }
    if (/postal|zip.?code/i.test(hints)) return String(randomInt(1000, 9999));
    if (/first.?name|given.?name/i.test(hints)) return dataset.firstName;
    if (/last.?name|sur.?name|family.?name/i.test(hints)) return dataset.lastName;
    if (/owner|contact.?name|full.?name|person.?name|(^|\\W)name($|\\W)/i.test(hints)) {
      return dataset.fullName;
    }
    if (/identifier|(^|\\W)id($|\\W)|code|reference/i.test(hints)) return `QA-${dataset._token.toUpperCase()}`;
    if (/date|start|end|created|updated|expiry|expiration/i.test(hints)) {
      return randomDate(hints, field.min, field.max);
    }
    if (/status/i.test(hints)) return "Active";
    if (/gender/i.test(hints)) return pick(["Female", "Male"]);
    return `Test ${pick(["record", "entry", "sample"])} ${dataset._token.slice(-5)}`;
  }

  globalThis.SnapFillerDataGenerator = { createDataset, randomDate, valueForField };
})();
