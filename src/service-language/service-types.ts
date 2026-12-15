export type ServiceType = "string" | "boolean" | "number" | "record" | "never"
  | { kind: "array"; item: ServiceType }
  | { kind: "object"; fields: ReadonlyMap<string, ServiceType> };

export type ServiceValue = string | boolean | number
  | readonly ServiceValue[] | { readonly [field: string]: ServiceValue };

export function describes(actual: ServiceType, expected: ServiceType): boolean {
  if (actual === expected || actual === "never") return true;
  if (expected === "record" && typeof actual === "object" && actual.kind === "object") {
    return [...actual.fields.values()].every((type) => type === "string");
  }
  if (typeof actual !== "object" || typeof expected !== "object") return false;
  if (actual.kind === "array" && expected.kind === "array") return describes(actual.item, expected.item);
  if (actual.kind === "object" && expected.kind === "object") {
    return actual.fields.size === expected.fields.size && [...expected.fields].every(([key, type]) => {
      const field = actual.fields.get(key);
      return field !== undefined && describes(field, type);
    });
  }
  return false;
}

export function typeLabel(type: ServiceType): string {
  if (typeof type === "string") return type;
  if (type.kind === "array") return `${typeLabel(type.item)}[]`;
  return `{ ${[...type.fields].map(([key, field]) => `${key}: ${typeLabel(field)}`).join("; ")} }`;
}

export class ServiceInputError extends TypeError {
  readonly path: readonly (string | number)[];

  constructor(path: readonly (string | number)[], expected: string) {
    super(`Invalid host argument "${path[0]}", expected ${expected}.`);
    this.path = path;
  }
}

/** Checks JSON-shaped input against an entry parameter before evaluating service source. */
export function assertInput(value: unknown, type: ServiceType, path: readonly (number | string)[]): void {
  const invalid = () => new ServiceInputError(path, typeLabel(type));
  if (type === "number") {
    if (typeof value !== "number" || !Number.isFinite(value)) throw invalid();
  } else if (type === "string" || type === "boolean") {
    if (typeof value !== type) throw invalid();
  } else if (type === "never") {
    throw invalid();
  } else if (typeof type === "object" && type.kind === "array") {
    if (!Array.isArray(value)) throw invalid();
    for (let index = 0; index < value.length; index++) assertInput(value[index], type.item, [...path, index]);
  } else {
    if (value === null || typeof value !== "object" || Array.isArray(value) ||
      (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)) throw invalid();
    const entries = Object.getOwnPropertyDescriptors(value);
    if (type === "record") {
      for (const [key, entry] of Object.entries(entries)) assertInput(entry.value, "string", [...path, key]);
      return;
    }
    for (const [key, field] of type.fields) {
      assertInput(Object.hasOwn(entries, key) ? entries[key].value : undefined, field, [...path, key]);
    }
    for (const key of Object.keys(entries)) {
      if (!type.fields.has(key)) throw new ServiceInputError([...path, key], "a declared field");
    }
  }
}
