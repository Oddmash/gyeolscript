import type { ServiceType, ServiceValue } from "./service-types.ts";

type Builtin = {
  parameters: readonly ServiceType[];
  returns: ServiceType;
  run(args: readonly ServiceValue[]): ServiceValue;
};

export const builtins: ReadonlyMap<string, Builtin> = new Map([
  ["trim", { parameters: ["string"], returns: "string", run: ([value]) => (value as string).trim() }],
  ["isSlug", { parameters: ["string"], returns: "boolean",
    run: ([value]) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value as string) }],
]);
