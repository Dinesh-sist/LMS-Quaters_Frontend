import { useState, useCallback, useEffect } from "react";
import {
  ArrowUpCircle,
  ArrowDownCircle,
  Users,
  X,
  ShieldCheck,
  Loader2,
  AlertTriangle,
  Ban,
} from "lucide-react";
import AdminLayout from "./AdminUI/AdminLayout";
import AgGridTable from "../../Components/Table";
import Popup from "../../Components/Popup";
import StyledDropdown from "../../Components/StyledDropdown";
import { getEmployeeClasses, updateEmployeeClass, request } from "../../api";

// ─── Class config ─────────────────────────────────────────────────────────────

const CLASS_OPTIONS = ["Sr.Class 1", "Jr.Class 1", "Class 2", "Class 3", "Class 4"];
const CLASS_RANK = { "Sr.Class 1": 1, "Jr.Class 1": 2, "Class 2": 3, "Class 3": 4, "Class 4": 5 };

const COMMON_DEPARTMENTS = [
  "ADMINISTRATIVE",
  "Administration & HR",
  "Marine",
  "Finance",
  "F & A",
  "Traffic",
  "Civil Engineering",
  "Mechanical Engineering",
  "Medical & Health Services",
  "Electrical",
  "Materials Management",
  "Estate",
  "Security",
  "Vigilance",
  "Others",
];

// Class stat cards — one distinct palette per class
const CLASS_CARD = {
  "Sr.Class 1": {
    cardBg: "border-violet-300/70 bg-gradient-to-br from-violet-700 via-purple-500 to-fuchsia-400",
  },
  "Jr.Class 1": {
    cardBg: "border-indigo-300/70 bg-gradient-to-br from-indigo-700 via-blue-500 to-sky-400",
  },
  "Class 2": {
    cardBg: "border-green-300/70 bg-gradient-to-br from-green-700 via-emerald-500 to-lime-400",
  },
  "Class 3": {
    cardBg: "border-amber-300/70 bg-gradient-to-br from-amber-600 via-orange-400 to-amber-400",
  },
  "Class 4": {
    cardBg: "border-rose-300/70 bg-gradient-to-br from-red-700 via-rose-500 to-pink-400",
  },
};

// Badge styles for table cells and modal
const CLASS_BADGE = {
  "Jr.Class 1": { bg: "#ede9fe", color: "#3d28d9ff", border: "#b5c9fdff" },
  "Sr.Class 1": { bg: "#fcdefcff", color: "#b328d9ff", border: "#9a40b4ff" },
  "Class 2": { bg: "#dbfedcff", color: "#087706ff", border: "#87ce75ff" },
  "Class 3": { bg: "#ffedd5", color: "#c2410c", border: "#fed7aa" },
  "Class 4": { bg: "#fbe0e0ff", color: "#9b1010ff", border: "#f78585ff" },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDate(value) {
  if (!value) return "—";
  const str = String(value).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  if (match) {
    return `${match[3]}-${match[2]}-${match[1]}`;
  }
  const date = new Date(value);
  if (!Number.isNaN(date.getTime())) {
    const day = String(date.getDate()).padStart(2, "0");
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const year = date.getFullYear();
    return `${day}-${month}-${year}`;
  }
  return str || "—";
}

function isCurrentlyDebarred(fromDateStr, toDateStr) {
  if (!fromDateStr || !toDateStr) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const from = new Date(fromDateStr);
  const to = new Date(toDateStr);
  if (isNaN(from.getTime()) || isNaN(to.getTime())) return false;
  if (from > to) return false;

  from.setHours(0, 0, 0, 0);
  to.setHours(23, 59, 59, 999);

  return today >= from && today <= to;
}

function getDebarmentStatus(fromDateStr, toDateStr) {
  if (!fromDateStr || !toDateStr) return { status: "none", active: false, label: "" };
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const from = new Date(fromDateStr);
  const to = new Date(toDateStr);
  if (isNaN(from.getTime()) || isNaN(to.getTime())) return { status: "none", active: false, label: "" };

  from.setHours(0, 0, 0, 0);
  to.setHours(23, 59, 59, 999);

  if (from > to) {
    return { status: "none", active: false, label: "" };
  }

  if (today >= from && today <= to) {
    return { status: "active", active: true, label: "Currently Debarred:" };
  }
  if (today > to) {
    return { status: "expired", active: false, label: "Previous Debarment (Expired):" };
  }
  return { status: "scheduled", active: false, label: "Scheduled Debarment:" };
}

function normalizeEmployeesResponse(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.employees)) return payload.employees;
  if (Array.isArray(payload?.classes)) return payload.classes;
  return [];
}

// Superannuation: last day of the month in which the employee turns 60.
// Born on the 1st: last day of the previous month.
function getSuperannuationDate(dob) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dob || ""));
  if (!match) return "";
  const [, y, m, d] = match.map(Number);
  const last = new Date(Date.UTC(y + 60, d === 1 ? m - 1 : m, 0));
  return last.toISOString().slice(0, 10);
}

// Retired from the retirement date onwards (today counts).
function isRetired(retirementDate) {
  if (!retirementDate) return false;
  const today = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local time
  return String(retirementDate).slice(0, 10) <= today;
}

// ─── Class Badge (table cell) ─────────────────────────────────────────────────

function ClassBadgeRenderer({ value }) {
  const style = CLASS_BADGE[value] || CLASS_BADGE["Class 4"];
  return (
    <span style={{
      display: "inline-block", padding: "2px 10px", borderRadius: 6,
      fontSize: 11, fontWeight: 700, background: style.bg,
      color: style.color, border: `1px solid ${style.border}`,
      whiteSpace: "nowrap", letterSpacing: "0.02em",
    }}>
      {value}
    </span>
  );
}

