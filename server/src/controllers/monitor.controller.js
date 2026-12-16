import * as monitorService from "../services/monitor.service.js";
import * as monitoringService from "../services/monitoring.service.js";

export async function createMonitor(req, res) {
  const monitor = await monitorService.createMonitor(req.validated.body);
  res.status(201).json({ data: monitor });
}

export async function listMonitors(req, res) {
  const result = await monitorService.listMonitors(req.validated.query);
  res.status(200).json({
    data: result.monitors,
    pagination: result.pagination,
  });
}

export async function getMonitor(req, res) {
  const monitor = await monitorService.getMonitorById(req.validated.params.id);
  res.status(200).json({ data: monitor });
}

export async function updateMonitor(req, res) {
  const monitor = await monitorService.updateMonitor(
    req.validated.params.id,
    req.validated.body,
  );
  res.status(200).json({ data: monitor });
}

export async function deleteMonitor(req, res) {
  await monitorService.deleteMonitor(req.validated.params.id);
  res.status(204).end();
}

export async function runManualCheck(req, res) {
  const result = await monitoringService.runMonitorCheck(
    req.validated.params.id,
  );
  res.status(200).json({ data: result });
}

export async function listCheckHistory(req, res) {
  const result = await monitoringService.listCheckHistory(
    req.validated.params.id,
    req.validated.query,
  );
  res.status(200).json({ data: result.items, pagination: result.pagination });
}

export async function listIncidentHistory(req, res) {
  const result = await monitoringService.listIncidentHistory(
    req.validated.params.id,
    req.validated.query,
  );
  res.status(200).json({ data: result.items, pagination: result.pagination });
}
