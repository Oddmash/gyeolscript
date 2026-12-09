import type { PilotProgram, SourceSpan } from "./parse-pilot-source.ts";

export type CheckedPilot = PilotProgram<{ kind: "validated" }>;
export type CheckFailure = {
  ok: false;
  error: { stage: "static"; code: "unvalidated_input"; span: SourceSpan; message: string };
};

/** Rejects raw input at the card call without reading or evaluating any data. */
export function checkPilotSource(program: PilotProgram): { ok: true; value: CheckedPilot } | CheckFailure {
  const { argument, span } = program;
  if (argument.kind === "raw") {
    return {
      ok: false,
      error: {
        stage: "static",
        code: "unvalidated_input",
        span,
        message: "cards requires validated input. Pass validate(input).",
      },
    };
  }
  return { ok: true, value: { argument, span } };
}
