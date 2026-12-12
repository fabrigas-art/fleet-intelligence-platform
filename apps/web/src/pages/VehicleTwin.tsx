import { ArrowLeft, ArrowUpRight, BatteryCharging, CalendarDays, CircleAlert, Clock3, FileText, Fuel, Gauge, MapPin, ShieldCheck, Sparkles, Thermometer, Truck, Wrench, Zap } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { fleetVehicles } from "../data/demo";
import { apiRequest } from "../lib/api";
import { useAuth } from "../store/auth";

type VehicleRecord = {
  id: string;
  plateNumber: string;
  make: string;
  model: string;
  year?: number;
  status: string;
  odometerKm: number;
  healthScore: number;
  riskScore: number;
  fuelLevelPercent?: number;
  insuranceExpiresAt?: string;
  registrationExpiresAt?: string;
  warrantyExpiresAt?: string;
  locations?: Array<{ latitude: number; longitude: number; speedKph?: number; recordedAt: string }>;
  maintenance?: Array<{ id: string; title: string; status: string; dueAt?: string; completedAt?: string }>;
  workOrders?: Array<{ id: string; title: string; status: string; openedAt: string }>;
  documents?: Array<{ id: string; name: string; category: string; expiresAt?: string }>;
};

export default function VehicleTwin() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const accessToken = useAuth((state) => state.accessToken);
  const sample = fleetVehicles.find((vehicle) => vehicle.id === id);
  const { data: response, isError } = useQuery({
    queryKey: ["vehicle-twin", id],
    queryFn: () => apiRequest<{ data: VehicleRecord }>(`/vehicles/${encodeURIComponent(id)}`),
    enabled: Boolean(accessToken) && !sample,
  });
  const actual = response?.data;
  const vehicleName = actual ? `${actual.make} ${actual.model}` : sample?.model ?? "Fleet vehicle";
  const plate = actual?.plateNumber ?? sample?.plate ?? id;
  const health = actual?.healthScore ?? sample?.health ?? 87;
  const fuel = actual?.fuelLevelPercent ?? sample?.fuel ?? 0;
  const status = actual?.status?.replaceAll("_", " ") ?? sample?.status ?? "Unknown";
  const location = actual?.locations?.[0];
  return <div className="twin-page">
    <Link className="back-link" to="/vehicles"><ArrowLeft size={15} /> Back to vehicles</Link>
    <div className="twin-heading"><div><div className="twin-id"><Truck size={15} /> VEHICLE DIGITAL TWIN <span>·</span> {plate}</div><h1>{vehicleName}</h1><p>{actual?.year ?? "2022"} · Vehicle passport and operational record</p></div><div className="heading-actions"><button className="button button-quiet" onClick={() => window.print()}><FileText size={15} /> Vehicle passport</button><button className="button button-primary" onClick={() => navigate(`/garage?vehicleId=${encodeURIComponent(actual?.id ?? id)}`)}><Wrench size={15} /> Create work order</button></div></div>
    {isError && <div className="twin-warning" role="status">Live vehicle record could not be loaded. Showing the available demonstration profile.</div>}
    <div className="twin-status-bar"><span className={`status-pill status-${status === "AVAILABLE" || status === "Available" ? "green" : status === "MAINTENANCE" || status === "Maintenance" ? "red" : "blue"}`}><i />{status}</span><span><MapPin size={14} />{location ? `${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}` : sample?.location ?? "No live GPS signal"}</span><span><Gauge size={14} />{actual?.odometerKm.toLocaleString() ?? "48,120"} km</span><span><Clock3 size={14} />{location ? `Last signal ${new Date(location.recordedAt).toLocaleTimeString()}` : actual ? "No recent GPS signal" : "Sample telemetry"}</span></div>
    <section className="twin-metrics">
      <TwinMetric icon={Gauge} label="Vehicle health" value={`${health}%`} note="Good condition" color="green" />
      <TwinMetric icon={CircleAlert} label="Risk score" value={`${actual?.riskScore ?? 12}/100`} note="Low operational risk" color="blue" />
      <TwinMetric icon={Fuel} label="Fuel level" value={`${fuel}%`} note={actual ? "Range estimate unavailable" : "Demo estimate · 410 km"} color="amber" />
      <TwinMetric icon={Zap} label="Engine status" value={actual ? "Not reported" : "Operational"} note={actual ? "Engine telemetry pending" : "Demo signal · no fault codes"} color="green" />
    </section>
    <div className="twin-columns">
      <section className="panel twin-panel"><div className="panel-header"><div><h2>Vehicle systems</h2><p>{actual ? "Reported telematics" : "Illustrative vehicle telemetry"}</p></div><span className={actual ? "activity-live" : "beta-pill"}>{actual ? <><i className="live-dot" /> CONNECTED</> : "DEMO DATA"}</span></div>
        <div className="system-grid"><SystemItem icon={BatteryCharging} label="Battery" value={actual ? "Not reported" : "12.6 V"} state={actual ? "Sensor not connected" : "Normal"} /><SystemItem icon={Thermometer} label="Engine temperature" value={actual ? "Not reported" : "91 °C"} state={actual ? "Sensor not connected" : "Normal"} /><SystemItem icon={Gauge} label="Current speed" value={`${location?.speedKph ?? (actual ? "—" : sample?.status === "On trip" ? "48" : "0")} km/h`} state={location ? "Reported by GPS" : actual ? "GPS not connected" : sample?.status === "On trip" ? "Demo movement" : "Stationary"} /><SystemItem icon={Fuel} label="Fuel consumption" value={actual ? "No records" : "8.4 L/100 km"} state={actual ? "Fuel tracking pending" : "Demo estimate"} /></div>
        <div className="twin-location"><div className="location-placeholder"><MapPin size={21} /><span>{location ? `${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}` : sample?.location ?? "Waiting for GPS location"}</span><small>Location preview · Open live map for fleet view</small></div><Link to="/map" className="panel-action">Open live map <ArrowUpRight size={14} /></Link></div>
      </section>
      <section className="panel twin-panel"><div className="panel-header"><div><h2>Maintenance timeline</h2><p>Service history and upcoming work</p></div><button className="panel-action" onClick={() => navigate(`/maintenance?vehicleId=${encodeURIComponent(actual?.id ?? id)}`)}>View schedule <ArrowUpRight size={14} /></button></div>
        {actual && !actual.maintenance?.length ? <div className="twin-empty">No maintenance history is recorded for this vehicle.</div> : <div className="timeline">
          {(actual?.maintenance?.length ? actual.maintenance.slice(0, 3).map((item) => ({ title: item.title, date: item.dueAt ? new Date(item.dueAt).toLocaleDateString() : item.completedAt ? new Date(item.completedAt).toLocaleDateString() : "Scheduled", status: item.status })) : [
            { title: "Scheduled 120,000 km service", date: `Due ${new Date(Date.now() + 2 * 86400000).toLocaleDateString()}`, status: "Upcoming" },
            { title: "Brake system inspection", date: new Date(Date.now() - 7 * 86400000).toLocaleDateString(), status: "Completed" },
            { title: "Engine oil and filter", date: new Date(Date.now() - 47 * 86400000).toLocaleDateString(), status: "Completed" },
          ]).map((item, index) => <div className="timeline-item" key={`${item.title}-${index}`}><span className={`timeline-dot ${item.status.toLowerCase() === "completed" ? "timeline-done" : ""}`} /><div><strong>{item.title}</strong><small>{item.date}</small></div><span className={`timeline-status ${item.status.toLowerCase() === "completed" ? "green-text" : "warning-text"}`}>{item.status}</span></div>)}
        </div>}
        <div className="twin-summary"><div><span>Open work orders</span><strong>{actual?.workOrders?.filter((item) => item.status !== "COMPLETED").length ?? "1"}</strong></div><div><span>Next service</span><strong>~ 1,200 km</strong></div><div><span>Vehicle age</span><strong>{actual?.year ? `${new Date().getFullYear() - actual.year} years` : "3 years"}</strong></div></div>
      </section>
      <section className="panel twin-panel"><div className="panel-header"><div><h2>Documents & compliance</h2><p>Vehicle documentation and expiry dates</p></div><button className="panel-action" onClick={() => navigate(`/documents?vehicleId=${encodeURIComponent(actual?.id ?? id)}`)}>Manage documents <ArrowUpRight size={14} /></button></div>
        <div className="compliance-list">{actual?.documents?.length ? actual.documents.slice(0, 4).map((document) => <div className="compliance-item" key={document.id}><FileText size={15} /><span><strong>{document.name}</strong><small>{document.category}</small></span><span className="compliance-valid"><ShieldCheck size={13} />{document.expiresAt ? new Date(document.expiresAt).toLocaleDateString() : "On file"}</span></div>) : actual ? <div className="twin-empty">No vehicle documents are on file.</div> : <><Compliance title="Insurance certificate" date={`Expires ${new Date(Date.now() + 5 * 86400000).toLocaleDateString()}`} warning /><Compliance title="Vehicle registration" date="Sample document · valid" /><Compliance title="Manufacturer warranty" date="Sample document · valid" /></>}</div>
      </section>
      <section className="panel twin-panel"><div className="panel-header"><div><h2>AI vehicle outlook</h2><p>AI feature preview</p></div><Sparkles size={16} className="ai-purple" /></div>
        <div className="outlook-card"><span className="outlook-icon"><Sparkles size={15} /></span><div><strong>{actual ? "AI integration pending" : "Sample health outlook"}</strong><p>{actual ? "Connect an AI inference provider and verified telemetry to enable vehicle-specific predictions." : "Illustrative recommendation only; no predictive model is connected."}</p></div></div>
        <div className="outlook-insights"><span><CalendarDays size={14} />Service window in 1,200 km</span><span><BatteryCharging size={14} />Battery trend stable</span></div>
        <p className="twin-disclaimer"><ShieldCheck size={12} /> AI guidance is advisory and does not replace a mechanic’s inspection.</p>
      </section>
    </div>
  </div>;
}

function TwinMetric({ icon: Icon, label, value, note, color }: { icon: typeof Gauge; label: string; value: string; note: string; color: string }) {
  return <div className="twin-metric"><span className={`twin-metric-icon metric-${color}`}><Icon size={16} /></span><span className="twin-metric-label">{label}</span><strong>{value}</strong><small>{note}</small></div>;
}
function SystemItem({ icon: Icon, label, value, state }: { icon: typeof Gauge; label: string; value: string; state: string }) {
  return <div className="system-item"><span><Icon size={15} />{label}</span><strong>{value}</strong><small><i />{state}</small></div>;
}
function Compliance({ title, date, warning = false }: { title: string; date: string; warning?: boolean }) {
  return <div className="compliance-item"><FileText size={15} /><span><strong>{title}</strong><small>{date}</small></span><span className={warning ? "compliance-warning" : "compliance-valid"}>{warning ? <CircleAlert size={13} /> : <ShieldCheck size={13} />}{warning ? "Renew soon" : "Valid"}</span></div>;
}
