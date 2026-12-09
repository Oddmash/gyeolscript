import { ContractSourceError, type Declaration, type Name, type ValueType } from "./parse-contract.ts";

export type CheckedContract = ReadonlyMap<string, Declaration>;

/** Rejects duplicate declarations and members, unknown names and recursive contracts before data is opened. */
export function checkContract(declarations: readonly Declaration[]): CheckedContract {
  const checked = new Map<string, Declaration>();
  const fail = (name: Name, message: string): never => {
    throw new ContractSourceError("static", name.position, message);
  };
  for (const declaration of declarations) {
    if (checked.has(declaration.name.text)) {
      fail(declaration.name, `Duplicate declaration "${declaration.name.text}".`);
    }
    checked.set(declaration.name.text, declaration);
  }

  const complete = new Set<Declaration>();
  const visiting = new Set<Declaration>();

  function visit(declaration: Declaration): void {
    if (complete.has(declaration)) return;
    visiting.add(declaration);

    const seen = new Set<string>();
    function member(name: Name): void {
      if (seen.has(name.text)) fail(name, `Duplicate member "${name.text}".`);
      seen.add(name.text);
    }
    function typeReference(type: ValueType): void {
      if (type.kind !== "named") {
        typeReference(type.item);
        return;
      }
      const { name } = type;
      if (name.text === "string") return;
      const target = checked.get(name.text) ?? fail(name, `Unknown type "${name.text}".`);
      if (visiting.has(target)) fail(name, `Recursive contract "${name.text}" is unsupported.`);
      visit(target);
    }

    if (declaration.kind === "record") {
      for (const field of declaration.fields) {
        member(field.name);
        typeReference(field.type);
      }
    } else {
      for (const value of declaration.values) member(value);
    }
    visiting.delete(declaration);
    complete.add(declaration);
  }

  for (const declaration of declarations) visit(declaration);
  return checked;
}
