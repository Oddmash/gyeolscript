import { checkPilotSource, type CheckFailure } from "./check-pilot-source.ts";
import { evaluatePilotSource } from "./evaluate-pilot-source.ts";
import { parsePilotSource, type ParseFailure } from "./parse-pilot-source.ts";

type PilotHostSteps = NonNullable<Parameters<typeof evaluatePilotSource>[2]> & {
  evaluate?: typeof evaluatePilotSource;
};

/**
 * Node entry point for the pilot. Parses and checks the source before touching
 * the JSON input. Optional steps let tests observe whether execution starts.
 */
export function runPilotSource(
  source: string,
  text: string,
  { evaluate = evaluatePilotSource, ...steps }: PilotHostSteps = {},
): ReturnType<typeof evaluatePilotSource> | ParseFailure | CheckFailure {
  const parsed = parsePilotSource(source);
  if (!parsed.ok) return parsed;

  const checked = checkPilotSource(parsed.value);
  if (!checked.ok) return checked;

  return evaluate(checked.value, text, steps);
}
