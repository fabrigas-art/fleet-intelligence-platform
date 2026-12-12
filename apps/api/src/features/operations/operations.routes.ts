import { Router } from "express";
import { prisma } from "../../db/prisma.js";
import { authenticate } from "../../middleware/authenticate.js";
import { getPagination } from "../../middleware/pagination.js";

export const operationsRouter = Router();
operationsRouter.use(authenticate);

operationsRouter.get("/notifications", async (req, res, next) => {
  try {
    const { page, pageSize, skip, take } = getPagination(req.query);
    const where = { companyId: req.auth!.companyId, OR: [{ userId: null }, { userId: req.auth!.userId }] };
    const [data, total, unread] = await Promise.all([
      prisma.notification.findMany({ where, skip, take, orderBy: { createdAt: "desc" } }),
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { ...where, readAt: null } }),
    ]);
    res.json({ data, unread, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
  } catch (error) { next(error); }
});

operationsRouter.get("/dashboard", async (req, res, next) => {
  try {
    const companyId = req.auth!.companyId;
    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    const [vehicleCounts, tripsToday, fuelToday, maintenanceDue, criticalAlerts] = await Promise.all([
      prisma.vehicle.groupBy({ by: ["status"], where: { companyId }, _count: { _all: true } }),
      prisma.trip.count({ where: { companyId, plannedStartAt: { gte: dayStart } } }),
      prisma.fuelRecord.aggregate({ where: { vehicle: { companyId }, purchasedAt: { gte: dayStart } }, _sum: { cost: true } }),
      prisma.maintenance.count({ where: { vehicle: { companyId }, status: "SCHEDULED", dueAt: { lte: new Date(Date.now() + 7 * 86400000) } } }),
      prisma.notification.count({ where: { companyId, severity: { in: ["CRITICAL", "EMERGENCY"] }, readAt: null } }),
    ]);
    res.json({ data: { vehicleCounts, tripsToday, fuelCostToday: fuelToday._sum.cost ?? 0, maintenanceDue, criticalAlerts } });
  } catch (error) { next(error); }
});
