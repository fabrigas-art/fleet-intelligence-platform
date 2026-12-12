import { describe, expect, it } from "vitest";
import { loadCustomTaskTitles, saveCustomTaskTitles } from "./task-utils";

function createStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
}

describe("dashboard custom priorities", () => {
  it("saves and restores custom task titles", () => {
    const storage = createStorage();
    saveCustomTaskTitles(["Review pilot change"], storage);
    expect(loadCustomTaskTitles(storage)).toEqual(["Review pilot change"]);
  });

  it("ignores malformed and blank stored entries", () => {
    const storage = createStorage({ "fleet-custom-tasks": '["Task", "", null, 2]' });
    expect(loadCustomTaskTitles(storage)).toEqual(["Task"]);
    expect(loadCustomTaskTitles(createStorage({ "fleet-custom-tasks": "invalid" }))).toEqual([]);
  });
});
