import type { ScalarType } from "./parse-service.ts";

export type Scalar = string | boolean;
export type ServiceValue = Scalar | Readonly<Record<string, string>>;

type Builtin = {
  parameters: readonly ScalarType[];
  returns: ScalarType;
  run(args: readonly ServiceValue[]): Scalar;
};

export const builtins: ReadonlyMap<string, Builtin> = new Map([
  ["trim", { parameters: ["string"], returns: "string", run: ([value]) => (value as string).trim() }],
  ["isSlug", { parameters: ["string"], returns: "boolean",
    run: ([value]) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value as string) }],
]);
