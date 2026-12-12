import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Bell, Command as CommandIcon, Plus, Search, X } from "lucide-react";

const titles: Record<string, string> = { "/": "Command center", "/vehicles": "Vehicles", "/drivers": "Drivers", "/trips": "Trips & dispatch", "/map": "Live map", "/fuel": "Fuel management", "/garage": "Garage", "/maintenance": "Maintenance", "/documents": "Documents", "/analytics": "Analytics", "/reports": "Reports", "/assistant": "AI assistant", "/audit": "Audit logs", "/settings": "Settings", "/notifications": "Notifications" };
const destinations = [
  { label: "Command center", path: "/" }, { label: "Vehicles", path: "/vehicles" },
  { label: "Drivers", path: "/drivers" }, { label: "Trips & dispatch", path: "/trips" },
  { label: "Live map", path: "/map" }, { label: "Fuel management", path: "/fuel" },
  { label: "Garage", path: "/garage" }, { label: "Maintenance", path: "/maintenance" },
  { label: "Documents", path: "/documents" }, { label: "Analytics", path: "/analytics" },
  { label: "Reports", path: "/reports" }, { label: "Notifications", path: "/notifications" },
  { label: "Settings", path: "/settings" },
];

export default function Header() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  const results = useMemo(() => destinations.filter((item) => item.label.toLowerCase().includes(query.trim().toLowerCase())), [query]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
      if (event.key === "Escape") setSearchOpen(false);
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  useEffect(() => {
    if (searchOpen) searchInput.current?.focus();
    else setQuery("");
  }, [searchOpen]);

  function go(path: string) {
    navigate(path);
    setSearchOpen(false);
  }

  return <>
    <header className="topbar">
      <div className="breadcrumbs"><span>Northstar Fleet</span><span className="crumb-slash">/</span><strong>{titles[location.pathname] ?? "Workspace"}</strong></div>
      <div className="topbar-actions">
        <button className="search-trigger" onClick={() => setSearchOpen(true)} aria-label="Search workspace"><Search size={15} /><span>Search anything...</span><kbd><CommandIcon size={11} /> K</kbd></button>
        <button className="icon-button notification-button" aria-label="Open notifications" onClick={() => go("/notifications")}><Bell size={17} /><i /></button>
        <button className="button button-primary button-small" onClick={() => go("/trips")}><Plus size={15} /> New trip</button>
        <span className="workspace-period" aria-label="Dashboard period">Today</span>
      </div>
    </header>
    {searchOpen && <div className="dialog-backdrop search-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSearchOpen(false); }}>
      <section className="search-dialog" role="dialog" aria-modal="true" aria-label="Search workspace">
        <div className="search-dialog-input"><Search size={17} /><input ref={searchInput} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search pages..." aria-label="Search pages" /><kbd>ESC</kbd><button className="icon-button" onClick={() => setSearchOpen(false)} aria-label="Close search"><X size={15} /></button></div>
        <div className="search-results" role="listbox" aria-label="Workspace pages">
          {results.map((item) => <button key={item.path} role="option" aria-selected="false" onClick={() => go(item.path)}><span>{item.label}</span><small>{item.path}</small></button>)}
          {!results.length && <p>No matching pages.</p>}
        </div>
        <div className="search-dialog-hint">Use Ctrl/⌘ K to open search · Escape to close</div>
      </section>
    </div>}
  </>;
}
