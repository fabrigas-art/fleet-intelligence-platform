import type { Request } from "express";

export function getPagination(query: Request["query"]) {
  const page = Math.max(1, Number(query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 20));
  const sortOrder: "asc" | "desc" = query.sortOrder === "asc" ? "asc" : "desc";
  const search = typeof query.search === "string" ? query.search.trim().slice(0, 100) : "";
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize, sortOrder, search };
}
