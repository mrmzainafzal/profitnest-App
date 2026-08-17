const SENSITIVE_PATTERNS: RegExp[] = [
  // Connection strings containing credentials (mysql://user:pass@host/...)
  /(mysql|mariadb|postgres|postgresql|mongodb|mongodb\+srv|redis|jdbc:\w*):\/\/[^\s"'`]+/gi,
  // Key=value credential assignments (password=..., token=..., secret=...)
  /(password|passwd|pwd|secret|api[_-]?key|authorization|bearer|token)\s*[=:]\s*[^\s,;"'`&]+/gi,
  // JWT and long key material (eyJ... header, sk-/pk- prefixed keys)
  /eyJ[A-Za-z0-9_\-.]{8,}/g,
  /(?:sk|pk)[_-][A-Za-z0-9_\-]{12,}/g,
];

/**
 * Safely convert a thrown value to a loggable string, redacting anything
 * that looks like credentials, tokens, or connection strings.
 * Never logs passwords, JWT secrets, database URLs, or auth tokens.
 */
export function sanitizeForLog(input: unknown): string {
  let raw: string;
  if (typeof input === "string") {
    raw = input;
  } else if (input instanceof Error) {
    raw = input.message || input.name;
  } else if (input && typeof input === "object") {
    try {
      raw = JSON.stringify(input);
    } catch {
      raw = "[unserializable object]";
    }
  } else {
    raw = String(input);
  }

  if (!raw) return raw;

  let output = raw;
  for (const pattern of SENSITIVE_PATTERNS) {
    output = output.replace(pattern, "[redacted]");
  }

  return output;
}