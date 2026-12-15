import { checkService } from "./check-service.ts";
import { evaluateService } from "./evaluate-service.ts";
import { parseService } from "./parse-service.ts";

/** Compiles trusted local service source once. Each call validates host arguments and starts fresh. */
export function compileService(source: string) {
  const checked = checkService(parseService(source));
  return (name: string) => {
    const entry = checked.get(name);
    if (!entry) throw new Error(`Unknown service entry "${name}".`);
    return (...args: unknown[]) => evaluateService(checked, entry, args);
  };
}
