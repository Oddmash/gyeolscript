import { runArticlePilot } from "../pilot/run-article-pilot.ts";
import type { CheckedPilot } from "./check-pilot-source.ts";

/** Executes the checked slice. Validation failures return diagnostics and never produce cards. */
export function evaluatePilotSource(
  program: CheckedPilot,
  text: string,
  steps?: Parameters<typeof runArticlePilot>[1],
): ReturnType<typeof runArticlePilot> {
  switch (program.argument.kind) {
    case "validated":
      return runArticlePilot(text, steps);
  }
}
