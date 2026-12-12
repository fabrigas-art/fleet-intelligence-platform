import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../db/prisma.js";
import { authenticate, authorize } from "../../middleware/authenticate.js";
import { getPagination } from "../../middleware/pagination.js";
import { validateBody } from "../../middleware/validate.js";
import { HttpError } from "../../utils/errors.js";

export const resourcesRouter = Router();
resourcesRouter.use(authenticate);

resourcesRouter.get("/drivers", async (req, res, next) => {
  try {
    const { page, pageSize, skip, take, search } = getPagination(req.query);
    const where = {
      companyId: req.auth!.companyId,
      ...(search ? { OR: [{ employeeNumber: { contains: search, mode: "insensitive" as const } }, { licenseNumber: { contains: search, mode: "insensitive" as const } }, { user: { is: { OR: [{ firstName: { contains: search, mode: "insensitive" as const } }, { lastName: { contains: search, mode: "insensitive" as const } }] } } }] } : {}),
    };
    const [data, total] = await Promise.all([
      prisma.driver.findMany({ where, skip, take, orderBy: { createdAt: "desc" }, include: { user: { select: { id: true, firstName: true, lastName: true, email: true } }, assignments: { where: { endsAt: null }, include: { vehicle: true } } } }),
      prisma.driver.count({ where }),
    ]);
    res.json({ data, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch (error) { next(error); }
});

resourcesRouter.get("/driver-incidents", async (req, res, next) => {
  try {
    const { page, pageSize, skip, take } = getPagination(req.query);
    const where = { companyId: req.auth!.companyId };
    const [data, total] = await Promise.all([
      prisma.driverIncident.findMany({ where, skip, take, orderBy: { occurredAt: "desc" }, include: { driver: { include: { user: { select: { firstName: true, lastName: true } } } }, vehicle: { select: { id: true, plateNumber: true } } } }),
      prisma.driverIncident.count({ where }),
    ]);
    res.json({ data, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch (error) { next(error); }
});

resourcesRouter.get("/fuel", async (req, res, next) => {
  try {
    const { page, pageSize, skip, take } = getPagination(req.query);
    const where = { vehicle: { companyId: req.auth!.companyId } };
    const [data, total, totals] = await Promise.all([
      prisma.fuelRecord.findMany({ where, skip, take, orderBy: { purchasedAt: "desc" }, include: { vehicle: { select: { id: true, plateNumber: true, make: true, model: true } } } }),
      prisma.fuelRecord.count({ where }),
      prisma.fuelRecord.aggregate({ where, _sum: { quantityLitres: true, cost: true }, _avg: { quantityLitres: true, cost: true } }),
    ]);
    res.json({ data, summary: { litres: totals._sum.quantityLitres ?? 0, cost: totals._sum.cost ?? 0, averageLitres: totals._avg.quantityLitres ?? 0 }, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch (error) { next(error); }
});

resourcesRouter.post("/fuel", authorize("ADMIN", "FLEET_MANAGER", "DRIVER"), validateBody(z.object({
  vehicleId: z.string().min(1), quantityLitres: z.number().positive().max(5000), cost: z.number().nonnegative(),
  odometerKm: z.number().nonnegative(), stationName: z.string().max(120).optional(), purchasedAt: z.coerce.date(),
})), async (req, res, next) => {
  try {
    const vehicle = await prisma.vehicle.findFirst({ where: { id: req.body.vehicleId, companyId: req.auth!.companyId }, select: { id: true } });
    if (!vehicle) throw new HttpError(404, "Vehicle not found", "VEHICLE_NOT_FOUND");
    const record = await prisma.fuelRecord.create({ data: req.body });
    await prisma.auditLog.create({ data: { companyId: req.auth!.companyId, userId: req.auth!.userId, action: "fuel.create", entity: "FuelRecord", entityId: record.id } });
    res.status(201).json({ data: record });
  } catch (error) { next(error); }
});

resourcesRouter.get("/maintenance", async (req, res, next) => {
  try {
    const { page, pageSize, skip, take, search } = getPagination(req.query);
    const where = { vehicle: { companyId: req.auth!.companyId }, ...(search ? { title: { contains: search, mode: "insensitive" as const } } : {}) };
    const [data, total] = await Promise.all([
      prisma.maintenance.findMany({ where, skip, take, orderBy: [{ dueAt: "asc" }, { createdAt: "desc" }], include: { vehicle: { select: { id: true, plateNumber: true, make: true, model: true } } } }),
      prisma.maintenance.count({ where }),
    ]);
    res.json({ data, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch (error) { next(error); }
});

resourcesRouter.post("/maintenance", authorize("ADMIN", "FLEET_MANAGER", "GARAGE_MANAGER", "MECHANIC"), validateBody(z.object({
  vehicleId: z.string().min(1), title: z.string().trim().min(2).max(150), description: z.string().max(1000).optional(),
  dueAt: z.coerce.date().optional(), dueOdometerKm: z.number().nonnegative().optional(), estimatedCost: z.number().nonnegative().optional(),
})), async (req, res, next) => {
  try {
    const vehicle = await prisma.vehicle.findFirst({ where: { id: req.body.vehicleId, companyId: req.auth!.companyId }, select: { id: true } });
    if (!vehicle) throw new HttpError(404, "Vehicle not found", "VEHICLE_NOT_FOUND");
    const record = await prisma.maintenance.create({ data: req.body });
    await prisma.auditLog.create({ data: { companyId: req.auth!.companyId, userId: req.auth!.userId, action: "maintenance.create", entity: "Maintenance", entityId: record.id } });
    res.status(201).json({ data: record });
  } catch (error) { next(error); }
});

resourcesRouter.get("/garages", async (req, res, next) => {
  try {
    const { page, pageSize, skip, take, search } = getPagination(req.query);
    const where = { companyId: req.auth!.companyId, ...(search ? { name: { contains: search, mode: "insensitive" as const } } : {}) };
    const [data, total] = await Promise.all([
      prisma.garage.findMany({ where, skip, take, orderBy: { name: "asc" }, include: { _count: { select: { workOrders: true } } } }),
      prisma.garage.count({ where }),
    ]);
    res.json({ data, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch (error) { next(error); }
});

resourcesRouter.get("/inventory", async (req, res, next) => {
  try {
    const { page, pageSize, skip, take, search } = getPagination(req.query);
    const where = {
      garage: { companyId: req.auth!.companyId },
      ...(search ? { OR: [{ name: { contains: search, mode: "insensitive" as const } }, { sku: { contains: search, mode: "insensitive" as const } }] } : {}),
    };
    const [data, total] = await Promise.all([
      prisma.inventoryItem.findMany({ where, skip, take, orderBy: { name: "asc" }, include: { garage: { select: { id: true, name: true } } } }),
      prisma.inventoryItem.count({ where }),
    ]);
    res.json({ data, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch (error) { next(error); }
});

resourcesRouter.get("/work-orders", async (req, res, next) => {
  try {
    const { page, pageSize, skip, take } = getPagination(req.query);
    const where = { vehicle: { companyId: req.auth!.companyId } };
    const [data, total] = await Promise.all([
      prisma.workOrder.findMany({ where, skip, take, orderBy: { openedAt: "desc" }, include: { vehicle: { select: { id: true, plateNumber: true, make: true, model: true } }, garage: true, mechanic: { select: { id: true, firstName: true, lastName: true } }, parts: true } }),
      prisma.workOrder.count({ where }),
    ]);
    res.json({ data, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch (error) { next(error); }
});

resourcesRouter.post("/work-orders", authorize("ADMIN", "FLEET_MANAGER", "GARAGE_MANAGER", "MECHANIC"), validateBody(z.object({
  vehicleId: z.string().min(1),
  title: z.string().trim().min(2).max(150),
  description: z.string().trim().max(1000).optional(),
  garageId: z.string().min(1).optional(),
})), async (req, res, next) => {
  try {
    const [vehicle, garage] = await Promise.all([
      prisma.vehicle.findFirst({ where: { id: req.body.vehicleId, companyId: req.auth!.companyId }, select: { id: true } }),
      req.body.garageId ? prisma.garage.findFirst({ where: { id: req.body.garageId, companyId: req.auth!.companyId }, select: { id: true } }) : Promise.resolve(null),
    ]);
    if (!vehicle) throw new HttpError(404, "Vehicle not found", "VEHICLE_NOT_FOUND");
    if (req.body.garageId && !garage) throw new HttpError(404, "Garage not found", "GARAGE_NOT_FOUND");
    const workOrder = await prisma.workOrder.create({
      data: { vehicleId: vehicle.id, garageId: garage?.id, title: req.body.title, description: req.body.description },
    });
    await prisma.auditLog.create({ data: { companyId: req.auth!.companyId, userId: req.auth!.userId, action: "work-order.create", entity: "WorkOrder", entityId: workOrder.id } });
    res.status(201).json({ data: workOrder });
  } catch (error) { next(error); }
});

resourcesRouter.get("/documents", async (req, res, next) => {
  try {
    const { page, pageSize, skip, take } = getPagination(req.query);
    const where = { companyId: req.auth!.companyId };
    const [data, total] = await Promise.all([
      prisma.document.findMany({ where, skip, take, orderBy: { createdAt: "desc" }, include: { vehicle: { select: { id: true, plateNumber: true } } } }),
      prisma.document.count({ where }),
    ]);
    res.json({ data, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch (error) { next(error); }
});

resourcesRouter.get("/reports", async (req, res, next) => {
  try {
    const { page, pageSize, skip, take } = getPagination(req.query);
    const where = { companyId: req.auth!.companyId };
    const [data, total] = await Promise.all([
      prisma.report.findMany({ where, skip, take, orderBy: { createdAt: "desc" } }),
      prisma.report.count({ where }),
    ]);
    res.json({ data, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch (error) { next(error); }
});

resourcesRouter.get("/audit-logs", authorize("ADMIN", "CEO"), async (req, res, next) => {
  try {
    const { page, pageSize, skip, take } = getPagination(req.query);
    const where = { companyId: req.auth!.companyId };
    const [data, total] = await Promise.all([
      prisma.auditLog.findMany({ where, skip, take, orderBy: { createdAt: "desc" }, include: { user: { select: { firstName: true, lastName: true, email: true } } } }),
      prisma.auditLog.count({ where }),
    ]);
    res.json({ data, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch (error) { next(error); }
});

resourcesRouter.get("/users", authorize("ADMIN"), async (req, res, next) => {
  try {
    const { page, pageSize, skip, take, search } = getPagination(req.query);
    const where = {
      companyId: req.auth!.companyId,
      ...(search ? { OR: [{ email: { contains: search, mode: "insensitive" as const } }, { firstName: { contains: search, mode: "insensitive" as const } }, { lastName: { contains: search, mode: "insensitive" as const } }] } : {}),
    };
    const [data, total] = await Promise.all([
      prisma.user.findMany({ where, skip, take, orderBy: { createdAt: "desc" }, select: { id: true, email: true, firstName: true, lastName: true, status: true, createdAt: true, role: { select: { id: true, key: true, name: true } } } }),
      prisma.user.count({ where }),
    ]);
    res.json({ data, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch (error) { next(error); }
});

resourcesRouter.get("/company", async (req, res, next) => {
  try {
    const company = await prisma.company.findUnique({ where: { id: req.auth!.companyId }, select: { id: true, name: true, slug: true, timezone: true, currency: true, createdAt: true } });
    if (!company) throw new HttpError(404, "Organization not found", "COMPANY_NOT_FOUND");
    res.json({ data: company });
  } catch (error) { next(error); }
});

resourcesRouter.get("/geofences", async (req, res, next) => {
  try {
    const { page, pageSize, skip, take } = getPagination(req.query);
    const where = { companyId: req.auth!.companyId };
    const [data, total] = await Promise.all([
      prisma.geofence.findMany({ where, skip, take, orderBy: { name: "asc" }, include: { events: { orderBy: { occurredAt: "desc" }, take: 10 } } }),
      prisma.geofence.count({ where }),
    ]);
    res.json({ data, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch (error) { next(error); }
});

resourcesRouter.get("/analytics/summary", async (req, res, next) => {
  try {
    const companyId = req.auth!.companyId;
    const [vehicles, drivers, trips, fuel, maintenance, emissions] = await Promise.all([
      prisma.vehicle.count({ where: { companyId } }),
      prisma.driver.count({ where: { companyId, status: "ACTIVE" } }),
      prisma.trip.groupBy({ by: ["status"], where: { companyId }, _count: { _all: true } }),
      prisma.fuelRecord.aggregate({ where: { vehicle: { companyId } }, _sum: { cost: true, quantityLitres: true } }),
      prisma.workOrder.aggregate({ where: { vehicle: { companyId } }, _sum: { labourCost: true, partsCost: true } }),
      prisma.fuelRecord.aggregate({ where: { vehicle: { companyId } }, _sum: { quantityLitres: true } }),
    ]);
    const fuelLitres = emissions._sum.quantityLitres ?? 0;
    res.json({ data: { vehicles, activeDrivers: drivers, trips, fuelSpend: fuel._sum.cost ?? 0, fuelLitres, maintenanceSpend: Number(maintenance._sum.labourCost ?? 0) + Number(maintenance._sum.partsCost ?? 0), estimatedCo2Kg: Math.round(fuelLitres * 2.68) } });
  } catch (error) { next(error); }
});
