import { FormEvent, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownUp, ArrowRight, Download, Plus, Search, SlidersHorizontal, Truck, UsersRound, Route, Fuel, Wrench, CalendarClock, Files, ChartNoAxesCombined, FileBarChart, Sparkles, ClipboardList, Bell, Settings2, Map, ChevronLeft, ChevronRight, Star, X } from "lucide-react";
import { CircleMarker, MapContainer, Popup, TileLayer } from "react-leaflet";
import { fleetVehicles } from "../data/demo";
import { useLocation, useNavigate } from "react-router-dom";
import { apiRequest } from "../lib/api";
import { createCsv, filterFleetRows, paginateRows } from "../lib/list-utils";
import { notifyUser } from "../lib/notice";
import { useAuth } from "../store/auth";

type VehicleApiRecord = { id: string; plateNumber: string; make: string; model: string; status: string; healthScore: number; fuelLevelPercent?: number | null; driverAssignments: Array<{ driver: { user?: { firstName: string; lastName: string } | null } }> };
type DriverApiRecord = { id: string; employeeNumber: string; safetyScore: number; status: string; licenseClass: string; licenseExpiresAt?: string | null; user?: { firstName: string; lastName: string; email: string } | null; assignments: Array<{ vehicle: { plateNumber: string; status: string } }> };
type PageResponse<T> = { data: T[]; pagination: { total: number } };
type Row = { id: string; name: string; subtitle: string; detailId?: string; secondary: string; status: string; health: string; extra: string };
type CreateKind = "vehicle" | "trip" | "fuel" | "maintenance" | "workOrder";

const definitions: Record<string, { title: string; description: string; action?: string; icon: typeof Truck }> = {
  "/vehicles": { title: "Vehicles", description: "Manage your fleet, assignments, documents, and vehicle health.", action: "Add vehicle", icon: Truck },
  "/drivers": { title: "Drivers", description: "Driver profiles, assignments, safety, and performance.", icon: UsersRound },
  "/trips": { title: "Trips & dispatch", description: "Plan, assign, and monitor trips across your operation.", action: "Create trip", icon: Route },
  "/map": { title: "Live map", description: "Track fleet activity and active trips in real time.", icon: Map },
  "/fuel": { title: "Fuel management", description: "Monitor fuel spend, consumption, and efficiency.", action: "Add fuel record", icon: Fuel },
  "/garage": { title: "Garage", description: "Work orders, repairs, parts, and garage operations.", action: "New work order", icon: Wrench },
  "/maintenance": { title: "Maintenance", description: "Schedule service and stay ahead of vehicle downtime.", action: "Schedule service", icon: CalendarClock },
  "/documents": { title: "Documents", description: "Keep vehicle and driver documents organized and current.", icon: Files },
  "/analytics": { title: "Analytics", description: "Understand fleet performance, cost, and utilization.", icon: ChartNoAxesCombined },
  "/reports": { title: "Reports", description: "Create and export operational and financial reports.", icon: FileBarChart },
  "/assistant": { title: "AI assistant", description: "Ask natural-language questions about fleet operations.", icon: Sparkles },
  "/audit": { title: "Audit logs", description: "Review important actions taken across your organization.", icon: ClipboardList },
  "/notifications": { title: "Notifications", description: "Review critical alerts and updates from your fleet.", icon: Bell },
  "/settings": { title: "Settings", description: "Manage organization preferences, users, roles, and access.", icon: Settings2 },
};

const demoDrivers = [
  { id: "DR-104", name: "Amara Niyonzima", email: "amara.n@northstar.example", license: "Class B · Valid", assigned: "VH-2048", score: "96", status: "On trip" },
  { id: "DR-087", name: "Jean-Paul Uwase", email: "jean-paul.u@northstar.example", license: "Class C · Valid", assigned: "VH-1932", score: "91", status: "Available" },
  { id: "DR-116", name: "Eric Habimana", email: "eric.h@northstar.example", license: "Class C · Valid", assigned: "VH-1751", score: "78", status: "On trip" },
  { id: "DR-052", name: "Claudine Mukamana", email: "claudine.m@northstar.example", license: "Class B · Renew soon", assigned: "—", score: "89", status: "Available" },
];
const moduleEndpoints: Record<string, string> = {
  "/trips": "/trips",
  "/fuel": "/fuel",
  "/garage": "/work-orders",
  "/maintenance": "/maintenance",
  "/documents": "/documents",
  "/reports": "/reports",
  "/audit": "/audit-logs",
  "/notifications": "/notifications",
};

