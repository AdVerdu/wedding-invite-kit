import { parseDocument } from "yaml";
import { err, ok, type Result } from "./errors";

const syntaxError = {
  path: "$",
  code: "yaml_syntax" as const,
  message: "Invalid YAML syntax.",
};

export function parseContentYaml(source: string): Result<unknown> {
  try {
    const document = parseDocument(source);
    if (document.errors.length > 0) {
      return err([syntaxError]);
    }
    return ok(document.toJS());
  } catch {
    return err([syntaxError]);
  }
}