// ─── Action cell renderer ─────────────────────────────────────────────────────

function makeActionRenderer(onPromote, onDemote, busyEmpId) {
  return function ActionRenderer({ data }) {
    if (!data) return null;
    const rank = CLASS_RANK[data.currentClass];
    const isBusy = busyEmpId === data.empId;
    const retired = isRetired(data.retirementDate);
    const canPromote = rank > 1 && !isBusy && !retired;
    const canDemote = rank < 5 && !isBusy && !retired;

    const baseBtn = {
      display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 4,
      width: 92, minWidth: 92, height: 30, padding: "0 8px", borderRadius: 8, fontSize: 11, fontWeight: 700,
      border: "1px solid", cursor: "pointer", transition: "opacity 0.15s",
      whiteSpace: "nowrap",
      boxSizing: "border-box",
    };

    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, width: "100%", height: "100%" }}>
        <button
          style={{
            ...baseBtn,
            background: canPromote ? "#f0fdf4" : "#f8fafc",
            color: canPromote ? "#16a34a" : "#cbd5e1",
            borderColor: canPromote ? "#bbf7d0" : "#e2e8f0",
            cursor: canPromote ? "pointer" : "not-allowed",
          }}
          disabled={!canPromote}
          title={retired ? "Employee has retired" : canPromote ? `Promote ${data.empName}` : "Already at highest class"}
          onClick={() => canPromote && onPromote(data)}
          onMouseEnter={(e) => canPromote && (e.currentTarget.style.opacity = "0.75")}
          onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" /><polyline points="16 12 12 8 8 12" /><line x1="12" y1="16" x2="12" y2="8" />
          </svg>
          Promote
        </button>

        <button
          style={{
            ...baseBtn,
            background: canDemote ? "#fff1f2" : "#f8fafc",
            color: canDemote ? "#dc2626" : "#cbd5e1",
            borderColor: canDemote ? "#fecaca" : "#e2e8f0",
            cursor: canDemote ? "pointer" : "not-allowed",
          }}
          disabled={!canDemote}
          title={retired ? "Employee has retired" : canDemote ? `Demote ${data.empName}` : "Already at lowest class"}
          onClick={() => canDemote && onDemote(data)}
          onMouseEnter={(e) => canDemote && (e.currentTarget.style.opacity = "0.75")}
          onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" /><polyline points="8 12 12 16 16 12" /><line x1="12" y1="8" x2="12" y2="16" />
          </svg>
          Demote
        </button>
      </div>
    );
  };
}

// ─── Action Modal ─────────────────────────────────────────────────────────────

