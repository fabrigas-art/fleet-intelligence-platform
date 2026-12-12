import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import {
  Activity, Bell, ChevronDown, CircleHelp, LayoutDashboard, Truck, UsersRound,
  Route, Map, Fuel, Wrench, CalendarClock, Files, ChartNoAxesCombined, FileBarChart,
  Sparkles, ClipboardList, Settings2, PanelLeftClose, PanelLeftOpen, LogOut,
} from "lucide-react";
import { navGroups } from "../data/demo";
import { useAuth } from "../store/auth";
import { apiRequest } from "../lib/api";

const icons = { LayoutDashboard, Truck, UsersRound, Route, Map, Fuel, Wrench, CalendarClock, Files, ChartNoAxesCombined, FileBarChart, Sparkles, ClipboardList };

export default function Sidebar() {
  const [collapsed, setCollapsed] = useState(false);
  const [orgMenu, setOrgMenu] = useState(false);
  const clearSession = useAuth((state) => state.clearSession);
  const user = useAuth((state) => state.user);
  async function signOut() {
    try { await apiRequest<void>("/auth/logout", { method: "POST" }); }
    catch (error) { console.error("Could not revoke the server session.", error); }
    finally { clearSession(); window.location.href = "/login"; }
  }
  return (
    <aside className={`sidebar ${collapsed ? "sidebar-collapsed" : ""}`}>
      <button className="org-switcher" onClick={() => setOrgMenu(!orgMenu)} aria-expanded={orgMenu}>
        <span className="brand-mark"><Activity size={17} strokeWidth={2.5} /></span>
        {!collapsed && <><span className="org-copy"><strong>Northstar Fleet</strong><small>Operations workspace</small></span><ChevronDown size={15} className="muted" /></>}
      </button>
      {orgMenu && <div className="org-popover"><strong>Northstar Fleet</strong><span>Operations workspace</span><Link to="/settings" onClick={() => setOrgMenu(false)}>Manage workspace</Link></div>}
      <div className="sidebar-scroll">
        {navGroups.map((group) => (
          <div className="nav-group" key={group.label}>
            {!collapsed && <div className="nav-label">{group.label}</div>}
            {group.items.map((item) => {
              const Icon = icons[item.icon as keyof typeof icons];
              return <NavLink key={item.path} to={item.path} end={item.path === "/"} title={collapsed ? item.label : undefined} className={({ isActive }) => `nav-link ${isActive ? "nav-link-active" : ""}`}>
                <Icon size={17} strokeWidth={1.8} /><span>{item.label}</span>
              </NavLink>;
            })}
          </div>
        ))}
        <div className="nav-group">
          {!collapsed && <div className="nav-label">PREFERENCES</div>}
          <NavLink to="/settings" className={({ isActive }) => `nav-link ${isActive ? "nav-link-active" : ""}`} title={collapsed ? "Settings" : undefined}><Settings2 size={17} /><span>Settings</span></NavLink>
          <NavLink to="/notifications" className={({ isActive }) => `nav-link ${isActive ? "nav-link-active" : ""}`} title={collapsed ? "Notifications" : undefined}><Bell size={17} /><span>Notifications</span><i className="nav-count">3</i></NavLink>
        </div>
      </div>
      <div className="sidebar-footer">
        <button className="nav-link" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>{collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}<span>Collapse</span></button>
        {!collapsed && <Link className="help-row" to="/settings"><CircleHelp size={15} /><span>Workspace help</span><kbd>?</kbd></Link>}
        <div className="profile-row">
          <div className="avatar">AN</div>
          {!collapsed && <><span className="profile-copy"><strong>{user?.name ?? "Alex Morgan"}</strong><small>{user?.role ?? "Admin"}</small></span><button className="icon-button" aria-label="Sign out" onClick={() => { void signOut(); }}><LogOut size={15} /></button></>}
        </div>
      </div>
    </aside>
  );
}
