import apiClient from "./client.js";

export async function fetchMonitors(params = { page: 1, limit: 100 }) {
  const { data } = await apiClient.get("/monitors", { params });
  return data;
}

export async function createMonitor(payload) {
  const { data } = await apiClient.post("/monitors", payload);
  return data.data;
}

export async function updateMonitor(id, payload) {
  const { data } = await apiClient.patch(`/monitors/${id}`, payload);
  return data.data;
}

export async function deleteMonitor(id) {
  await apiClient.delete(`/monitors/${id}`);
}

export async function runManualCheck(id) {
  const { data } = await apiClient.post(`/monitors/${id}/check`);
  return data.data;
}

export async function fetchCheckHistory(id, params = { page: 1, limit: 100 }) {
  const { data } = await apiClient.get(`/monitors/${id}/checks`, { params });
  return data;
}

export async function fetchIncidentHistory(
  id,
  params = { page: 1, limit: 20 },
) {
  const { data } = await apiClient.get(`/monitors/${id}/incidents`, { params });
  return data;
}
