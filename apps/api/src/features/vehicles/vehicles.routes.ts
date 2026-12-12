import { Router } from "express";
import { VehicleStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db/prisma.js";
import { authenticate, authorize } from "../../middleware/authenticate.js";
import { getPagination } from "../../middleware/pagination.js";
import { validateBody } from "../../middleware/validate.js";
import { HttpError } from "../../utils/errors.js";

export const vehiclesRouter = Router();
const createVehicleSchema = z.object({
  plateNumber: z.string().trim().min(2).max(20),
  make: z.string().trim().min(1).max(80),
  model: z.string().trim().min(1).max(80),
  year: z.number().int().min(1900).max(2100).optional(),
  vin: z.string().trim().max(40).optional(),
  status: z.nativeEnum(VehicleStatus).optional(),
  odometerKm: z.number().nonnegative().optional(),
});
const statusValues = Object.values(VehicleStatus);

vehiclesRouter.use(authenticate);
vehiclesRouter.get("/", async (req, res, next) => {
  try {
    const { page, pageSize, skip, take, sortOrder, search } = getPagination(req.query);
    const requestedStatus = typeof req.query.status === "string" && statusValues.includes(req.query.status as VehicleStatus) ? req.query.status as VehicleStatus : undefined;
    const where = {
      companyId: req.auth!.companyId,
      ...(requestedStatus ? { status: requestedStatus } : {}),
      ...(search ? { OR: [{ plateNumber: { contains: search, mode: "insensitive" as const } }, { make: { contains: search, mode: "insensitive" as const } }, { model: { contains: search, mode: "insensitive" as const } }] } : {}),
    };
    const sortKey = typeof req.query.sortBy === "string" && ["plateNumber", "make", "model", "createdAt", "healthScore"].includes(req.query.sortBy) ? req.query.sortBy : "createdAt";
    const [items, total] = await Promise.all([
      prisma.vehicle.findMany({ where, skip, take, orderBy: { [sortKey]: sortOrder }, include: { driverAssignments: { where: { endsAt: null }, take: 1, include: { driver: { include: { user: { select: { firstName: true, lastName: true } } } } } } } }),
      prisma.vehicle.count({ where }),
    ]);
    res.json({ data: items, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch (error) { next(error); }
});

vehiclesRouter.get("/:id", async (req, res, next) => {
  try {
    const vehicle = await prisma.vehicle.findFirst({
      where: { id: req.params.id, companyId: req.auth!.companyId },
      include: {
        driverAssignments: { where: { endsAt: null }, include: { driver: { include: { user: { select: { firstName: true, lastName: true, email: true } } } } } },
        maintenance: { orderBy: { createdAt: "desc" }, take: 10 },
        workOrders: { orderBy: { openedAt: "desc" }, take: 10 },
        documents: { orderBy: { createdAt: "desc" } },
        locations: { orderBy: { recordedAt: "desc" }, take: 1 },
        trips: { orderBy: { plannedStartAt: "desc" }, take: 10 },
      },
    });
    if (!vehicle) throw new HttpError(404, "Vehicle not found", "VEHICLE_NOT_FOUND");
    res.json({ data: vehicle });
  } catch (error) { next(error); }
});

vehiclesRouter.post("/", authorize("ADMIN", "FLEET_MANAGER"), validateBody(createVehicleSchema), async (req, res, next) => {
  try {
    const vehicle = await prisma.vehicle.create({ data: { ...req.body, companyId: req.auth!.companyId } });
    await prisma.auditLog.create({ data: { companyId: req.auth!.companyId, userId: req.auth!.userId, action: "vehicle.create", entity: "Vehicle", entityId: vehicle.id } });
    res.status(201).json({ data: vehicle });
  } catch (error) { next(error); }
});
