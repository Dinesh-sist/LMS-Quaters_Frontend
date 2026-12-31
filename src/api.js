import { getToken, clearAuth } from "./auth";

const API_BASE = (import.meta.env?.VITE_API_URL || "http://localhost:5000").replace(/\/$/, "");

async function request(path, { method = "GET", body, auth = false, redirectOnUnauthorized } = {}) {
  const isFormData = body instanceof FormData || (body && typeof body.append === 'function') || (body && body.toString() === '[object FormData]');
  //console.log("API request:", path, "isFormData:", isFormData, "body:", body);
  const headers = isFormData ? {} : { "Content-Type": "application/json" };
  const token = auth ? getToken() : "";
  if (auth) {
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body == null ? undefined : isFormData ? body : JSON.stringify(body),
    });
  } catch (err) {
    if (err.message.toLowerCase().includes("failed to fetch") || err.name === "TypeError") {
      throw new Error("failed to fetch", { cause: err });
    }
    throw err;
  }


  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) {
      const shouldRedirect = redirectOnUnauthorized ?? Boolean(auth && token);
      if (shouldRedirect) {
        clearAuth();
        window.location.href = "/";
      }
    }
    const message = data?.error || `Request failed (${res.status})`;
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }
  return data;
}

export function login(username, password) {
  return request("/api/auth/login", { method: "POST", body: { username, password } });
}

export function registerEmployee(payload) {
  return request("/api/auth/register-employee", { method: "POST", body: payload });
}

export function lookupEmployee(employeeId, dateOfBirth) {
  return request("/api/employee/lookup", { method: "POST", body: { employeeId, dateOfBirth } });
}

export function forgotUsername(employeeId, dateOfBirth) {
  return request("/api/auth/forgot-username", {
    method: "POST",
    body: { employeeId, dateOfBirth },
  });
}

export function requestPasswordResetOtp(identifier) {
  return request("/api/auth/forgot-password/request-otp", {
    method: "POST",
    body: { identifier },
  });
}

export function verifyPasswordResetOtp(identifier, otp) {
  return request("/api/auth/forgot-password/verify-otp", {
    method: "POST",
    body: { identifier, otp },
  });
}

export function resetEmployeePassword(resetToken, newPassword) {
  return request("/api/auth/forgot-password/reset", {
    method: "POST",
    body: { resetToken, newPassword },
  });
}

export function getEmployeeClasses() {
  return request("/api/employeeupdation/employee/classes", { method: "GET", auth: true });
}

export function updateEmployeeClass(payloadOrEmpId, newClass) {
  const body = typeof payloadOrEmpId === "object"
    ? payloadOrEmpId
    : { empId: payloadOrEmpId, newClass };
  return request("/api/employeeupdation/employee-classes/update", {
    method: "POST",
    body,
    auth: true,
  });
}

export function getQuarterApplications() {
  return request("/api/admin/check-approval", { method: "GET", auth: true });
}

export function saveQuarterApplication(payload) {
  return request("/api/admin/checkapprovalsave", {
    method: "POST",
    body: payload,
    auth: true
  });
}
export function publishApplication(payload) {
  return request("/api/admin/publish", {
    method: "POST",
    body: payload,
    auth: true
  });
}
export function getLatestPublication() {
  return request("/api/admin/publication/latest", {
    method: "GET",
    auth: true,
  });
}
export function stopPublication() {
  return request("/api/admin/stop-publication", {
    method: "POST",
    auth: true,
  });
}
export function generateApprovalMails(payload = {}) {
  return request("/api/admin/generate-approval-mails", {
    method: "POST",
    body: payload,
    auth: true,
  });
}
export function updatePublication(payload) {
  return request("/api/admin/publication/update", {
    method: "PUT",
    body: payload,
    auth: true,
  });
}

export function getHouseAllotmentCommitteeHistory() {
  return request("/api/admin/house-allotment-committee-history", {
    method: "GET",
    auth: true,
  });
}

export function saveHouseAllotmentCommitteeHistory(payload) {
  return request("/api/admin/house-allotment-committee-history", {
    method: "POST",
    body: payload,
    auth: true,
  });
}

export function deleteHouseAllotmentCommitteeHistory(id) {
  return request(`/api/admin/house-allotment-committee-history/${id}`, {
    method: "DELETE",
    auth: true,
  });
}

export function getDashboardStats() {
  return request("/api/estate-quarters/employees-by-type", {
    method: "GET",
    auth: true,
  });
}

