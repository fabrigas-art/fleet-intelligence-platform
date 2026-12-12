export const fleetVehicles = [
  { id: "VH-2048", model: "Mercedes-Benz Sprinter", plate: "KDA 482N", driver: "Amara Niyonzima", status: "On trip", health: 94, fuel: 78, location: "Kigali → Musanze", color: "blue" },
  { id: "VH-1932", model: "Toyota Hilux", plate: "RAC 291F", driver: "Jean-Paul Uwase", status: "Available", health: 88, fuel: 64, location: "Kigali Depot", color: "green" },
  { id: "VH-1751", model: "Isuzu N-Series", plate: "RAB 175C", driver: "Eric Habimana", status: "On trip", health: 72, fuel: 41, location: "Huye → Kigali", color: "amber" },
  { id: "VH-1610", model: "Toyota Land Cruiser", plate: "RAC 610G", driver: "Unassigned", status: "Maintenance", health: 39, fuel: 22, location: "Central Garage", color: "red" },
];

export const navGroups = [
  { label: "WORKSPACE", items: [
    { label: "Command center", path: "/", icon: "LayoutDashboard" },
    { label: "Vehicles", path: "/vehicles", icon: "Truck" },
    { label: "Drivers", path: "/drivers", icon: "UsersRound" },
    { label: "Trips & dispatch", path: "/trips", icon: "Route" },
    { label: "Live map", path: "/map", icon: "Map" },
  ] },
  { label: "OPERATIONS", items: [
    { label: "Fuel", path: "/fuel", icon: "Fuel" },
    { label: "Garage", path: "/garage", icon: "Wrench" },
    { label: "Maintenance", path: "/maintenance", icon: "CalendarClock" },
    { label: "Documents", path: "/documents", icon: "Files" },
  ] },
  { label: "INTELLIGENCE", items: [
    { label: "Analytics", path: "/analytics", icon: "ChartNoAxesCombined" },
    { label: "Reports", path: "/reports", icon: "FileBarChart" },
    { label: "AI assistant", path: "/assistant", icon: "Sparkles" },
    { label: "Audit logs", path: "/audit", icon: "ClipboardList" },
  ] },
];
