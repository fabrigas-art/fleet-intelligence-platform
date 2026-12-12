import { motion } from "framer-motion";
import {
  ArrowDownRight, ArrowRight, ArrowUpRight, BatteryCharging, Check, ChevronRight,
  CircleAlert, Clock3, Fuel, Gauge, MapPin, MoreHorizontal, Plus, Sparkles,
  Truck, Wrench, X, Zap,
} from "lucide-react";
import { Area, AreaChart } from "recharts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { fleetVehicles } from "../data/demo";
import { apiRequest } from "../lib/api";
import { useAuth } from "../store/auth";
import { notifyUser } from "../lib/notice";
import { loadCustomTaskTitles, saveCustomTaskTitles } from "../lib/task-utils";

type DashboardMetrics = {
  vehicleCounts: Array<{ status: string; _count: { _all: number } }>;
  tripsToday: number;
  fuelCostToday: number | string;
  maintenanceDue: number;
  criticalAlerts: number;
};

const trend = [
  { day: "Mon", value: 62 }, { day: "Tue", value: 68 }, { day: "Wed", value: 63 },
  { day: "Thu", value: 76 }, { day: "Fri", value: 72 }, { day: "Sat", value: 83 }, { day: "Sun", value: 79 },
];
const defaultTasks = [
  { title: "Approve maintenance estimate", meta: "VH-1610 · Central Garage", time: "Due soon", tone: "amber", icon: Wrench },
  { title: "Review driver incident report", meta: "Jean-Paul Uwase · Recent", time: "Today", tone: "red", icon: CircleAlert },
  { title: "Renew insurance documents", meta: "3 vehicles · Due this week", time: "This week", tone: "blue", icon: Clock3 },
];
function loadCompletedTasks() {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem("fleet-completed-tasks") ?? "[]");
    return Array.isArray(stored) && stored.every((item) => typeof item === "string") ? stored as string[] : [];
  } catch {
    return [];
  }
}

