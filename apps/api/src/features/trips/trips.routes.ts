import { Router } from "express";
import { TripStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db/prisma.js";
import { authenticate, authorize } from "../../middleware/authenticate.js";
import { getPagination } from "../../middleware/pagination.js";
import { validateBody } from "../../middleware/validate.js";
import { HttpError } from "../../utils/errors.js";

export const tripsRouter = Router();
const tripSchema = z.object({
  vehicleId: z.string().min(1),
  driverId: z.string().min(1),
  reference: z.string().trim().min(2).max(40),
  origin: z.string().trim().min(2).max(200),
  destination: z.string().trim().min(2).max(200),
  cargoDescription: z.string().max(500).optional(),
  plannedStartAt: z.coerce.date(),
  estimatedArrivalAt: z.coerce.date().optional(),
});
tripsRouter.use(authenticate);
tripsRouter.get("/", async (req, res, next) => {
  try {
    const { page, pageSize, skip, take, sortOrder, search } = getPagination(req.query);
    const allowedStatuses = Object.values(TripStatus);
    const status = typeof req.query.status === "string" && allowedStatuses.includes(req.query.status as TripStatus) ? req.query.status as TripStatus : undefined;
    const where = {
      companyId: req.auth!.companyId,
      ...(status ? { status } : {}),
      ...(search ? { OR: [{ reference: { contains: search, mode: "insensitive" as const } }, { origin: { contains: search, mode: "insensitive" as const } }, { destination: { contains: search, mode: "insensitive" as const } }] } : {}),
    };
    const [data, total] = await Promise.all([
      prisma.trip.findMany({ where, skip, take, orderBy: { plannedStartAt: sortOrder }, include: { vehicle: true, driver: { include: { user: { select: { firstName: true, lastName: true } } } }, stops: { orderBy: { sequence: "asc" } } } }),
      prisma.trip.count({ where }),
    ]);
    res.json({ data, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch (error) { next(error); }
});
tripsRouter.post("/", authorize("ADMIN", "FLEET_MANAGER", "DISPATCHER"), validateBody(tripSchema), async (req, res, next) => {
  try {
    const [vehicle, driver] = await Promise.all([
      prisma.vehicle.findFirst({ where: { id: req.body.vehicleId, companyId: req.auth!.companyId } }),
      prisma.driver.findFirst({ where: { id: req.body.driverId, companyId: req.auth!.companyId } }),
    ]);
    if (!vehicle || !driver) throw new HttpError(404, "Vehicle or driver not found in your organization", "ASSIGNMENT_NOT_FOUND");
    if (vehicle.status !== "AVAILABLE") throw new HttpError(409, "Vehicle is not available for assignment", "VEHICLE_UNAVAILABLE");
    const trip = await prisma.$transaction(async (tx) => {
      const overlaps = await tx.trip.findFirst({
        where: {
          companyId: req.auth!.companyId,
          status: { in: ["DRAFT", "SCHEDULED", "IN_PROGRESS"] },
          AND: [
            { OR: [{ status: "IN_PROGRESS" }, { plannedStartAt: { gte: new Date(Date.now() - 12 * 60 * 60 * 1000) } }] },
            { OR: [{ vehicleId: vehicle.id }, { driverId: driver.id }] },
          ],
        },
        select: { id: true },
      });
      if (overlaps) throw new HttpError(409, "Vehicle already has a scheduled or active trip", "VEHICLE_ALREADY_ASSIGNED");
      const isImmediate = req.body.plannedStartAt <= new Date();
      if (isImmediate) {
        const updated = await tx.vehicle.updateMany({ where: { id: vehicle.id, companyId: req.auth!.companyId, status: "AVAILABLE" }, data: { status: "ON_TRIP" } });
        if (updated.count !== 1) throw new HttpError(409, "Vehicle is no longer available for assignment", "VEHICLE_UNAVAILABLE");
      }
      const created = await tx.trip.create({ data: { ...req.body, ...(isImmediate ? { status: "IN_PROGRESS" as const, actualStartAt: new Date() } : {}), companyId: req.auth!.companyId, dispatcherId: req.auth!.userId } });
      await tx.auditLog.create({ data: { companyId: req.auth!.companyId, userId: req.auth!.userId, action: "trip.create", entity: "Trip", entityId: created.id } });
      return created;
    });
    res.status(201).json({ data: trip });
  } catch (error) { next(error); }
});