function readFavorites() {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem("fleet-favorites") ?? "[]");
    return Array.isArray(saved) && saved.every((item) => typeof item === "string") ? saved as string[] : [];
  } catch {
    return [];
  }
}

function saveCsv(filename: string, records: Array<Record<string, unknown>>) {
  const content = createCsv(records);
  if (!content) {
    notifyUser("There are no records to export yet.");
    return;
  }
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
  notifyUser("CSV export downloaded.");
}

export default function ModulePage() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const definition = definitions[pathname] ?? definitions["/vehicles"];
  const Icon = definition.icon;
  const isVehicles = pathname === "/vehicles";
  const isDrivers = pathname === "/drivers";
  const isList = isVehicles || isDrivers;
  const accessToken = useAuth((state) => state.accessToken);
  const params = new URLSearchParams(search);
  const initialQuery = params.get("vehicleId") ?? "";
  const [query, setQuery] = useState(initialQuery);
  const [filter, setFilter] = useState("All status");
  const [tab, setTab] = useState("all");
  const [page, setPage] = useState(1);
  const [sortDescending, setSortDescending] = useState(false);
  const [favorites, setFavorites] = useState(readFavorites);
  const [createOpen, setCreateOpen] = useState(false);
  const [assistantPrompt, setAssistantPrompt] = useState("");
  const [assistantBusy, setAssistantBusy] = useState(false);
  const [assistantResult, setAssistantResult] = useState("");
  const [assistantError, setAssistantError] = useState("");
  const [selectedDriver, setSelectedDriver] = useState<Row | null>(null);
  useEffect(() => {
    setQuery(params.get("vehicleId") ?? "");
    setPage(1);
  }, [pathname, search]);

  const vehicleQuery = useQuery({
    queryKey: ["vehicles", isVehicles ? query : ""],
    queryFn: () => apiRequest<PageResponse<VehicleApiRecord>>(`/vehicles?pageSize=100&search=${encodeURIComponent(isVehicles ? query : "")}`),
    enabled: Boolean(accessToken) && (isVehicles || ["/fuel", "/maintenance", "/trips", "/garage"].includes(pathname)),
  });
  const driverQuery = useQuery({
    queryKey: ["drivers", isDrivers ? query : ""],
    queryFn: () => apiRequest<PageResponse<DriverApiRecord>>(`/drivers?pageSize=100&search=${encodeURIComponent(isDrivers ? query : "")}`),
    enabled: Boolean(accessToken) && (isDrivers || pathname === "/trips"),
  });
  const moduleEndpoint = moduleEndpoints[pathname];
  const recordsQuery = useQuery({
    queryKey: ["module-records", pathname],
    queryFn: () => apiRequest<PageResponse<Record<string, unknown>>>(`${moduleEndpoint}?pageSize=100`),
    enabled: Boolean(accessToken && moduleEndpoint),
  });
  const moduleRecords = (recordsQuery.data?.data ?? []).filter((record) => {
    const vehicleId = params.get("vehicleId");
    if (!vehicleId) return true;
    const vehicle = record.vehicle && typeof record.vehicle === "object" ? record.vehicle as { id?: string } : undefined;
    return record.vehicleId === vehicleId || vehicle?.id === vehicleId;
  });

  const allRows = useMemo<Row[]>(() => {
    if (isVehicles) {
      if (accessToken && vehicleQuery.data) return vehicleQuery.data.data.map((vehicle) => {
        const driver = vehicle.driverAssignments[0]?.driver.user;
        const statuses: Record<string, string> = { AVAILABLE: "Available", ON_TRIP: "On trip", MAINTENANCE: "Maintenance", OFFLINE: "Offline", RETIRED: "Retired" };
        return { id: vehicle.plateNumber, name: `${vehicle.make} ${vehicle.model}`, subtitle: vehicle.id, detailId: vehicle.id, secondary: driver ? `${driver.firstName} ${driver.lastName}` : "Unassigned", status: statuses[vehicle.status] ?? vehicle.status, health: `${vehicle.healthScore}%`, extra: `${vehicle.fuelLevelPercent ?? 0}%` };
      });
      if (accessToken && vehicleQuery.isError) return [];
      return fleetVehicles.map((vehicle) => ({ id: vehicle.id, name: vehicle.model, subtitle: vehicle.plate, detailId: vehicle.id, secondary: vehicle.driver, status: vehicle.status, health: `${vehicle.health}%`, extra: `${vehicle.fuel}%` }));
    }
    if (isDrivers) {
      if (accessToken && driverQuery.data) return driverQuery.data.data.map((driver) => ({
        id: driver.employeeNumber,
        name: driver.user ? `${driver.user.firstName} ${driver.user.lastName}` : "Unlinked driver",
        subtitle: driver.user?.email ?? driver.id,
        detailId: driver.id,
        secondary: driver.assignments[0]?.vehicle.plateNumber ?? "—",
        status: driver.status !== "ACTIVE" ? "Archived" : driver.assignments[0]?.vehicle.status === "ON_TRIP" ? "On trip" : "Available",
        health: `${driver.safetyScore}`,
        extra: `${driver.licenseClass} · ${driver.licenseExpiresAt ? new Date(driver.licenseExpiresAt).toLocaleDateString() : "License on file"}`,
      }));
      if (accessToken && driverQuery.isError) return [];
      return demoDrivers.map((driver) => ({ id: driver.id, name: driver.name, subtitle: driver.email, secondary: driver.assigned, status: driver.status, health: driver.score, extra: driver.license }));
    }
    return [];
  }, [accessToken, driverQuery.data, driverQuery.isError, isDrivers, isVehicles, vehicleQuery.data, vehicleQuery.isError]);

  const filteredRows = useMemo(() => filterFleetRows(allRows, query, filter, tab, favorites, sortDescending), [allRows, favorites, filter, query, sortDescending, tab]);
  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const visibleRows = paginateRows(filteredRows, page, pageSize);
  const totalCount = accessToken && isVehicles ? vehicleQuery.data?.pagination.total ?? filteredRows.length : accessToken && isDrivers ? driverQuery.data?.pagination.total ?? filteredRows.length : allRows.length;
  const vehicleOptions = vehicleQuery.data?.data ?? [];
  const driverOptions = driverQuery.data?.data ?? [];

  function updateQuery(value: string) { setQuery(value); setPage(1); }
  function setFavorite(id: string) {
    const next = favorites.includes(id) ? favorites.filter((item) => item !== id) : [...favorites, id];
    setFavorites(next);
    localStorage.setItem("fleet-favorites", JSON.stringify(next));
  }

  async function exportData() {
    if (!accessToken) { navigate("/login"); return; }
    try {
      if (pathname === "/analytics") {
        const response = await apiRequest<{ data: Record<string, unknown> }>("/analytics/summary");
        saveCsv("fleet-analytics.csv", [response.data]);
      } else {
        const response = await apiRequest<PageResponse<Record<string, unknown>>>("/reports?pageSize=100");
        saveCsv("fleet-reports.csv", response.data);
      }
    } catch (error) {
      notifyUser(error instanceof Error ? error.message : "The export could not be generated.");
    }
  }

  async function askAssistant(event: FormEvent) {
    event.preventDefault();
    if (!assistantPrompt.trim()) return;
    if (!accessToken) { navigate("/login"); return; }
    setAssistantBusy(true);
    setAssistantError("");
    setAssistantResult("");
    try {
      const response = await apiRequest<{ answer: string }>("/ai/assistant", { method: "POST", body: JSON.stringify({ prompt: assistantPrompt }) });
      setAssistantResult(response.answer);
    } catch (error) {
      setAssistantError(error instanceof Error ? error.message : "The assistant request failed.");
    } finally {
      setAssistantBusy(false);
    }
  }

  const createKind: CreateKind | undefined = isVehicles ? "vehicle" : pathname === "/trips" ? "trip" : pathname === "/fuel" ? "fuel" : pathname === "/maintenance" ? "maintenance" : pathname === "/garage" ? "workOrder" : undefined;
  return <div className="module-page">
    <div className="page-heading module-heading"><div><div className="module-icon"><Icon size={18} /></div><h1>{definition.title}</h1><p>{definition.description}</p></div><div className="heading-actions">{(pathname === "/reports" || pathname === "/analytics") && <button className="button button-quiet" onClick={() => void exportData()}><Download size={15} /> Export CSV</button>}{definition.action && createKind && <button className="button button-primary" onClick={() => accessToken ? setCreateOpen(true) : navigate("/login")}><Plus size={16} /> {definition.action}</button>}</div></div>
    {isList && <div className="module-stat-row"><div className="module-stat"><span>Total {definition.title.toLowerCase()}</span><strong>{totalCount}</strong><small>Current workspace</small></div><div className="module-stat"><span>Active</span><strong>{allRows.filter((row) => row.status === "Available" || row.status === "On trip").length}</strong><small>Currently operational</small></div><div className="module-stat"><span>Needs attention</span><strong className="warning-text">{allRows.filter((row) => row.status === "Maintenance" || row.status === "Offline" || row.status === "Archived").length}</strong><small>Requires a follow-up</small></div><div className="module-stat"><span>{isVehicles ? "Health average" : "Safety average"}</span><strong>{allRows.length ? `${Math.round(allRows.reduce((total, row) => total + (parseInt(row.health, 10) || 0), 0) / allRows.length)}${isVehicles ? "%" : ""}` : "—"}</strong><small>From listed records</small></div></div>}
    {pathname === "/assistant" ? <section className="panel assistant-workspace"><h2>Fleet assistant</h2><p>Answers require a configured AI provider. Requests are not presented as live insights until one is connected.</p><form onSubmit={(event) => void askAssistant(event)}><label htmlFor="assistant-prompt">Ask about fleet operations</label><textarea id="assistant-prompt" value={assistantPrompt} onChange={(event) => setAssistantPrompt(event.target.value)} maxLength={4000} placeholder="For example: Which vehicles are due for maintenance?" /><button className="button button-primary" type="submit" disabled={assistantBusy || !assistantPrompt.trim()}><Sparkles size={15} />{assistantBusy ? "Asking…" : "Ask Fleet AI"}</button></form>{assistantError && <p className="form-error" role="alert">{assistantError}</p>}{assistantResult && <p className="assistant-result">{assistantResult}</p>}</section> :
      <section className="panel data-panel">
        {isList && <div className="data-toolbar"><div className="data-tabs" role="tablist" aria-label={`${definition.title} views`}><button role="tab" aria-selected={tab === "all"} className={`data-tab ${tab === "all" ? "active-tab" : ""}`} onClick={() => { setTab("all"); setPage(1); }}>All {definition.title.toLowerCase()} <span>{totalCount}</span></button><button role="tab" aria-selected={tab === "favorites"} className={`data-tab ${tab === "favorites" ? "active-tab" : ""}`} onClick={() => { setTab("favorites"); setPage(1); }}>Favorites</button><button role="tab" aria-selected={tab === "archived"} className={`data-tab ${tab === "archived" ? "active-tab" : ""}`} onClick={() => { setTab("archived"); setPage(1); }}>Archived</button></div><div className="toolbar-actions"><label className="table-search"><Search size={15} /><input placeholder={`Search ${definition.title.toLowerCase()}...`} value={query} onChange={(event) => updateQuery(event.target.value)} /></label><select className="filter-select" value={filter} onChange={(event) => { setFilter(event.target.value); setPage(1); }} aria-label="Filter by status"><option>All status</option><option>Available</option><option>On trip</option><option>Maintenance</option><option>Offline</option><option>Archived</option><option>Retired</option></select><button className="icon-button filter-button" aria-label="Clear search and filters" title="Clear search and filters" onClick={() => { updateQuery(""); setFilter("All status"); setTab("all"); }}><SlidersHorizontal size={16} /></button></div></div>}
        {isList ? <div className="vehicle-table-wrap"><table className="vehicle-table module-table"><thead><tr><th><button className="sort-heading sort-button" onClick={() => setSortDescending((value) => !value)} aria-label={`Sort by ID ${sortDescending ? "ascending" : "descending"}`}><span>ID / NAME</span><ArrowDownUp size={12} /></button></th><th>{isVehicles ? "ASSIGNED DRIVER" : "ASSIGNMENT"}</th><th>STATUS</th><th>{isVehicles ? "HEALTH" : "SAFETY SCORE"}</th><th>{isVehicles ? "FUEL" : "LICENSE"}</th><th>ACTIONS</th></tr></thead><tbody>
          {(isVehicles && vehicleQuery.isLoading || isDrivers && driverQuery.isLoading) ? <tr><td colSpan={6}>Loading records…</td></tr> : isVehicles && vehicleQuery.isError || isDrivers && driverQuery.isError ? <tr><td colSpan={6} role="alert">Could not load records. Try refreshing or sign in again.</td></tr> : visibleRows.length ? visibleRows.map((row) => <tr key={row.id}><td><div className="vehicle-name"><span className="vehicle-icon vehicle-blue"><Icon size={15} /></span><span><strong>{row.id}</strong><small>{row.name} · {row.subtitle}</small></span></div></td><td className="driver-cell">{row.secondary}</td><td><span className={`status-pill status-${row.status === "Available" ? "green" : row.status === "Maintenance" || row.status === "Archived" || row.status === "Retired" ? "red" : "blue"}`}><i />{row.status}</span></td><td><div className="health-cell"><div className="mini-progress"><i className="progress-green" style={{ width: `${Math.min(100, Math.max(0, parseInt(row.health, 10) || 0))}%` }} /></div><span>{row.health}</span></div></td><td className="driver-cell">{row.extra}</td><td><div className="row-actions"><button className="row-action" aria-label={`${favorites.includes(row.id) ? "Remove" : "Add"} ${row.id} ${favorites.includes(row.id) ? "from" : "to"} favorites`} aria-pressed={favorites.includes(row.id)} onClick={() => setFavorite(row.id)}><Star size={15} fill={favorites.includes(row.id) ? "currentColor" : "none"} /></button><button className="row-action" aria-label={`Open ${row.id}`} onClick={() => isVehicles ? navigate(`/vehicles/${encodeURIComponent(row.detailId ?? row.id)}`) : setSelectedDriver(row)}><ArrowRight size={15} /></button></div></td></tr>) : <tr><td colSpan={6}>No records match these filters.</td></tr>}
        </tbody></table></div> : pathname === "/map" ? <LiveMap /> : pathname === "/analytics" ? <ModuleEmpty icon={Icon} title="Analytics summary" text="Use Export CSV to download your organization’s current analytics summary." /> : moduleEndpoint ? <RecordsList records={moduleRecords} loading={recordsQuery.isLoading} error={recordsQuery.isError} signedIn={Boolean(accessToken)} title={definition.title} /> : pathname === "/settings" ? <ModuleEmpty icon={Icon} title="Organization settings" text="Organization and role management are read-only until their management APIs are connected." /> : <ModuleEmpty icon={Icon} title={`${definition.title} workspace`} text="This workflow is not connected yet. No sample operation will be reported as completed." />}
        {isList && <div className="table-pagination"><span>Showing <strong>{filteredRows.length ? `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, filteredRows.length)}` : "0"}</strong> of <strong>{filteredRows.length}</strong>{totalCount > allRows.length ? ` · ${totalCount} total` : ""}</span><div><button className="icon-button" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}><ChevronLeft size={15} /></button><span className="page-number current-page" aria-current="page">{page}</span><button className="icon-button" aria-label="Next page" disabled={page >= pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))}><ChevronRight size={15} /></button></div></div>}
      </section>}
    {isList && totalCount > allRows.length && <div className="module-disclaimer"><Sparkles size={14} /> Search to narrow the result set; the list preview is limited to 100 records.</div>}
    {!isList && pathname !== "/map" && pathname !== "/assistant" && <div className="module-disclaimer"><Sparkles size={14} /> Unavailable integrations are identified above; sample data is not displayed as live operational data.</div>}
    {createOpen && createKind && <CreateRecordDialog kind={createKind} vehicles={vehicleOptions} drivers={driverOptions} selectedVehicleId={params.get("vehicleId") ?? ""} onClose={() => setCreateOpen(false)} onCreated={async () => { setCreateOpen(false); await queryClient.invalidateQueries(); notifyUser("Record created successfully."); }} />}
    {selectedDriver && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedDriver(null); }}><section className="record-dialog" role="dialog" aria-modal="true" aria-labelledby="driver-profile-title"><div className="task-dialog-heading"><div><h2 id="driver-profile-title">{selectedDriver.name}</h2><p>Driver profile · {selectedDriver.id}</p></div><button className="icon-button" aria-label="Close driver profile" onClick={() => setSelectedDriver(null)}><X size={15} /></button></div><dl className="driver-profile-details"><dt>Assignment</dt><dd>{selectedDriver.secondary}</dd><dt>Status</dt><dd>{selectedDriver.status}</dd><dt>Safety score</dt><dd>{selectedDriver.health}</dd><dt>License</dt><dd>{selectedDriver.extra}</dd></dl><div className="record-dialog-actions"><button className="button button-quiet" onClick={() => { setSelectedDriver(null); navigate("/trips"); }}>View trips</button><button className="button button-primary" onClick={() => setSelectedDriver(null)}>Done</button></div></section></div>}
  </div>;
}