export function getQuarterCategories() {
  return request("/api/estate-quarters/categories", {
    method: "GET",
    auth: true,
  });
}

export function getQuarterAreas(category = "") {
  const url = category 
    ? `/api/estate-quarters/areas?category=${encodeURIComponent(category)}`
    : "/api/estate-quarters/areas";
  return request(url, {
    method: "GET",
    auth: true,
  });
}

export function getQuarterNumbers(areaType, category = "") {
  const params = new URLSearchParams();
  if (areaType) params.append("areaType", areaType);
  if (category) params.append("category", category);
  return request(`/api/estate-quarters/numbers?${params.toString()}`, {
    method: "GET",
    auth: true,
  });
}

export function lookupQuarterEmployee(employeeId) {
  return request(`/api/estate-quarters/employee-lookup/${encodeURIComponent(employeeId)}`, {
    method: "GET",
    auth: true,
  });
}

export function getQuarterCurrentStatus(area, quarterNumber, category = "") {
  const params = new URLSearchParams();
  if (area) params.append("area", area);
  if (quarterNumber) params.append("quarterNumber", quarterNumber);
  if (category) params.append("category", category);
  return request(
    `/api/estate-quarters/current-status?${params.toString()}`,
    { method: "GET", auth: true }
  );
}

export function updateQuarterStatus(payload) {
  return request("/api/estate-quarters/update-status", {
    method: "POST",
    body: payload,
    auth: true,
  });
}

export function getQuarterTypes() {
  return request("/api/admin/quarter-types", { method: "GET", auth: true });
}

export function getAreaTypesByQuarterType(quarterTypes) {
  const typesParam = Array.isArray(quarterTypes) ? quarterTypes.join(",") : quarterTypes;
  return request(`/api/admin/area-types?quarterTypes=${encodeURIComponent(typesParam)}`, { method: "GET", auth: true });
}

export function getQuarterNumbersByQuarterTypeAndArea(quarterTypes, areaTypes) {
  const typesParam = Array.isArray(quarterTypes) ? quarterTypes.join(",") : quarterTypes;
  const areasParam = Array.isArray(areaTypes) ? areaTypes.join(",") : areaTypes;
  return request(`/api/admin/quarter-numbers?quarterTypes=${encodeURIComponent(typesParam)}&areaTypes=${encodeURIComponent(areasParam)}`, { method: "GET", auth: true });
}

export function generateCircular(payload) {
  return request("/api/admin/generate-circular", {
    method: "POST",
    body: payload,
    auth: true,
  });
}

export async function previewCircular(payload) {
  const token = getToken();
  const res = await fetch(`${API_BASE}/api/admin/preview-circular`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "Failed to generate preview");
  }
  return await res.blob();
}

export function registerEmployeeAdmin(payload) {
  return request("/api/admin/register-employee-admin", {
    method: "POST",
    body: payload,
    auth: true,
  });
}

export { API_BASE, request };
export function getQuarterLocation(category, area, quarterNumber, status = "") {
  const params = new URLSearchParams({ category, area, quarterNumber, status });
  return request(`/api/quarter-search/location?${params.toString()}`, {
    method: "GET",
    auth: true,
  });
}
export function getBuildingLabels() {
  return request("/api/quarter-search/labels", {
    method: "GET",
    auth: true,
  });
}

export function getQuarterFeaturesAtPoint(lat, lon) {
  const params = new URLSearchParams({ lat: String(lat), lon: String(lon) });
  return request(`/api/quarter-search/feature-info?${params.toString()}`, {
    method: "GET",
    auth: true,
  });
}

export function getQuarterBuildings() {
  return request("/api/map/buildings", {
    method: "GET",
    auth: true,
  });
}

export function getQuarterWktShapes() {
  return request("/api/map/wkt", {
    method: "GET",
    auth: true,
  });
}

const EMPTY_EXCHANGE_VALUES = new Set(["-", "—", "none", "n/a", "null"]);

/** Return true when an application represents a quarter exchange request. */
export function isExchangeApplication(row) {
  const reason = String(row?.reason ?? row?.Reason ?? "").trim().toLowerCase();
  const exchangeReason = String(row?.exchangeReason ?? row?.ExchangeReason ?? "").trim();
  return (
    reason === "exchange" ||
    (exchangeReason.length > 0 && !EMPTY_EXCHANGE_VALUES.has(exchangeReason.toLowerCase()))
  );
}
