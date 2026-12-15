import { SourceError, type Position } from "../diagnostic.ts";
import type { Expr, ServiceFunction, Statement } from "./parse-service.ts";
import { builtins } from "./service-builtins.ts";
import { describes, typeLabel, type ServiceType } from "./service-types.ts";

function requireType(actual: ServiceType, expected: ServiceType, at: Position) {
  if (!describes(actual, expected)) {
    throw new SourceError(at, `Expected ${typeLabel(expected)}, received ${typeLabel(actual)}.`);
  }
}

/** Resolves and checks every function before a host can invoke a handler. */
export function checkService(functions: readonly ServiceFunction[]): ReadonlyMap<string, ServiceFunction> {
  const declarations = new Map<string, ServiceFunction>();
  for (const fn of functions) {
    if (declarations.has(fn.name) || builtins.has(fn.name)) {
      throw new SourceError(fn.at, `Duplicate function "${fn.name}".`);
    }
    declarations.set(fn.name, fn);
  }

  const checked = new Set<string>();
  const active = new Set<string>();
  function checkFunction(fn: ServiceFunction, callSite = fn.at) {
    if (checked.has(fn.name)) return;
    if (active.has(fn.name)) throw new SourceError(callSite, `Recursive call to "${fn.name}".`);
    active.add(fn.name);

    function typeOf(expr: Expr, scope: ReadonlyMap<string, ServiceType>): ServiceType {
      switch (expr.kind) {
        case "literal":
          if (typeof expr.value === "number") return "number";
          return typeof expr.value === "string" ? "string" : "boolean";
        case "name": {
          const type = scope.get(expr.name);
          if (!type) throw new SourceError(expr.at, `Unknown binding "${expr.name}".`);
          return type;
        }
        case "not":
          requireType(typeOf(expr.value, scope), "boolean", expr.value.at);
          return "boolean";
        case "binary": {
          const left = typeOf(expr.left, scope);
          const right = typeOf(expr.right, scope);
          if (expr.op === "+") {
            if (left !== "string" && left !== "number") {
              throw new SourceError(expr.left.at, "Addition requires strings or numbers.");
            }
            requireType(right, left, expr.right.at);
            return left;
          }
          if (left === "record" || typeof left === "object") throw new SourceError(expr.at, "Equality requires scalar values.");
          requireType(right, left, expr.right.at);
          return "boolean";
        }
        case "record": {
          const fields = new Map<string, ServiceType>();
          for (const { key, value } of expr.fields) {
            if (fields.has(key)) throw new SourceError(value.at, `Duplicate field "${key}".`);
            fields.set(key, typeOf(value, scope));
          }
          return { kind: "object", fields };
        }
        case "array": {
          let item: ServiceType = "never";
          for (const value of expr.values) {
            const type = typeOf(value, scope);
            if (describes(item, type)) item = type;
            else requireType(type, item, value.at);
          }
          return { kind: "array", item };
        }
        case "field": {
          const target = typeOf(expr.target, scope);
          const field = typeof target === "object" && target.kind === "object" && target.fields.get(expr.key);
          if (!field) throw new SourceError(expr.at, `Unknown field "${expr.key}".`);
          return field;
        }
        case "index": {
          const target = typeOf(expr.target, scope);
          if (typeof target !== "object" || target.kind !== "array") {
            throw new SourceError(expr.target.at, "Indexing requires an array.");
          }
          requireType(typeOf(expr.index, scope), "number", expr.index.at);
          return target.item;
        }
        case "call": {
          const local = declarations.get(expr.name);
          const builtin = builtins.get(expr.name);
          const signature = local ?? builtin;
          if (!signature) throw new SourceError(expr.at, `Unknown function "${expr.name}".`);
          const parameters = local ? local.parameters.map((parameter) => parameter.type) : builtin!.parameters;
          if (parameters.length !== expr.args.length) {
            throw new SourceError(expr.at, `"${expr.name}" expects ${parameters.length} arguments.`);
          }
          expr.args.forEach((arg, index) => requireType(typeOf(arg, scope), parameters[index], arg.at));
          if (local) checkFunction(local, expr.at);
          return signature.returns;
        }
      }
    }

    function block(body: readonly Statement[], scope: Map<string, ServiceType>): boolean {
      let returns = false;
      for (const statement of body) {
        if (returns) throw new SourceError(statement.at, "Unreachable statement.");
        if (statement.kind === "let") {
          if (scope.has(statement.name)) throw new SourceError(statement.at, `Duplicate binding "${statement.name}".`);
          scope.set(statement.name, typeOf(statement.value, scope));
        } else if (statement.kind === "if") {
          requireType(typeOf(statement.condition, scope), "boolean", statement.condition.at);
          block(statement.body, new Map(scope));
        } else {
          requireType(typeOf(statement.value, scope), fn.returns, statement.value.at);
          returns = true;
        }
      }
      return returns;
    }

    const scope = new Map<string, ServiceType>();
    for (const parameter of fn.parameters) {
      if (scope.has(parameter.name)) throw new SourceError(parameter.at, `Duplicate parameter "${parameter.name}".`);
      scope.set(parameter.name, parameter.type);
    }
    if (!block(fn.body, scope)) throw new SourceError(fn.at, `"${fn.name}" might complete without returning.`);
    active.delete(fn.name);
    checked.add(fn.name);
  }
  functions.forEach((fn) => checkFunction(fn));
  return declarations;
}