export default function Dashboard() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const accessToken = useAuth((state) => state.accessToken);
  const [tasksOpen, setTasksOpen] = useState(false);
  const [newTask, setNewTask] = useState("");
  const [completedTasks, setCompletedTasks] = useState<string[]>(loadCompletedTasks);
  const [customTaskTitles, setCustomTaskTitles] = useState(() => {
    try {
      return loadCustomTaskTitles(window.localStorage);
    } catch {
      return [];
    }
  });
  const [taskError, setTaskError] = useState("");
  const tasks = [
    ...defaultTasks,
    ...customTaskTitles.map((title) => ({ title, meta: "Added just now", time: "Today", tone: "blue", icon: Check })),
  ];
  useEffect(() => {
    const refresh = () => {
      void queryClient.invalidateQueries();
      notifyUser(accessToken ? "Refreshing workspace data." : "Showing the latest sample workspace data.");
    };
    window.addEventListener("fleet-refresh", refresh);
    return () => window.removeEventListener("fleet-refresh", refresh);
  }, [accessToken, queryClient]);
  useEffect(() => {
    localStorage.setItem("fleet-completed-tasks", JSON.stringify(completedTasks));
  }, [completedTasks]);
  const today = new Intl.DateTimeFormat("en", { weekday: "long", month: "long", day: "numeric" }).format(new Date()).toUpperCase();
  const weekday = new Intl.DateTimeFormat("en", { weekday: "long" }).format(new Date());
  const { data: dashboardResponse } = useQuery({
    queryKey: ["command-center"],
    queryFn: () => apiRequest<{ data: DashboardMetrics }>("/dashboard"),
    enabled: Boolean(accessToken),
  });
  const metrics = dashboardResponse?.data;
  const vehicleCounts = Object.fromEntries((metrics?.vehicleCounts ?? []).map((item) => [item.status, item._count._all]));
  const totalVehicles = metrics ? Object.values(vehicleCounts).reduce((total, count) => total + count, 0) : 42;
  const activeVehicles = metrics ? (vehicleCounts.AVAILABLE ?? 0) + (vehicleCounts.ON_TRIP ?? 0) : 36;
  const offlineVehicles = metrics ? (vehicleCounts.OFFLINE ?? 0) : 0;
  return <div className="dashboard-page">
    <motion.div className="page-heading dashboard-heading" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
      <div><div className="eyebrow"><span className="live-dot" /> {today}</div><h1>Good morning, Alex <span className="wave">✦</span></h1><p>Here’s what’s happening across your fleet today.</p></div>
      <div className="heading-actions"><button className="button button-quiet" onClick={() => navigate("/settings")}><MoreHorizontal size={17} /> Workspace settings</button><details className="quick-action-menu"><summary className="button button-primary"><Plus size={16} /> Quick action</summary><div className="quick-action-options"><Link to="/trips">Create trip</Link><Link to="/vehicles">Add vehicle</Link><Link to="/maintenance">Schedule maintenance</Link><Link to="/fuel">Record fuel purchase</Link></div></details></div>
    </motion.div>
    <section className="health-banner">
      <div className="health-main">
        <div className="health-icon"><Gauge size={19} /></div>
        <div><div className="health-title">Fleet health score <span className="health-tag"><ArrowUpRight size={12} /> +4.2%</span></div><div className="health-sub">Your fleet is performing better than last week</div></div>
      </div>
      <div className="health-meter"><div className="health-ring"><strong>87</strong><small>/ 100</small></div><div className="health-meter-copy"><strong>Good condition</strong><span>Based on 42 vehicles</span></div></div>
      <div className="health-spark"><AreaChart width={200} height={73} data={trend}><defs><linearGradient id="healthFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#5295ff" stopOpacity={0.28} /><stop offset="100%" stopColor="#5295ff" stopOpacity={0} /></linearGradient></defs><Area type="monotone" dataKey="value" stroke="#6ea8fe" strokeWidth={2} fill="url(#healthFill)" /></AreaChart></div>
    </section>
    <section className="kpi-grid" aria-label="Today's fleet metrics">
      <Kpi label="Vehicles active" value={`${activeVehicles}`} total={`of ${totalVehicles} vehicles · ${offlineVehicles} offline`} change="+3.2%" icon={Truck} color="blue" />
      <Kpi label="Trips today" value={`${metrics?.tripsToday ?? 24}`} total="Scheduled and active" change="+12.8%" icon={MapPin} color="violet" />
      <Kpi label="Fuel cost" value={`$${Number(metrics?.fuelCostToday ?? 1284).toLocaleString("en-US", { maximumFractionDigits: 0 })}`} total="Today · fleet purchases" change="-4.6%" icon={Fuel} color="green" negative />
      <Kpi label="Maintenance due" value={`${metrics?.maintenanceDue ?? 3}`} total={`${metrics?.criticalAlerts ?? 1} critical alerts`} change="View schedule" icon={Wrench} color="amber" link onClick={() => navigate("/maintenance")} />
    </section>
    <div className="dashboard-grid">
      <section className="panel map-panel">
        <div className="panel-header"><div><h2>Fleet overview</h2><p>Operational picture · illustrative positions</p></div><button className="panel-action" onClick={() => navigate("/map")}>View live map <ArrowRight size={14} /></button></div>
        <div className="fleet-map" role="img" aria-label="Schematic map with active fleet vehicle locations">
          <div className="map-grid" /><div className="map-river" /><div className="map-road road-one" /><div className="map-road road-two" /><div className="map-road road-three" />
          <span className="map-label label-kigali">KIGALI</span><span className="map-label label-kicukiro">KICUKIRO</span><span className="map-label label-nyarutarama">NYARUTARAMA</span>
          <MapPin className="map-pin pin-one" size={26} fill="currentColor" /><MapPin className="map-pin pin-two" size={23} fill="currentColor" /><MapPin className="map-pin pin-three" size={22} fill="currentColor" />
          <div className="map-tooltip"><MapPin size={11} /> Illustrative locations · GPS integration pending</div>
          <button className="map-expand" onClick={() => navigate("/map")}>Open live map <ArrowRight size={13} /></button>
        </div>
        <div className="map-legend"><span><i className="legend-dot green-dot" />On trip <b>12</b></span><span><i className="legend-dot blue-dot" />Available <b>24</b></span><span><i className="legend-dot amber-dot" />Attention <b>3</b></span></div>
      </section>
      <section className="panel alerts-panel">
        <div className="panel-header"><div><h2>Needs your attention <span className="count-pill">{metrics?.criticalAlerts ?? 4}</span></h2><p>Sample alert queue · connect telemetry for live alerts</p></div><button className="icon-button" aria-label="Open alert center" onClick={() => navigate("/notifications")}><MoreHorizontal size={18} /></button></div>
        <div className="alert-list">
          <Alert tone="red" icon={CircleAlert} title="Engine temperature elevated" detail="VH-1751 · 104°C · 8 min ago" label="Critical" to="/vehicles/VH-1751" />
          <Alert tone="amber" icon={Wrench} title="Service overdue by 240 km" detail="VH-1610 · Toyota Land Cruiser" label="Maintenance" to="/maintenance" />
          <Alert tone="amber" icon={BatteryCharging} title="Low battery voltage detected" detail="VH-1842 · 11.6V · 32 min ago" label="Warning" to="/vehicles/VH-1842" />
          <Alert tone="blue" icon={Clock3} title="Insurance renewal approaching" detail="3 vehicles · Due in 5 days" label="Documents" to="/documents" />
        </div>
        <button className="panel-footer-action" onClick={() => navigate("/notifications")}>View all alerts <ChevronRight size={14} /></button>
      </section>
      <section className="panel vehicle-panel">
        <div className="panel-header"><div><h2>Fleet at a glance</h2><p>Your vehicles and their current status</p></div><button className="panel-action" onClick={() => navigate("/vehicles")}>All vehicles <ArrowRight size={14} /></button></div>
        <div className="vehicle-table-wrap"><table className="vehicle-table"><thead><tr><th>VEHICLE</th><th>DRIVER</th><th>STATUS</th><th>HEALTH</th><th>FUEL</th></tr></thead><tbody>
          {fleetVehicles.map((vehicle) => <tr key={vehicle.id} onClick={() => navigate(`/vehicles/${vehicle.id}`)} tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter") navigate(`/vehicles/${vehicle.id}`); }}>
            <td><div className="vehicle-name"><span className={`vehicle-icon vehicle-${vehicle.color}`}><Truck size={15} /></span><span><strong>{vehicle.id}</strong><small>{vehicle.model}</small></span></div></td>
            <td className="driver-cell">{vehicle.driver}</td><td><span className={`status-pill status-${vehicle.color}`}><i />{vehicle.status}</span></td>
            <td><div className="health-cell"><div className="mini-progress"><i className={`progress-${vehicle.color}`} style={{ width: `${vehicle.health}%` }} /></div><span>{vehicle.health}%</span></div></td>
            <td><div className="fuel-cell"><Fuel size={13} />{vehicle.fuel}%</div></td>
          </tr>)}
        </tbody></table></div>
      </section>
      <section className="panel ai-panel">
        <div className="panel-header"><div className="ai-heading"><span className="ai-icon"><Sparkles size={16} /></span><div><h2>Fleet intelligence</h2><p>AI insight preview</p></div></div><span className="beta-pill">SAMPLE</span></div>
        <div className="insight-card"><div className="insight-top"><Zap size={15} /><span>OPPORTUNITY · SAMPLE</span></div><p>Consolidating 3 Kigali routes could save <strong>$186 in fuel</strong> this week. Vehicles VH-2048 and VH-1932 have overlapping routes tomorrow.</p><button className="text-button" onClick={() => navigate("/trips")}>Explore trips <ArrowRight size={13} /></button></div>
        <div className="insight-bottom"><div className="insight-score"><span>Fuel efficiency</span><strong>+8.4%</strong><small>vs. last month</small></div><div className="insight-divider" /><div className="insight-score"><span>Risk forecast</span><strong className="warning-text">2 vehicles</strong><small>may need attention</small></div></div>
        <button className="ask-ai-button" onClick={() => navigate("/assistant")}><Sparkles size={14} /> Ask Fleet AI <ArrowRight size={14} /></button>
      </section>
      <section className="panel tasks-panel">
        <div className="panel-header"><div><h2>Today’s priorities</h2><p>Sample task queue · {weekday}</p></div><button className="add-task" aria-label="Add task" onClick={() => setTasksOpen(true)}><Plus size={17} /></button></div>
        <div className="task-list">{tasks.map(({ title, meta, time, tone, icon: Icon }) => <div className={`task-item ${completedTasks.includes(title) ? "task-completed" : ""}`} key={title}><button className="task-check" aria-label={`${completedTasks.includes(title) ? "Mark" : "Complete"} ${title}`} aria-pressed={completedTasks.includes(title)} onClick={() => setCompletedTasks((current) => current.includes(title) ? current.filter((item) => item !== title) : [...current, title])}><Check size={12} /></button><div className={`task-symbol tone-${tone}`}><Icon size={15} /></div><div className="task-copy"><strong>{title}</strong><span>{meta}</span></div><time>{time}</time></div>)}</div>
        <button className="panel-footer-action" onClick={() => setTasksOpen(true)}>View all tasks <ChevronRight size={14} /></button>
      </section>
      <section className="panel dispatch-panel">
        <div className="panel-header"><div><h2>Dispatch activity</h2><p>Illustrative trip progress today</p></div><span className="beta-pill">SAMPLE</span></div>
        <div className="dispatch-stats"><div><strong>24</strong><span>Total trips</span></div><div><strong>18</strong><span>Completed</span></div><div><strong>5</strong><span>In progress</span></div><div><strong>1</strong><span>Scheduled</span></div></div>
        <div className="dispatch-bar"><span style={{ width: "75%" }} /><span style={{ width: "21%" }} /><span style={{ width: "4%" }} /></div>
        <div className="dispatch-foot"><span><i className="legend-dot green-dot" />On time <b>92%</b></span><span><ArrowDownRight size={13} />Avg. delay <b>8 min</b></span></div>
      </section>
    </div>
    <div className="dashboard-bottom-note"><span><span className="live-dot" />{accessToken ? "Connected workspace" : "Sample workspace"}</span><span>{accessToken ? "KPIs from your organization" : "Illustrative fleet data"}</span><span className="bottom-separator">·</span><button onClick={() => window.dispatchEvent(new Event("fleet-refresh"))}>Refresh data</button></div>
    {tasksOpen && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setTasksOpen(false); }}>
      <section className="task-dialog" role="dialog" aria-modal="true" aria-labelledby="task-dialog-title" onKeyDown={(event) => { if (event.key === "Escape") setTasksOpen(false); }}>
        <div className="task-dialog-heading"><div><h2 id="task-dialog-title">Today’s priorities</h2><p>Track follow-ups for this workspace.</p></div><button className="icon-button" aria-label="Close tasks" onClick={() => setTasksOpen(false)}><X size={14} /></button></div>
        <div className="task-dialog-list">{tasks.map((task) => <label key={task.title}><input type="checkbox" checked={completedTasks.includes(task.title)} onChange={() => setCompletedTasks((current) => current.includes(task.title) ? current.filter((item) => item !== task.title) : [...current, task.title])} /><span>{task.title}<small>{task.meta}</small></span></label>)}</div>
        <form onSubmit={(event) => {
          event.preventDefault();
          const title = newTask.trim();
          if (!title) return;
          if (tasks.some((task) => task.title.toLowerCase() === title.toLowerCase())) {
            setTaskError("A priority with that title already exists.");
            return;
          }
          try {
            const updatedTitles = [...customTaskTitles, title];
            saveCustomTaskTitles(updatedTitles, window.localStorage);
            setCustomTaskTitles(updatedTitles);
          } catch {
            setTaskError("Could not save this priority. Check browser storage permissions and try again.");
            return;
          }
          setNewTask("");
          setTaskError("");
        }}>
          <input value={newTask} onChange={(event) => { setNewTask(event.target.value); setTaskError(""); }} placeholder="Add a priority..." aria-label="New priority" aria-invalid={Boolean(taskError)} />
          <button className="button button-primary" type="submit" disabled={!newTask.trim()}><Plus size={14} /> Add task</button>
        </form>
        {taskError && <p className="form-error" role="alert">{taskError}</p>}
      </section>
    </div>}
  </div>;
}