function ActionModal({ employee, mode, onClose, onConfirm, submitting }) {
  const [selectedClass, setSelectedClass] = useState("");
  const [department, setDepartment] = useState("");
  const [basic, setBasic] = useState("");
  const [gradDate, setGradDate] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (employee) {
      setSelectedClass("");
      setDepartment(employee.department || "");
      setBasic(employee.basic != null && employee.basic !== "" ? String(employee.basic) : "");
      const initialGrad = employee.gradDate
        ? String(employee.gradDate).slice(0, 10)
        : new Date().toISOString().slice(0, 10);
      setGradDate(initialGrad);
      setError("");
    }
  }, [employee]);

  if (!employee) return null;

  const currentRank = CLASS_RANK[employee.currentClass];
  const isPromote = mode === "promote";
  const availableClasses = CLASS_OPTIONS.filter((cls) =>
    isPromote ? CLASS_RANK[cls] < currentRank : CLASS_RANK[cls] > currentRank
  );

  const handleConfirm = () => {
    if (!selectedClass) {
      setError(`Please select a class to ${mode} this employee.`);
      return;
    }
    if (!gradDate || !gradDate.trim()) {
      setError("Grade Date is a mandatory field. Please select a date.");
      return;
    }
    if (basic !== "" && (isNaN(Number(basic)) || Number(basic) < 0)) {
      setError("Basic pay must be a valid positive number.");
      return;
    }
    onConfirm({
      empId: employee.empId,
      newClass: selectedClass,
      isPromote,
      department: department.trim(),
      basic: basic !== "" ? Number(basic) : null,
      gradDate: gradDate.trim(),
    });
  };

  return (
    <>
      <div className="fixed inset-0 z-40 backdrop-blur-sm bg-slate-900/40" onClick={!submitting ? onClose : undefined} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div
          className="w-full max-w-lg rounded-3xl bg-white shadow-[0_32px_64px_rgba(15,23,42,0.22)] border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
          style={{ animation: "ecsModalIn 0.18s ease-out" }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className={`flex items-center justify-between gap-3 shrink-0 px-6 py-4 border-b ${isPromote ? "bg-gradient-to-r from-emerald-50 to-green-50 border-emerald-100"
            : "bg-gradient-to-r from-rose-50 to-red-50 border-rose-100"
            }`}>
            <div className="flex items-center gap-3">
              <div className={`flex h-10 w-10 items-center justify-center rounded-2xl ${isPromote ? "bg-emerald-100" : "bg-rose-100"}`}>
                {isPromote ? <ArrowUpCircle size={20} className="text-emerald-600" /> : <ArrowDownCircle size={20} className="text-rose-600" />}
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                  {isPromote ? "Promote Employee" : "Demote Employee"}
                </p>
                <h3 className="text-base font-bold text-slate-900">Class {isPromote ? "Upgrade" : "Downgrade"}</h3>
              </div>
            </div>
            <button type="button" onClick={onClose} disabled={submitting}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer">
              <X size={15} />
            </button>
          </div>

          {/* Body */}
          <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
            {/* Employee info card */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                {[
                  { label: "Employee Name", value: employee.empName },
                  { label: "Employee ID", value: employee.empId, mono: true },
                  { label: "Date of Birth", value: formatDate(employee.dob || employee.dateOfBirth) },
                  { label: "Date of Joining", value: formatDate(employee.doj || employee.dateOfJoining) },
                  { label: "Current Dept", value: employee.department || "—" },
                  { label: "Current Basic", value: employee.basic != null && employee.basic !== "" ? `₹${Number(employee.basic).toLocaleString("en-IN")}` : "—" },
                  { label: "Current Grade Date", value: formatDate(employee.gradDate) },
                ].map(({ label, value, mono }) => (
                  <div key={label}>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{label}</p>
                    <p className={`mt-0.5 text-[13px] font-semibold text-slate-800 leading-snug ${mono ? "font-mono" : ""}`}>{value}</p>
                  </div>
                ))}
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Current Class</p>
                  <span className="mt-0.5 inline-block rounded-lg px-2.5 py-0.5 text-[11px] font-bold"
                    style={{
                      background: CLASS_BADGE[employee.currentClass]?.bg,
                      color: CLASS_BADGE[employee.currentClass]?.color,
                      border: `1px solid ${CLASS_BADGE[employee.currentClass]?.border}`,
                    }}>
                    {employee.currentClass}
                  </span>
                </div>
              </div>
            </div>

            {/* Class selection */}
            <div>
              <p className="mb-2 text-[13px] text-slate-700 font-semibold">
                {isPromote ? "Select a class to promote this employee to:" : "Select a class to demote this employee to:"} <span className="text-rose-500">*</span>
              </p>

              <div className="flex flex-wrap gap-2 mb-1">
                {availableClasses.map((cls) => {
                  const isSelected = selectedClass === cls;
                  const badge = CLASS_BADGE[cls];
                  return (
                    <button key={cls} type="button" disabled={submitting}
                      onClick={() => { setSelectedClass(cls); setError(""); }}
                      className="flex items-center gap-2 rounded-xl border px-4 py-2 text-[13px] font-semibold transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      style={isSelected
                        ? { background: badge.bg, color: badge.color, borderColor: badge.border, boxShadow: `0 0 0 3px ${badge.bg}` }
                        : { background: "#fff", color: "#475569", borderColor: "#e2e8f0" }}>
                      <span className="h-2 w-2 rounded-full" style={{ background: isSelected ? badge.color : "#cbd5e1" }} />
                      {cls}
                      {CLASS_RANK[cls] === 1 && <span className="text-[9px] font-bold uppercase tracking-wider ml-1" style={{ color: "#7c3aed" }}>Highest</span>}
                      {CLASS_RANK[cls] === 5 && <span className="text-[9px] font-bold uppercase tracking-wider ml-1 text-slate-400">Lowest</span>}
                    </button>
                  );
                })}
              </div>

              {selectedClass && (
                <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2">
                  <span className="rounded-lg px-2.5 py-0.5 text-[11px] font-bold"
                    style={{ background: CLASS_BADGE[employee.currentClass]?.bg, color: CLASS_BADGE[employee.currentClass]?.color, border: `1px solid ${CLASS_BADGE[employee.currentClass]?.border}` }}>
                    {employee.currentClass}
                  </span>
                  <span className="text-slate-400 font-bold mx-1">→</span>
                  <span className="rounded-lg px-2.5 py-0.5 text-[11px] font-bold"
                    style={{ background: CLASS_BADGE[selectedClass]?.bg, color: CLASS_BADGE[selectedClass]?.color, border: `1px solid ${CLASS_BADGE[selectedClass]?.border}` }}>
                    {selectedClass}
                  </span>
                  <span className="ml-auto text-[11px] font-semibold text-slate-400">
                    {isPromote ? "Promotion" : "Demotion"}
                  </span>
                </div>
              )}
            </div>

            {/* Department, Basic & Grade Date input fields */}
            <div className="pt-3.5 border-t border-slate-200/80">
              <p className="mb-2.5 text-[13px] text-slate-700 font-semibold">
                Update Employee Details:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Department */}
                <div className="flex flex-col gap-1 sm:col-span-2">
                  <label className="text-[11px] font-bold text-slate-600 flex items-center justify-between">
                    <span>Department</span>
                    <span className="text-[10px] font-normal text-slate-400">Pre-filled</span>
                  </label>
                  <StyledDropdown
                    value={department}
                    disabled={submitting}
                    onChange={(value) => { setDepartment(value); setError(""); }}
                    options={COMMON_DEPARTMENTS}
                    allowCustomValue
                    placeholder="Enter or select department"
                    heightClass="min-h-[42px]"
                    textClass="text-xs sm:text-[13px]"
                    className="w-full"
                  />
                </div>

                {/* Basic Pay */}
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-bold text-slate-600 flex items-center justify-between">
                    <span>Basic Pay (₹)</span>
                    <span className="text-[10px] font-normal text-slate-400">Pre-filled</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={basic}
                    disabled={submitting}
                    onChange={(e) => { setBasic(e.target.value); setError(""); }}
                    placeholder="e.g. 114400"
                    className={`w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs sm:text-[13px] font-semibold text-slate-800 font-mono outline-none transition-all ${
                      isPromote
                        ? "focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                        : "focus:border-rose-500 focus:ring-2 focus:ring-rose-100"
                    }`}
                  />
                </div>

                {/* Grade Date (Date Picker) */}
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-bold text-slate-600 flex items-center justify-between">
                    <span>Grade Date <span className="text-rose-500">*</span></span>
                    <span className="text-[10px] font-bold text-rose-500">Mandatory</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={gradDate}
                    disabled={submitting}
                    onChange={(e) => { setGradDate(e.target.value); setError(""); }}
                    className={`w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs sm:text-[13px] font-medium text-slate-800 outline-none transition-all ${
                      isPromote
                        ? "focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                        : "focus:border-rose-500 focus:ring-2 focus:ring-rose-100"
                    }`}
                  />
                </div>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12px] font-semibold text-rose-700 flex items-center gap-2">
                <AlertTriangle size={15} className="shrink-0 text-rose-500" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 shrink-0 rounded-b-3xl border-t border-slate-100 bg-slate-50 px-6 py-4">
            <button type="button" onClick={onClose} disabled={submitting}
              className="px-5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-[13px] font-semibold hover:bg-slate-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer">
              Cancel
            </button>
            <button type="button" onClick={handleConfirm} disabled={submitting}
              className={`flex items-center gap-2 px-6 py-2 rounded-xl text-[13px] font-bold text-white transition-all duration-150 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer ${isPromote ? "bg-emerald-600 hover:bg-emerald-700 shadow-[0_4px_12px_rgba(16,185,129,0.25)]"
                : "bg-rose-600 hover:bg-rose-700 shadow-[0_4px_12px_rgba(239,68,68,0.25)]"
                }`}>
              {submitting && <Loader2 size={14} className="animate-spin" />}
              {submitting ? "Saving…" : `Confirm ${isPromote ? "Promotion" : "Demotion"}`}
            </button>
          </div>
        </div>
      </div>
      <style>{`
        @keyframes ecsModalIn {
          from { opacity:0; transform:scale(0.95) translateY(8px); }
          to   { opacity:1; transform:scale(1) translateY(0); }
        }
      `}</style>
    </>
  );
}