function ModuleEmpty({ icon: Icon, title, text }: { icon: typeof Truck; title: string; text: string }) {
  return <div className="module-empty"><div className="empty-icon"><Icon size={22} /></div><h3>{title}</h3><p>{text}</p></div>;
}

function RecordsList({ records, loading, error, signedIn, title }: { records: Array<Record<string, unknown>>; loading: boolean; error: boolean; signedIn: boolean; title: string }) {
  if (!signedIn) return <ModuleEmpty icon={ClipboardList} title={`Sign in to view ${title.toLowerCase()}`} text="Organization records are private and are only shown after authentication." />;
  if (loading) return <div className="module-record-state" role="status">Loading {title.toLowerCase()}…</div>;
  if (error) return <div className="module-record-state module-record-error" role="alert">Could not load {title.toLowerCase()}. Check your access and try again.</div>;
  if (!records.length) return <ModuleEmpty icon={ClipboardList} title={`No ${title.toLowerCase()} yet`} text="New records will appear here after they are created." />;
  return <div className="module-record-list">{records.map((record, index) => {
    const text = (...values: unknown[]) => values.find((value): value is string => typeof value === "string" && value.length > 0) ?? "";
    const titleText = text(record.title, record.reference, record.name, record.message, record.action, record.category, record.id) || "Record";
    const status = text(record.status, record.severity, record.entity);
    const date = text(record.openedAt, record.plannedStartAt, record.purchasedAt, record.dueAt, record.createdAt);
    const vehicle = record.vehicle && typeof record.vehicle === "object" ? record.vehicle as { plateNumber?: string } : undefined;
    const fileUrl = typeof record.fileUrl === "string" ? record.fileUrl : "";
    return <article className="module-record" key={text(record.id) || `${titleText}-${index}`}><div><strong>{titleText}</strong><span>{vehicle?.plateNumber ? `Vehicle ${vehicle.plateNumber}` : text(record.description, record.entityId, record.id)}</span></div><div className="module-record-meta">{status && <span className="status-pill status-blue"><i />{status.replaceAll("_", " ")}</span>}{date && <time>{new Date(date).toLocaleDateString()}</time>}{fileUrl && <a href={fileUrl} target="_blank" rel="noreferrer">Open file <ArrowRight size={13} /></a>}</div></article>;
  })}</div>;
}

