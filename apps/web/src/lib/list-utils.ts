export type FleetRow = {
  id: string;
  name: string;
  subtitle: string;
  secondary: string;
  status: string;
};

export function filterFleetRows<T extends FleetRow>(rows: T[], query: string, status: string, tab: string, favorites: string[], descending: boolean): T[] {
  const term = query.trim().toLowerCase();
  return rows
    .filter((row) => `${row.id} ${row.name} ${row.subtitle} ${row.secondary}`.toLowerCase().includes(term))
    .filter((row) => status === "All status" || row.status === status)
    .filter((row) => tab !== "favorites" || favorites.includes(row.id))
    .filter((row) => tab !== "archived" || row.status === "Archived" || row.status === "Retired")
    .sort((a, b) => descending ? b.id.localeCompare(a.id) : a.id.localeCompare(b.id));
}

export function paginateRows<T>(rows: T[], page: number, pageSize: number): T[] {
  const safePageSize = Math.max(1, Math.floor(pageSize));
  const safePage = Math.max(1, Math.floor(page));
  return rows.slice((safePage - 1) * safePageSize, safePage * safePageSize);
}

export function createCsv(records: Array<Record<string, unknown>>): string {
  if (!records.length) return "";
  const keys = [...new Set(records.flatMap((record) => Object.keys(record)))];
  const escape = (input: unknown) => {
    let value = input instanceof Date ? input.toISOString() : typeof input === "object" && input !== null ? JSON.stringify(input) : String(input ?? "");
    if (/^[=+\-@\t\r]/.test(value)) value = `'${value}`;
    return `"${value.replaceAll("\"", "\"\"")}"`;
  };
  return [keys.map(escape).join(","), ...records.map((record) => keys.map((key) => escape(record[key])).join(","))].join("\r\n");
}