function Kpi({ label, value, total, change, icon: Icon, color, negative = false, link = false, onClick }: { label: string; value: string; total: string; change: string; icon: typeof Truck; color: string; negative?: boolean; link?: boolean; onClick?: () => void }) {
  return <div className={`kpi-card ${link ? "kpi-card-link" : ""}`} onClick={onClick} onKeyDown={(event) => { if (link && (event.key === "Enter" || event.key === " ")) onClick?.(); }} role={link ? "link" : undefined} tabIndex={link ? 0 : undefined}><div className="kpi-top"><span>{label}</span><span className={`kpi-icon kpi-${color}`}><Icon size={16} /></span></div><div className="kpi-value-row"><strong>{value}</strong><span className={`kpi-change ${negative ? "change-good" : link ? "change-link" : "change-up"}`}>{!link && (negative ? <ArrowDownRight size={13} /> : <ArrowUpRight size={13} />)}{change}</span></div><div className="kpi-total">{total}</div></div>;
}
function Alert({ tone, icon: Icon, title, detail, label, to }: { tone: string; icon: typeof CircleAlert; title: string; detail: string; label: string; to: string }) {
  return <Link className="alert-item" to={to}><span className={`alert-icon alert-${tone}`}><Icon size={15} /></span><span className="alert-copy"><strong>{title}</strong><small>{detail}</small></span><span className={`alert-label label-${tone}`}>{label}</span></Link>;
}