function CreateRecordDialog({ kind, vehicles, drivers, selectedVehicleId, onClose, onCreated }: { kind: CreateKind; vehicles: VehicleApiRecord[]; drivers: DriverApiRecord[]; selectedVehicleId: string; onClose: () => void; onCreated: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const heading = { vehicle: "Add vehicle", trip: "Create trip", fuel: "Add fuel record", maintenance: "Schedule maintenance", workOrder: "New work order" }[kind];
  const endpoint = { vehicle: "/vehicles", trip: "/trips", fuel: "/fuel", maintenance: "/maintenance", workOrder: "/work-orders" }[kind];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    const number = (key: string) => Number(values[key]);
    let body: Record<string, unknown>;
    if (kind === "vehicle") body = { plateNumber: values.plateNumber, make: values.make, model: values.model, ...(values.year ? { year: number("year") } : {}) };
    else if (kind === "trip") body = { vehicleId: values.vehicleId, driverId: values.driverId, reference: values.reference, origin: values.origin, destination: values.destination, plannedStartAt: values.plannedStartAt };
    else if (kind === "fuel") body = { vehicleId: values.vehicleId, quantityLitres: number("quantityLitres"), cost: number("cost"), odometerKm: number("odometerKm"), stationName: values.stationName || undefined, purchasedAt: new Date().toISOString() };
    else if (kind === "maintenance") body = { vehicleId: values.vehicleId, title: values.title, dueAt: values.dueAt || undefined, estimatedCost: values.estimatedCost ? number("estimatedCost") : undefined };
    else body = { vehicleId: values.vehicleId, title: values.title, description: values.description || undefined };
    try {
      await apiRequest(endpoint, { method: "POST", body: JSON.stringify(body) });
      await onCreated();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The record could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  const requiresVehicle = kind !== "vehicle";
  return <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}><section className="record-dialog" role="dialog" aria-modal="true" aria-labelledby="record-dialog-title"><div className="task-dialog-heading"><div><h2 id="record-dialog-title">{heading}</h2><p>Changes are saved to your organization.</p></div><button className="icon-button" aria-label="Close dialog" disabled={busy} onClick={onClose}><X size={15} /></button></div><form onSubmit={(event) => void submit(event)}>
    {kind === "vehicle" && <><label>Plate number<input name="plateNumber" required maxLength={20} autoFocus /></label><label>Make<input name="make" required maxLength={80} /></label><label>Model<input name="model" required maxLength={80} /></label><label>Year<input name="year" type="number" min="1900" max="2100" /></label></>}
    {requiresVehicle && <label>Vehicle<select name="vehicleId" required defaultValue={selectedVehicleId}><option value="" disabled>Select a vehicle</option>{vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.plateNumber} · {vehicle.make} {vehicle.model}</option>)}</select></label>}
    {kind === "trip" && <><label>Driver<select name="driverId" required defaultValue=""><option value="" disabled>Select a driver</option>{drivers.map((driver) => <option key={driver.id} value={driver.id}>{driver.employeeNumber} · {driver.user ? `${driver.user.firstName} ${driver.user.lastName}` : "Unlinked driver"}</option>)}</select></label><label>Trip reference<input name="reference" required minLength={2} maxLength={40} /></label><label>Origin<input name="origin" required maxLength={200} /></label><label>Destination<input name="destination" required maxLength={200} /></label><label>Planned start<input name="plannedStartAt" type="datetime-local" required defaultValue={new Date(Date.now() + 3600000).toISOString().slice(0, 16)} /></label></>}
    {kind === "fuel" && <><label>Quantity (litres)<input name="quantityLitres" type="number" min="0.01" step="0.01" required /></label><label>Cost<input name="cost" type="number" min="0" step="0.01" required /></label><label>Odometer (km)<input name="odometerKm" type="number" min="0" step="0.1" required /></label><label>Station name<input name="stationName" maxLength={120} /></label></>}
    {kind === "maintenance" && <><label>Service description<input name="title" required minLength={2} maxLength={150} /></label><label>Due date<input name="dueAt" type="date" /></label><label>Estimated cost<input name="estimatedCost" type="number" min="0" step="0.01" /></label></>}
    {kind === "workOrder" && <><label>Work order title<input name="title" required minLength={2} maxLength={150} /></label><label>Description<input name="description" maxLength={1000} /></label></>}
    {error && <p className="form-error" role="alert">{error}</p>}<div className="record-dialog-actions"><button className="button button-quiet" type="button" disabled={busy} onClick={onClose}>Cancel</button><button className="button button-primary" type="submit" disabled={busy}>{busy ? "Saving…" : "Save record"}</button></div>
  </form></section></div>;
}

