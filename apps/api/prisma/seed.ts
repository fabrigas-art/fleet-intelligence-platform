import bcrypt from "bcryptjs";
import { prisma } from "../src/db/prisma.js";
const roleDefinitions = [
  ["ADMIN", "Admin"], ["FLEET_MANAGER", "Fleet Manager"], ["DISPATCHER", "Dispatcher"],
  ["GARAGE_MANAGER", "Garage Manager"], ["MECHANIC", "Mechanic"], ["DRIVER", "Driver"], ["CEO", "CEO"],
] as const;
const permissionDefinitions = [
  ["vehicles:read", "View vehicles"], ["vehicles:write", "Manage vehicles"],
  ["drivers:read", "View drivers"], ["drivers:write", "Manage drivers"],
  ["trips:read", "View trips"], ["trips:write", "Manage trips"],
  ["maintenance:read", "View maintenance"], ["maintenance:write", "Manage maintenance"],
  ["reports:read", "View reports"], ["users:manage", "Manage organization users"],
] as const;

async function main() {
  const company = await prisma.company.upsert({
    where: { slug: "northstar-fleet" },
    update: {},
    create: { name: "Northstar Fleet", slug: "northstar-fleet", timezone: "Africa/Kigali", currency: "USD" },
  });
  const roles = new Map<string, string>();
  for (const [key, name] of roleDefinitions) {
    const role = await prisma.role.upsert({
      where: { companyId_key: { companyId: company.id, key } },
      update: { name },
      create: { companyId: company.id, key, name, isSystem: true },
    });
    roles.set(key, role.id);
  }
  const permissions = [];
  for (const [key, description] of permissionDefinitions) {
    permissions.push(await prisma.permission.upsert({ where: { key }, update: { description }, create: { key, description } }));
  }
  for (const [roleKey, permissionKeys] of [
    ["ADMIN", permissionDefinitions.map(([key]) => key)],
    ["FLEET_MANAGER", ["vehicles:read", "vehicles:write", "drivers:read", "drivers:write", "trips:read", "trips:write", "maintenance:read", "maintenance:write", "reports:read"]],
    ["DISPATCHER", ["vehicles:read", "drivers:read", "trips:read", "trips:write"]],
    ["GARAGE_MANAGER", ["vehicles:read", "maintenance:read", "maintenance:write"]],
    ["MECHANIC", ["vehicles:read", "maintenance:read", "maintenance:write"]],
    ["DRIVER", ["vehicles:read", "trips:read"]],
    ["CEO", ["vehicles:read", "drivers:read", "trips:read", "maintenance:read", "reports:read"]],
  ] as [string, string[]][]) {
    const roleId = roles.get(roleKey)!;
    for (const permissionKey of permissionKeys) {
      const permission = permissions.find((item) => item.key === permissionKey)!;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId, permissionId: permission.id } },
        update: {},
        create: { roleId, permissionId: permission.id },
      });
    }
  }

  const adminEmail = "admin@northstar.example";
  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      companyId: company.id, roleId: roles.get("ADMIN")!, email: adminEmail,
      passwordHash: await bcrypt.hash("FleetDemo!2026", 12), firstName: "Alex", lastName: "Morgan",
      status: "ACTIVE", emailVerifiedAt: new Date(),
    },
  });
  const driverData = [
    { email: "amara.n@northstar.example", firstName: "Amara", lastName: "Niyonzima", employeeNumber: "DR-104", licenseNumber: "RW-B-884120", licenseClass: "B", safetyScore: 96 },
    { email: "jean-paul.u@northstar.example", firstName: "Jean-Paul", lastName: "Uwase", employeeNumber: "DR-087", licenseNumber: "RW-C-102934", licenseClass: "C", safetyScore: 91 },
    { email: "eric.h@northstar.example", firstName: "Eric", lastName: "Habimana", employeeNumber: "DR-116", licenseNumber: "RW-C-775301", licenseClass: "C", safetyScore: 78 },
  ];
  const drivers = [];
  for (const item of driverData) {
    const user = await prisma.user.upsert({
      where: { email: item.email },
      update: {},
      create: { companyId: company.id, roleId: roles.get("DRIVER")!, email: item.email, passwordHash: await bcrypt.hash("FleetDriver!2026", 12), firstName: item.firstName, lastName: item.lastName, status: "ACTIVE", emailVerifiedAt: new Date() },
    });
    const driver = await prisma.driver.upsert({
      where: { companyId_employeeNumber: { companyId: company.id, employeeNumber: item.employeeNumber } },
      update: { userId: user.id, safetyScore: item.safetyScore },
      create: { companyId: company.id, userId: user.id, employeeNumber: item.employeeNumber, licenseNumber: item.licenseNumber, licenseClass: item.licenseClass, licenseExpiresAt: new Date("2027-12-31"), safetyScore: item.safetyScore },
    });
    drivers.push(driver);
  }
  const vehicleData = [
    { plateNumber: "KDA 482N", make: "Mercedes-Benz", model: "Sprinter", year: 2022, status: "ON_TRIP" as const, odometerKm: 48120, healthScore: 94, fuelLevelPercent: 78 },
    { plateNumber: "RAC 291F", make: "Toyota", model: "Hilux", year: 2023, status: "AVAILABLE" as const, odometerKm: 22780, healthScore: 88, fuelLevelPercent: 64 },
    { plateNumber: "RAB 175C", make: "Isuzu", model: "N-Series", year: 2021, status: "ON_TRIP" as const, odometerKm: 91840, healthScore: 72, fuelLevelPercent: 41 },
    { plateNumber: "RAC 610G", make: "Toyota", model: "Land Cruiser", year: 2020, status: "MAINTENANCE" as const, odometerKm: 126300, healthScore: 39, fuelLevelPercent: 22 },
  ];
  const vehicles = [];
  for (const item of vehicleData) {
    vehicles.push(await prisma.vehicle.upsert({
      where: { companyId_plateNumber: { companyId: company.id, plateNumber: item.plateNumber } },
      update: item,
      create: { companyId: company.id, ...item },
    }));
  }
  for (const [index, vehicle] of vehicles.slice(0, 3).entries()) {
    await prisma.driverAssignment.upsert({
      where: { id: `seed-assignment-${index + 1}` },
      update: { driverId: drivers[index].id, vehicleId: vehicle.id, endsAt: null },
      create: { id: `seed-assignment-${index + 1}`, driverId: drivers[index].id, vehicleId: vehicle.id, startsAt: new Date() },
    });
  }
  for (const [index, vehicle] of vehicles.slice(0, 3).entries()) {
    await prisma.gpsLocation.upsert({
      where: { id: `seed-location-${index + 1}` },
      update: { recordedAt: new Date() },
      create: {
        id: `seed-location-${index + 1}`, vehicleId: vehicle.id,
        latitude: [-1.9441, -1.9578, -1.9897][index], longitude: [30.0619, 30.1032, 30.0502][index],
        speedKph: [48, 0, 62][index], heading: [14, 0, 218][index], recordedAt: new Date(),
      },
    });
  }
  const garage = await prisma.garage.upsert({
    where: { id: "northstar-central-garage" },
    update: {},
    create: { id: "northstar-central-garage", companyId: company.id, name: "Central Garage", address: "Kigali, Rwanda", isInternal: true },
  });
  const tripData = [
    { reference: "TR-250519-01", vehicleId: vehicles[0].id, driverId: drivers[0].id, origin: "Kigali Depot", destination: "Musanze", status: "IN_PROGRESS" as const, plannedStartAt: new Date() },
    { reference: "TR-250519-02", vehicleId: vehicles[2].id, driverId: drivers[2].id, origin: "Huye", destination: "Kigali Depot", status: "IN_PROGRESS" as const, plannedStartAt: new Date() },
  ];
  for (const trip of tripData) {
    await prisma.trip.upsert({
      where: { companyId_reference: { companyId: company.id, reference: trip.reference } },
      update: { status: trip.status },
      create: { companyId: company.id, dispatcherId: admin.id, ...trip },
    });
  }
  await prisma.maintenance.upsert({
    where: { id: "seed-maintenance-vh1610" },
    update: {},
    create: { id: "seed-maintenance-vh1610", vehicleId: vehicles[3].id, title: "Scheduled 120,000 km service", status: "SCHEDULED", dueAt: new Date(Date.now() + 86400000), dueOdometerKm: 126500 },
  });
  await prisma.workOrder.upsert({
    where: { id: "seed-work-order-vh1610" },
    update: {},
    create: { id: "seed-work-order-vh1610", vehicleId: vehicles[3].id, garageId: garage.id, title: "Brake pad inspection and service", status: "OPEN" },
  });
  const alerts = [
    { severity: "CRITICAL" as const, title: "Engine temperature elevated", message: "VH-1751 reported an elevated engine temperature. Review the vehicle telemetry." },
    { severity: "WARNING" as const, title: "Service overdue by 240 km", message: "VH-1610 is overdue for scheduled service." },
    { severity: "WARNING" as const, title: "Low battery voltage detected", message: "VH-1842 battery voltage is below the recommended threshold." },
    { severity: "INFO" as const, title: "Insurance renewal approaching", message: "Three vehicle insurance policies expire within five days." },
  ];
  for (const item of alerts) {
    const exists = await prisma.notification.findFirst({ where: { companyId: company.id, title: item.title } });
    if (!exists) await prisma.notification.create({ data: { companyId: company.id, ...item } });
  }
  console.log("Seed complete. Admin login: admin@northstar.example / FleetDemo!2026");
}

main()
  .catch((error: unknown) => { console.error("Seed failed:", error); process.exitCode = 1; })
  .finally(async () => { await prisma.$disconnect(); });
