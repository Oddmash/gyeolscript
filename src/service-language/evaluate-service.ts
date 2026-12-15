import type { Expr, ServiceFunction, Statement } from "./parse-service.ts";
import { builtins, type ServiceValue } from "./service-builtins.ts";

/** Evaluates only checked functions with an independent scope and budget per invocation. */
export function evaluateService(
  functions: ReadonlyMap<string, ServiceFunction>,
  entry: ServiceFunction,
  args: readonly unknown[],
): ServiceValue {
  if (args.length !== entry.parameters.length) {
    throw new TypeError(`"${entry.name}" expects ${entry.parameters.length} arguments.`);
  }
  for (const [index, parameter] of entry.parameters.entries()) {
    if (typeof args[index] !== parameter.type) throw new TypeError(`Invalid host argument "${parameter.name}".`);
  }

  let remaining = 10_000;
  function spend() {
    if (--remaining < 0) throw new RangeError("Service execution exceeded its step budget.");
  }

  function invoke(fn: ServiceFunction, values: readonly ServiceValue[]): ServiceValue {
    const scope = new Map(fn.parameters.map(({ name }, index) => [name, values[index]]));
    const result = execute(fn.body, scope);
    if (result === undefined) throw new Error("Checked function did not return.");
    return result;
  }

  function evalExpr(expr: Expr, scope: ReadonlyMap<string, ServiceValue>): ServiceValue {
    spend();
    switch (expr.kind) {
      case "literal": return expr.value;
      case "name": return scope.get(expr.name)!;
      case "not": return !evalExpr(expr.value, scope);
      case "binary": {
        const left = evalExpr(expr.left, scope);
        const right = evalExpr(expr.right, scope);
        if (expr.op === "==") return left === right;
        const first = left as string;
        const second = right as string;
        if (first.length + second.length > 65_536) throw new RangeError("Service string exceeded its size limit.");
        return first + second;
      }
      case "record": return Object.fromEntries(expr.fields.map(({ key, value }) => [key, evalExpr(value, scope) as string]));
      case "call": {
        const values = expr.args.map((arg) => evalExpr(arg, scope));
        const builtin = builtins.get(expr.name);
        return builtin ? builtin.run(values) : invoke(functions.get(expr.name)!, values);
      }
    }
  }

  function execute(body: readonly Statement[], scope: Map<string, ServiceValue>): ServiceValue | undefined {
    for (const statement of body) {
      spend();
      if (statement.kind === "let") scope.set(statement.name, evalExpr(statement.value, scope));
      else if (statement.kind === "return") return evalExpr(statement.value, scope);
      else if (evalExpr(statement.condition, scope)) {
        const returned = execute(statement.body, new Map(scope));
        if (returned !== undefined) return returned;
      }
    }
    return undefined;
  }

  return invoke(entry, args as readonly ServiceValue[]);
}