function LiveMap() {
  const points: Array<{ id: string; driver: string; position: [number, number]; status: string; color: string }> = [
    { id: "VH-2048", driver: "Amara Niyonzima", position: [-1.9441, 30.0619], status: "On trip · 48 km/h", color: "#3b82f6" },
    { id: "VH-1932", driver: "Jean-Paul Uwase", position: [-1.9578, 30.1032], status: "Available", color: "#10b981" },
    { id: "VH-1751", driver: "Eric Habimana", position: [-1.9897, 30.0502], status: "On trip · 62 km/h", color: "#3b82f6" },
    { id: "VH-1610", driver: "Unassigned", position: [-1.9206, 30.0871], status: "Maintenance", color: "#f59e0b" },
  ];
  return <div className="live-map-wrap"><div className="live-map-caption"><span><i className="live-dot" /> Demo fleet locations · Kigali, Rwanda</span><span>OpenStreetMap tiles · telemetry is illustrative</span></div><MapContainer center={[-1.95, 30.07]} zoom={12} scrollWheelZoom className="live-leaflet-map">
    <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
    {points.map((point) => <CircleMarker key={point.id} center={point.position} radius={9} pathOptions={{ color: point.color, fillColor: point.color, fillOpacity: 0.9, weight: 2 }}><Popup><strong>{point.id}</strong><br />{point.driver}<br />{point.status}</Popup></CircleMarker>)}
  </MapContainer></div>;
}
