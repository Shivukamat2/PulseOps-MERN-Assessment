import { Router } from "express";
import {
  createMonitor,
  deleteMonitor,
  getMonitor,
  listCheckHistory,
  listIncidentHistory,
  listMonitors,
  runManualCheck,
  updateMonitor,
} from "../controllers/monitor.controller.js";
import validate from "../middleware/validate.js";
import asyncHandler from "../utils/asyncHandler.js";
import {
  createMonitorSchema,
  listMonitorsQuerySchema,
  monitorIdParamsSchema,
  updateMonitorSchema,
} from "../validators/monitor.validator.js";

const router = Router();

router.post(
  "/",
  validate(createMonitorSchema),
  asyncHandler(createMonitor),
);
router.get(
  "/",
  validate(listMonitorsQuerySchema, "query"),
  asyncHandler(listMonitors),
);
router.get(
  "/:id",
  validate(monitorIdParamsSchema, "params"),
  asyncHandler(getMonitor),
);
router.post(
  "/:id/check",
  validate(monitorIdParamsSchema, "params"),
  asyncHandler(runManualCheck),
);
router.get(
  "/:id/checks",
  validate(monitorIdParamsSchema, "params"),
  validate(listMonitorsQuerySchema, "query"),
  asyncHandler(listCheckHistory),
);
router.get(
  "/:id/incidents",
  validate(monitorIdParamsSchema, "params"),
  validate(listMonitorsQuerySchema, "query"),
  asyncHandler(listIncidentHistory),
);
router.patch(
  "/:id",
  validate(monitorIdParamsSchema, "params"),
  validate(updateMonitorSchema),
  asyncHandler(updateMonitor),
);
router.delete(
  "/:id",
  validate(monitorIdParamsSchema, "params"),
  asyncHandler(deleteMonitor),
);

export default router;
