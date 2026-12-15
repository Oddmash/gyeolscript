export type JsonDecodeFailure = {
  ok: false;
  error: { stage: "json"; code: "invalid_json"; message: string };
};

/**
 * Decodes text without assuming a data shape. Invalid JSON returns a stable
 * diagnostic without including the input text or Node's parser message.
 */
export function decodeJson(text: string): { ok: true; value: unknown } | JsonDecodeFailure {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return {
      ok: false,
      error: { stage: "json", code: "invalid_json", message: "Input is not valid JSON." },
    };
  }
}