// ─── Debar Modal ─────────────────────────────────────────────────────────────

function DebarModal({ employee, onClose, onConfirm, onWarning, submitting }) {
  const isCurrentActive = isCurrentlyDebarred(employee?.debarredFromDate, employee?.debarredToDate);
  const [fromDate, setFromDate] = useState(isCurrentActive ? (employee?.debarredFromDate || "") : "");
  const [toDate, setToDate] = useState(isCurrentActive ? (employee?.debarredToDate || "") : "");
  const [error, setError] = useState("");

  if (!employee) return null;

  const isDatesModified = isCurrentActive
    ? fromDate !== (employee?.debarredFromDate || "") || toDate !== (employee?.debarredToDate || "")
    : Boolean(fromDate || toDate);

  const handleFromDateChange = (val) => {
    setFromDate(val);
    setError("");
    if (toDate && val && new Date(toDate) < new Date(val)) {
      const msg = "To Date must be a future date after From Date.";
      setError(msg);
      onWarning?.(msg, "Invalid Date Range");
    }
  };

  const handleToDateChange = (val) => {
    setToDate(val);
    setError("");
    if (fromDate && val && new Date(val) < new Date(fromDate)) {
      const msg = "To Date must be a future date after From Date.";
      setError(msg);
      onWarning?.(msg, "Invalid Date Range");
    }
  };

    const handleSave = () => {
    if (!date) {
      setError("Please select the retirement date.");
      return;
    }
    const ok = window.confirm(
      `Retire ${employee.empName} (ID: ${employee.empId}) on ${formatDate(date)}?\n` +
      "Once the date is reached, this cannot be undone from this screen."
    );
    if (!ok) return;
    onConfirm(employee, date);
  };

  const handleCancelDebar = () => {
    onConfirm(employee, null, null, true);
  };

  return (
    <>
      <div className="fixed inset-0 z-40 backdrop-blur-sm bg-slate-900/40" onClick={!submitting ? onClose : undefined} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div
          className="w-full max-w-lg rounded-3xl bg-white shadow-[0_32px_64px_rgba(15,23,42,0.22)] border border-slate-200 overflow-hidden"
          style={{ animation: "ecsModalIn 0.18s ease-out" }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4 border-b bg-gradient-to-r from-rose-50 to-red-50 border-rose-100">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl sm:rounded-2xl bg-rose-100 text-rose-600">
                <Ban size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-slate-400 truncate">
                  Employee Restriction
                </p>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">Debar Employee</h3>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="shrink-0 flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <X size={15} />
            </button>
          </div>

          {/* Body */}
          <div className="p-4 sm:p-6">
            <div className="mb-4 sm:mb-5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 sm:p-4 space-y-2.5">
              <div>
                <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-widest text-slate-400">Employee Name</p>
                <p className="mt-0.5 text-[13.5px] sm:text-[14px] font-bold text-slate-900 leading-snug break-words">{employee.empName}</p>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-slate-200/70">
                <div className="min-w-0">
                  <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-widest text-slate-400 truncate">Emp ID</p>
                  <p className="mt-0.5 text-xs sm:text-[13px] font-semibold font-mono text-slate-800 truncate">{employee.empId}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-widest text-slate-400 truncate">Department</p>
                  <p className="mt-0.5 text-xs sm:text-[13px] font-semibold text-slate-800 truncate">{employee.department || "—"}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-widest text-slate-400 truncate">Class</p>
                  <p className="mt-0.5 text-xs sm:text-[13px] font-semibold text-slate-800 truncate">{employee.currentClass || "—"}</p>
                </div>
              </div>
            </div>

            {employee.debarredFromDate && employee.debarredToDate && getDebarmentStatus(employee.debarredFromDate, employee.debarredToDate).status !== "none" ? (() => {
              const debarInfo = getDebarmentStatus(employee.debarredFromDate, employee.debarredToDate);
              const isFuture = debarInfo.status === "scheduled";
              return (
                <div className={`mb-4 rounded-xl border px-3.5 py-2 text-xs font-semibold flex flex-wrap items-center justify-between gap-1 ${
                  debarInfo.active
                    ? "border-rose-200 bg-rose-50 text-rose-700"
                    : isFuture
                    ? "border-amber-200 bg-amber-50 text-amber-700"
                    : "border-slate-200 bg-slate-100/90 text-slate-600"
                }`}>
                  <span>{debarInfo.label}</span>
                  <span className="font-bold whitespace-nowrap">{employee.debarredFromDate} to {employee.debarredToDate}</span>
                </div>
              );
            })() : null}

            <p className="mb-2.5 sm:mb-3 text-[11px] sm:text-[12px] font-bold uppercase tracking-wider text-slate-500">
              Debarment Period
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mb-2">
              <div className="flex flex-col gap-1 sm:gap-1.5">
                <label className="text-[11px] font-bold text-slate-600">From Date</label>
                <input
                  type="date"
                  value={fromDate}
                  disabled={submitting}
                  onChange={(e) => handleFromDateChange(e.target.value)}
                  className="w-full min-w-0 rounded-xl border border-slate-300 px-3 py-2 sm:px-3.5 sm:py-2.5 text-xs sm:text-sm font-medium text-slate-800 outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-100"
                />
              </div>
              <div className="flex flex-col gap-1 sm:gap-1.5">
                <label className="text-[11px] font-bold text-slate-600">To Date</label>
                <input
                  type="date"
                  value={toDate}
                  disabled={submitting}
                  onChange={(e) => handleToDateChange(e.target.value)}
                  className="w-full min-w-0 rounded-xl border border-slate-300 px-3 py-2 sm:px-3.5 sm:py-2.5 text-xs sm:text-sm font-medium text-slate-800 outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-100"
                />
              </div>
            </div>

            {error && <p className="mt-3 text-[12px] font-semibold text-rose-600">{error}</p>}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2.5 sm:gap-3 border-t border-slate-100 bg-slate-50 px-4 py-3 sm:px-6 sm:py-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 sm:px-5 sm:py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs sm:text-[13px] font-semibold hover:bg-slate-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              Cancel
            </button>

            {isCurrentActive && !isDatesModified ? (
              <button
                type="button"
                onClick={handleCancelDebar}
                disabled={submitting}
                className="flex items-center gap-1.5 sm:gap-2 px-5 py-2 sm:px-6 sm:py-2.5 rounded-xl text-xs sm:text-[13px] font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-[0_4px_12px_rgba(239,68,68,0.25)] transition-all duration-150 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
              >
                {submitting && <Loader2 size={14} className="animate-spin" />}
                {submitting ? "Cancelling…" : "Cancel Debarment"}
              </button>
            ) : isCurrentActive && isDatesModified ? (
              <>
                <button
                  type="button"
                  onClick={handleCancelDebar}
                  disabled={submitting}
                  className="px-4 py-2 sm:px-5 sm:py-2.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs sm:text-[13px] font-bold hover:bg-rose-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  Cancel Debarment
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={submitting}
                  className="flex items-center gap-1.5 sm:gap-2 px-5 py-2 sm:px-6 sm:py-2.5 rounded-xl text-xs sm:text-[13px] font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-[0_4px_12px_rgba(239,68,68,0.25)] transition-all duration-150 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                >
                  {submitting && <Loader2 size={14} className="animate-spin" />}
                  {submitting ? "Updating…" : "Update Debarment"}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleSave}
                disabled={submitting}
                className="flex items-center gap-1.5 sm:gap-2 px-5 py-2 sm:px-6 sm:py-2.5 rounded-xl text-xs sm:text-[13px] font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-[0_4px_12px_rgba(239,68,68,0.25)] transition-all duration-150 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
              >
                {submitting && <Loader2 size={14} className="animate-spin" />}
                {submitting ? "Saving…" : "Save Debarment"}
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

// ─── Retire Modal ─────────────────────────────────────────────────────────────

function RetireModal({ employee, onClose, onConfirm, submitting }) {
  const saved = employee.retirementDate || "";
  const suggested = getSuperannuationDate(employee.dob || employee.dateOfBirth);
  const [date, setDate] = useState(saved || suggested);
  const [error, setError] = useState("");

  const handleSave = () => {
    if (!date) {
      setError("Please select the retirement date.");
      return;
    }
    onConfirm(employee, date);
  };

  return (
    <>
      <div className="fixed inset-0 z-40 backdrop-blur-sm bg-slate-900/40" onClick={!submitting ? onClose : undefined} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 shadow-[0_32px_64px_rgba(15,23,42,0.22)] overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-amber-100 bg-amber-50">
            <h3 className="text-base font-bold text-slate-900">Employee Retirement</h3>
            <button type="button" onClick={onClose} disabled={submitting}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 cursor-pointer disabled:opacity-40">
              <X size={15} />
            </button>
          </div>

          <div className="p-6 space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-[14px] font-bold text-slate-900">{employee.empName}</p>
              <p className="mt-1 text-[12px] font-semibold text-slate-500">
                ID {employee.empId} · DOB {formatDate(employee.dob || employee.dateOfBirth)} · {employee.department || "—"}
              </p>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold text-slate-600">Retirement Date</label>
              <input
                type="date"
                value={date}
                disabled={submitting}
                onChange={(e) => { setDate(e.target.value); setError(""); }}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
              />
              {suggested && (
                <p className="text-[11px] text-slate-400">Superannuation date at age 60: {formatDate(suggested)}</p>
              )}
            </div>

            {error && <p className="text-[12px] font-semibold text-rose-600">{error}</p>}
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4">
            <button type="button" onClick={onClose} disabled={submitting}
              className="px-5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-[13px] font-semibold cursor-pointer disabled:opacity-50">
              Close
            </button>
            <button type="button" onClick={handleSave} disabled={submitting}
              className="flex items-center gap-2 px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[13px] font-bold cursor-pointer disabled:opacity-60">
              {submitting && <Loader2 size={14} className="animate-spin" />}
              {submitting ? "Saving…" : "Confirm Retirement"}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function EmployeeClassUpdation() {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selectedClass, setSelectedClass] = useState("");
  const [modal, setModal] = useState({ open: false, employee: null, mode: null });
  const [debarModal, setDebarModal] = useState({ open: false, employee: null });
  const [retireEmployee, setRetireEmployee] = useState(null);
  const [retireSubmitting, setRetireSubmitting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [debarSubmitting, setDebarSubmitting] = useState(false);
  const [busyEmpId, setBusyEmpId] = useState(null);
  const [popup, setPopup] = useState({ open: false, title: "", message: "", variant: "info" });

  const showWarningToast = useCallback((message, title = "Warning") => {
    setPopup({
      open: true,
      variant: "warning",
      title,
      message,
    });
  }, []);

  const fetchEmployees = useCallback(async () => {
    setLoading(true); setLoadError("");
    try {
      const res = await getEmployeeClasses();
      setEmployees(normalizeEmployeesResponse(res));
    } catch (err) {
      setLoadError(err?.message || "Failed to load employee classes.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchEmployees(); }, [fetchEmployees]);

  const tableRows = employees.filter((e) => e.currentClass === selectedClass);
  const classStats = CLASS_OPTIONS.map((cls) => ({
    label: cls,
    count: employees.filter((e) => e.currentClass === cls).length,
  }));

  const openPromote = useCallback((emp) => setModal({ open: true, employee: emp, mode: "promote" }), []);
  const openDemote = useCallback((emp) => setModal({ open: true, employee: emp, mode: "demote" }), []);
  const closeModal = () => { if (submitting) return; setModal({ open: false, employee: null, mode: null }); };

  const openDebar = useCallback((emp) => setDebarModal({ open: true, employee: emp }), []);
  const closeDebar = () => { if (debarSubmitting) return; setDebarModal({ open: false, employee: null }); };

  const handleConfirm = async ({ empId, newClass, isPromote, department, basic, gradDate }) => {
    const emp = employees.find((e) => e.empId === empId);
    setSubmitting(true); setBusyEmpId(empId);
    try {
      const res = await updateEmployeeClass({
        empId,
        newClass,
        department,
        basic,
        gradDate,
      });
      setEmployees((prev) =>
        prev.map((e) =>
          e.empId === empId
            ? {
                ...e,
                currentClass: newClass,
                department: res?.department ?? department ?? e.department,
                basic: res?.basic !== undefined ? res.basic : (basic ?? e.basic),
                gradDate: res?.gradDate ?? gradDate ?? e.gradDate,
              }
            : e
        )
      );
      setModal({ open: false, employee: null, mode: null });
      setPopup({
        open: true,
        variant: isPromote ? "success" : "error",
        title: isPromote ? "Employee Promoted" : "Employee Demoted",
        message: `${emp?.empName} has been ${isPromote ? "promoted to" : "demoted to"} ${newClass}.`,
      });
    } catch (err) {
      setPopup({
        open: true,
        variant: "error",
        title: "Update Failed",
        message: err?.message || "Could not update this employee's details. Please try again.",
      });
    } finally {
      setSubmitting(false); setBusyEmpId(null);
    }
  };

  const handleDebarConfirm = async (emp, fromDate, toDate, isCancel = false) => {
    setDebarSubmitting(true);
    try {
      if (isCancel || (!fromDate && !toDate)) {
        const res = await request("/api/admin/debar-user", {
          method: "POST",
          body: {
            empId: emp.empId,
            userId: emp.userId,
            cancel: true,
          },
          auth: true,
        });

        const updatedFromDate = res?.debarredFromDate ?? null;
        const updatedToDate = res?.debarredToDate ?? null;

        setEmployees((prev) =>
          prev.map((e) =>
            e.empId === emp.empId
              ? { ...e, debarredFromDate: updatedFromDate, debarredToDate: updatedToDate }
              : e
          )
        );
        setDebarModal({ open: false, employee: null });
        setPopup({
          open: true,
          variant: "success",
          title: "Debarment Cancelled",
          message: `Debarment for ${emp.empName} (ID: ${emp.empId}) has been cancelled.`,
        });
      } else {
        const res = await request("/api/admin/debar-user", {
          method: "POST",
          body: {
            empId: emp.empId,
            userId: emp.userId,
            fromDate,
            toDate,
          },
          auth: true,
        });
        const updatedFromDate = res?.debarredFromDate || fromDate;
        const updatedToDate = res?.debarredToDate || toDate;
        setEmployees((prev) =>
          prev.map((e) =>
            e.empId === emp.empId
              ? { ...e, debarredFromDate: updatedFromDate, debarredToDate: updatedToDate }
              : e
          )
        );
        setDebarModal({ open: false, employee: null });
        setPopup({
          open: true,
          variant: "success",
          title: "Employee Debarred",
          message: `${emp.empName} (ID: ${emp.empId}) has been debarred from ${fromDate} to ${toDate}.`,
        });
      }
    } catch (err) {
      setPopup({
        open: true,
        variant: "error",
        title: isCancel ? "Cancel Debarment Failed" : "Debar Failed",
        message: err?.message || "Failed to update debarment.",
      });
    } finally {
      setDebarSubmitting(false);
    }
  };

  const handleRetireConfirm = async (emp, retirementDate) => {
    setRetireSubmitting(true);
    try {
      await request("/api/employeeupdation/employee-classes/retire", {
        method: "POST",
        body: { empId: emp.empId, retirementDate },
        auth: true,
      });
      setEmployees((prev) =>
        prev.map((e) => (e.empId === emp.empId ? { ...e, retirementDate } : e))
      );
      setRetireEmployee(null);
      setPopup({
        open: true,
        variant: "success",
        title: "Retirement Saved",
        message: `${emp.empName} (ID: ${emp.empId}): retirement date ${formatDate(retirementDate)}.`,
      });
    } catch (err) {
      setPopup({
        open: true,
        variant: "error",
        title: "Retirement Update Failed",
        message: err?.message || "Failed to update retirement.",
      });
    } finally {
      setRetireSubmitting(false);
    }
  };

  const ActionRenderer = useCallback(
    makeActionRenderer(openPromote, openDemote, busyEmpId),
    [openPromote, openDemote, busyEmpId]
  );

  const columns = [
    {
      key: "empId", header: "Employee ID", field: "empId", width: 150, minWidth: 150,
      render: (value) => (
        <span style={{ padding: "2px 8px", background: "#ede9fe", color: "#6d28d9", borderRadius: 6, fontSize: 11, fontWeight: 600, whiteSpace: "nowrap" }}>
          {value}
        </span>
      ),
    },
    { key: "empName", header: "Employee Name", field: "empName", width: 190, minWidth: 190 },
    {
      key: "dob",
      header: "Date of Birth",
      field: "dob",
      width: 180,
      minWidth: 180,
      render: (val, row) => formatDate(val || row?.dateOfBirth),
    },
    {
      key: "doj",
      header: "Date of Joining",
      field: "doj",
      width: 190,
      minWidth: 190,
      render: (val, row) => formatDate(val || row?.dateOfJoining),
    },
    { key: "department", header: "Department", field: "department", width: 170, minWidth: 170 },
    {
      key: "gradDate",
      header: "Grade Date",
      field: "gradDate",
      width: 160,
      minWidth: 160,
      render: (val, row) => formatDate(val || row?.gradDate),
    },
    {
      key: "basic",
      header: "Basic Pay",
      field: "basic",
      width: 140,
      minWidth: 140,
      render: (val) => (val != null && val !== "" ? `₹${Number(val).toLocaleString("en-IN")}` : "—"),
    },
    { key: "category", header: "Quarter Type", field: "category", width: 160, minWidth: 160 },
    { key: "areaType", header: "Area Type", field: "areaType", width: 160, minWidth: 160 },
    { key: "quarterNo", header: "Quarter No", field: "quarterNo", width: 150, minWidth: 150 },
    {
      key: "currentClass", header: "Current Class", field: "currentClass", width: 160, minWidth: 160,
      render: (value) => <ClassBadgeRenderer value={value} />,
    },
    {
      key: "action", header: "Class Updation", field: "action",
      sortable: false, filterable: false, width: 230, minWidth: 230, flex: 0,
      render: (_, row) => <ActionRenderer data={row} />,
    },
    {
      key: "retire", header: "Retirement", field: "retire",
      sortable: false, filterable: false, width: 150, minWidth: 150, flex: 0,
      render: (_, row) => {
        const date = row?.retirementDate;
        const label = !date ? "Retire" : isRetired(date) ? "Retired" : "Retiring";
        return (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", height: "100%" }}>
            <button
              type="button"
              onClick={() => setRetireEmployee(row)}
              disabled={isRetired(date)}
              title={date ? `Retirement date: ${formatDate(date)}` : `Retire ${row?.empName}`}
              className={`inline-flex items-center justify-center rounded-lg px-3 py-1 text-[11px] font-bold border cursor-pointer disabled:cursor-default transition-colors ${
                date
                  ? "bg-amber-600 text-white border-amber-600 hover:bg-amber-700"
                  : "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
              }`}
            >
              {label}
            </button>
          </div>
        );
      },
    },
    {
      key: "debarred", header: "Debar Action", field: "debarred",
      sortable: false, filterable: false, width: 140, minWidth: 140, flex: 0,
      render: (_, row) => {
        const isDebarred = isCurrentlyDebarred(row?.debarredFromDate, row?.debarredToDate);
        return (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, width: "100%", height: "100%" }}>
            <button
              type="button"
              onClick={() => openDebar(row)}
              disabled={isRetired(row?.retirementDate)}
              className={`disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center rounded-lg px-3 py-1 text-[11px] font-bold transition-colors cursor-pointer border ${
                isDebarred
                  ? "bg-rose-600 text-white border-rose-600 hover:bg-rose-700 shadow-xs"
                  : "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 hover:border-rose-300"
              }`}
            >
              {isDebarred ? "Debarred" : "Debar"}
            </button>
          </div>
        );
      },
    },
    
  ];

  return (
    <AdminLayout
      title="Employee Class Updation"
      subtitle="Promote or demote employees across classification tiers."
    >

      {/* ── Load error ── */}
      {loadError && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4">
          <AlertTriangle size={18} className="text-rose-500 mt-0.5 shrink-0" />
          <div className="flex-1">
            <p className="text-[13px] font-bold text-rose-700">Couldn't load employees</p>
            <p className="text-[12px] text-rose-600 mt-0.5">{loadError}</p>
          </div>
          <button onClick={fetchEmployees}
            className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-[12px] font-semibold text-rose-700 hover:bg-rose-50 transition-colors shrink-0">
            Retry
          </button>
        </div>
      )}

      {/* ══ Class stat cards ══ */}
      <div className="grid w-full grid-cols-2 gap-3 lg:grid-cols-5">
        {classStats.map(({ label, count }, i) => {
          const card = CLASS_CARD[label];
          const isActive = selectedClass === label;

          return (
            <div
              key={label}
              onClick={() => setSelectedClass(label === selectedClass ? "" : label)}
              style={{ animationDelay: `${i * 80}ms` }}
              className={`
                lms-card-land relative overflow-hidden rounded-2xl border
                p-3 xl:p-4 cursor-pointer select-none
                shadow-[0_8px_24px_rgba(15,23,42,0.10)]
                transition-all duration-300 ease-out
                hover:-translate-y-0.5 hover:brightness-105 hover:shadow-[0_16px_36px_rgba(15,23,42,0.18)]
                ${card.cardBg}
                ${isActive ? "ring-2 ring-white/60 ring-offset-1" : ""}
              `}
            >
              <div className="relative flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  {/* Class label */}
                  <p className="line-clamp-1 text-[clamp(0.55rem,0.85vw,0.68rem)] font-semibold uppercase tracking-[0.14em] text-white/80 leading-tight">
                    {label}
                  </p>
                  {/* Count */}
                  <p className="mt-2 text-[clamp(1.5rem,2.5vw,2rem)] font-bold tracking-tight leading-none text-white">
                    {loading ? "–" : count}
                  </p>
                  <p className="mt-1 text-[clamp(0.6rem,0.8vw,0.7rem)] font-medium text-white/60">
                    employees
                  </p>
                </div>

                {/* Dot indicator — active = solid, inactive = ring only */}
                <div className={`
                  shrink-0 h-3 w-3 mt-1 rounded-full ring-2 ring-white/60
                  transition-all duration-300
                  ${isActive ? "bg-white scale-125" : "bg-white/30"}
                `} />
              </div>

              {/* Active underline bar */}
              {isActive && (
                <div className="absolute bottom-0 left-4 right-4 h-[3px] rounded-full bg-white/70" />
              )}
            </div>
          );
        })}
      </div>

      {/* ── Main card ── */}
      <div className="rounded-3xl border border-slate-200 bg-white shadow-[0_16px_40px_rgba(15,23,42,0.06)] overflow-hidden">

        {/* Card header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-orange-100">
              <ShieldCheck size={19} className="text-[#e87722]" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Employee Classification Table</h2>
              <p className="text-[12px] text-slate-500 font-medium mt-0.5">
                Select a class card above to view its employees
              </p>
            </div>
          </div>


          <div className="flex items-center gap-3">
            {selectedClass && (
              <span className="rounded-lg px-3 py-1 text-[12px] font-bold"
                style={{
                  background: CLASS_BADGE[selectedClass]?.bg,
                  color: CLASS_BADGE[selectedClass]?.color,
                  border: `1px solid ${CLASS_BADGE[selectedClass]?.border}`,
                }}>
                {tableRows.length} employee{tableRows.length !== 1 ? "s" : ""} in {selectedClass}
              </span>
            )}
            
            <StyledDropdown
              value={selectedClass}
              onChange={setSelectedClass}
              disabled={loading}
              options={CLASS_OPTIONS}
              emptyOptionLabel="Select a Class"
              placeholder="Select a Class"
              heightClass="h-10"
              textClass="text-[13px] font-semibold"
              className="w-44 shrink-0"
            />
          </div>
        </div>

        {/* Table area */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
            <Loader2 size={28} className="text-[#e87722] animate-spin mb-4" />
            <p className="text-[15px] font-bold text-slate-700 mb-1">Loading employees…</p>
            <p className="text-[13px] text-slate-400 font-medium max-w-xs">
              Fetching the latest classification data from the server.
            </p>
          </div>
        ) : !selectedClass ? (
          <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-orange-50 border border-orange-100 mb-4">
              <Users size={28} className="text-[#e87722]" />
            </div>
            <p className="text-[15px] font-bold text-slate-700 mb-1">No class selected</p>
            <p className="text-[13px] text-slate-400 font-medium max-w-xs">
              Click a class card above or use the dropdown to load the employee list.
            </p>
          </div>
        ) : (
          <div key={selectedClass} className="lms-data-transition p-5 lg:p-7">
            <AgGridTable
              columns={columns}
              rows={tableRows}
              rowKey={(row) => row.empId}
              searchable
              pageSize={10}
              showExport={false}
              showFilter={false}
              contentAutoWidth={false}
              contentAlign="center"
              emptyMessage="No employees found in this class."
              searchPlaceholder="Search name, ID, department…"
            />
          </div>
        )}
      </div>

      {/* ── Modal ── */}
      {modal.open && (
        <ActionModal
          employee={modal.employee}
          mode={modal.mode}
          onClose={closeModal}
          onConfirm={handleConfirm}
          submitting={submitting}
        />
      )}

      {/* ── Debar Modal ── */}
      {debarModal.open && (
        <DebarModal
          employee={debarModal.employee}
          onClose={closeDebar}
          onConfirm={handleDebarConfirm}
          onWarning={showWarningToast}
          submitting={debarSubmitting}
        />
      )}

      {/* ── Retire Modal ── */}
      {retireEmployee && (
        <RetireModal
          employee={retireEmployee}
          onClose={() => !retireSubmitting && setRetireEmployee(null)}
          onConfirm={handleRetireConfirm}
          submitting={retireSubmitting}
        />
      )}

      {/* ── Popup ── */}
      <Popup
        open={popup.open}
        title={popup.title}
        message={popup.message}
        variant={popup.variant}
        onClose={() => setPopup((p) => ({ ...p, open: false }))}
        autoClose={3500}
      />
    </AdminLayout>
  );
}