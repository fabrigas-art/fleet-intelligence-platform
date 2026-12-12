// Runtime validation coverage for fleet list filtering, pagination, and CSV export.
import { describe, expect, it } from "vitest";
import { createCsv, filterFleetRows, paginateRows, type FleetRow } from "./list-utils";

const rows: FleetRow[] = [
  { id: "VH-2", name: "Toyota Hilux", subtitle: "plate 2", secondary: "Amara", status: "Available" },
  { id: "VH-1", name: "Ford Transit", subtitle: "plate 1", secondary: "Jean-Paul", status: "Maintenance" },
  { id: "VH-3", name: "Isuzu Truck", subtitle: "plate 3", secondary: "Unassigned", status: "Retired" },
];

describe("fleet list behavior", () => {
  it("searches case-insensitively and combines status and favorite filters", () => {
    expect(filterFleetRows(rows, "TOYOTA", "Available", "all", [], false).map((row) => row.id)).toEqual(["VH-2"]);
    expect(filterFleetRows(rows, "", "All status", "favorites", ["VH-1"], false).map((row) => row.id)).toEqual(["VH-1"]);
    expect(filterFleetRows(rows, "", "All status", "archived", [], false).map((row) => row.id)).toEqual(["VH-3"]);
  });

  it("sorts without mutating its source and paginates safely", () => {
    const sorted = filterFleetRows(rows, "", "All status", "all", [], true);
    expect(sorted.map((row) => row.id)).toEqual(["VH-3", "VH-2", "VH-1"]);
    expect(rows.map((row) => row.id)).toEqual(["VH-2", "VH-1", "VH-3"]);
    expect(paginateRows(sorted, 2, 2).map((row) => row.id)).toEqual(["VH-1"]);
    expect(paginateRows(sorted, 0, 0).map((row) => row.id)).toEqual(["VH-3"]);
  });

  it("escapes quotes and prefixes spreadsheet formulas in CSV cells", () => {
    expect(createCsv([{ name: 'Fleet "A"', note: "=SUM(1,1)" }])).toBe('"name","note"\r\n"Fleet ""A""","\'=SUM(1,1)"');
    expect(createCsv([])).toBe("");
  });
});
