export type ParsedEnvVar = {
  key: string;
  value: string;
};

/** Parse pasted .env text into key/value pairs (one field pair per line). */
export function parseEnvText(text: string): ParsedEnvVar[] {
  const rows: ParsedEnvVar[] = [];

  for (const rawLine of text.split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    if (line.startsWith("export ")) {
      line = line.slice(7).trim();
    }

    const eq = line.indexOf("=");
    if (eq <= 0) continue;

    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;

    rows.push({ key, value });
  }

  return rows;
}
