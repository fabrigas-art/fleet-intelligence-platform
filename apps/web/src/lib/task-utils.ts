const CUSTOM_TASKS_KEY = "fleet-custom-tasks";

export function loadCustomTaskTitles(storage: Pick<Storage, "getItem">): string[] {
  try {
    const stored: unknown = JSON.parse(storage.getItem(CUSTOM_TASKS_KEY) ?? "[]");
    return Array.isArray(stored) ? stored.filter((item): item is string => typeof item === "string" && item.trim().length > 0) : [];
  } catch {
    return [];
  }
}

export function saveCustomTaskTitles(titles: string[], storage: Pick<Storage, "setItem">): void {
  storage.setItem(CUSTOM_TASKS_KEY, JSON.stringify(titles));
}
