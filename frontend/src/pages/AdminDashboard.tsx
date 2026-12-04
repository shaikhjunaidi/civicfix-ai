import { useEffect, useState } from 'react';
import { Bar, Line } from 'react-chartjs-2';
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import {
  AlertTriangle,
  Check,
  GitMerge,
  Play,
  Plus,
  Search,
  XCircle,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { CivicMap } from '../components/CivicMap';
import { PriorityBadge, StatusBadge } from '../components/StatusBadge';
import { apiRequest } from '../api/client';
import type { Category, Complaint, Department, User } from '../types';

ChartJS.register(CategoryScale, LinearScale, BarElement, PointElement, LineElement, Tooltip, Legend);

type AdminTab = 'complaints' | 'analytics' | 'escalations' | 'users';

export function AdminDashboard() {
  const [tab, setTab] = useState<AdminTab>('complaints');
  const [dash, setDash] = useState<any>(null);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [predictive, setPredictive] = useState<any>(null);
  const [escalations, setEscalations] = useState<{ rules: any[]; history: any[] }>({
    rules: [],
    history: [],
  });
  const [users, setUsers] = useState<User[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);

  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Complaint | null>(null);

  // Action states
  const [assignDeptId, setAssignDeptId] = useState('');
  const [assignWorkerId, setAssignWorkerId] = useState('');
  const [overridePrio, setOverridePrio] = useState('HIGH');
  const [rejectReason, setRejectReason] = useState('');
  const [mergeTargetId, setMergeTargetId] = useState('');

  // New user form
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPass, setNewUserPass] = useState('CivicFix@2026');
  const [newUserRole, setNewUserRole] = useState('FIELD_WORKER');
  const [newUserDeptId, setNewUserDeptId] = useState('');

  // New escalation rule form
  const [ruleName, setRuleName] = useState('');
  const [ruleStatus, setRuleStatus] = useState('SUBMITTED');
  const [ruleHours, setRuleHours] = useState(12);
  const [ruleLevel, setRuleLevel] = useState(1);

  // New category form
  const [catName, setCatName] = useState('');
  const [catSla, setCatSla] = useState(48);
  const [catPrio, setCatPrio] = useState('MEDIUM');

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadAll = async () => {
    try {
      const q = new URLSearchParams();
      if (statusFilter) q.set('status', statusFilter);
      if (search) q.set('search', search);

      const [dRes, cRes, mRes, uRes, eRes, pRes] = await Promise.all([
        apiRequest('/api/admin/dashboard'),
        apiRequest(`/api/admin/complaints?${q.toString()}`),
        apiRequest('/api/admin/meta'),
        apiRequest('/api/admin/users'),
        apiRequest('/api/admin/escalations'),
        apiRequest('/api/analytics/overview'),
      ]);

      setDash(dRes);
      setComplaints(cRes.complaints || []);
      setCategories(mRes.categories || []);
      setDepartments(mRes.departments || []);
      setUsers(uRes.users || []);
      setEscalations({ rules: eRes.rules || [], history: eRes.history || [] });
      setPredictive(pRes);

      if (mRes.departments?.length && !assignDeptId) {
        setAssignDeptId(mRes.departments[0]._id);
        setNewUserDeptId(mRes.departments[0]._id);
      }
      if (cRes.complaints?.length) {
        setSelected((prev) => cRes.complaints.find((c: Complaint) => c._id === prev?._id) || cRes.complaints[0]);
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadAll();
  }, [statusFilter]);

  const workers = users.filter((u) => u.role === 'FIELD_WORKER' && u.isActive);

  const runAction = async (fn: () => Promise<any>, okMsg: string) => {
    setError('');
    setMessage('');
    try {
      await fn();
      setMessage(okMsg);
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const stats = dash?.stats || {};

  return (
    <div className="min-h-screen bg-[#F5F4EF] text-[#111413]">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 border-b border-black/10 pb-4 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#146C43]">
              Administrator Command Center
            </p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight">
              CivicFix Governance &amp; AI Triage
            </h1>
          </div>

          <div className="flex flex-wrap gap-1.5 rounded-lg border border-black/10 bg-white p-1 text-xs font-semibold">
            {(
              [
                ['complaints', 'Triage & Duplicates'],
                ['analytics', 'Charts & Predictive ML'],
                ['escalations', 'SLA & Escalations'],
                ['users', 'Users & Categories'],
              ] as [AdminTab, string][]
            ).map(([k, lbl]) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`rounded-md px-3 py-1.5 transition ${
                  tab === k ? 'bg-[#111413] text-white' : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {message && (
          <div className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-[#146C43]">
            {message}
          </div>
        )}
        {error && (
          <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
            {error}
          </div>
        )}

        {/* 7 Live KPIs */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {[
            ['Total', stats.totalComplaints ?? 0],
            ['New', stats.newComplaints ?? 0],
            ['Pending Review', stats.pendingReview ?? 0],
            ['Unassigned', stats.unassignedComplaints ?? 0],
            ['Active', stats.activeAssignments ?? 0],
            ['Overdue', stats.overdueComplaints ?? 0],
            ['Resolved', stats.resolvedComplaints ?? 0],
          ].map(([label, val]) => (
            <div key={String(label)} className="rounded-lg border border-black/10 bg-white p-3.5">
              <div className="text-[11px] font-semibold text-stone-500">{label}</div>
              <div className="mt-1 font-mono text-2xl font-extrabold tabular-nums">{val}</div>
            </div>
          ))}
        </div>

        {/* TAB 1: TRIAGE & DUPLICATES */}
        {tab === 'complaints' && (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search code, title, area..."
                  className="flex-1 rounded-md border border-black/15 bg-white px-3 py-2 text-xs"
                />
                <button
                  onClick={loadAll}
                  className="rounded-md bg-[#111413] px-3 py-2 text-xs font-bold text-white"
                >
                  <Search className="h-3.5 w-3.5" />
                </button>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-md border border-black/15 bg-white px-2.5 py-2 text-xs"
                >
                  <option value="">All Status</option>
                  <option value="SUBMITTED">Submitted</option>
                  <option value="APPROVED">Approved</option>
                  <option value="ASSIGNED">Assigned</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="AWAITING_VERIFICATION">Awaiting Verify</option>
                  <option value="ESCALATED">Escalated</option>
                  <option value="RESOLVED">Resolved</option>
                  <option value="MERGED">Merged</option>
                </select>
              </div>

              <div className="max-h-[680px] space-y-2.5 overflow-y-auto pr-1">
                {complaints.map((c) => (
                  <button
                    key={c._id}
                    onClick={() => {
                      setSelected(c);
                      setOverridePrio(c.priority);
                      if (c.assignedDepartmentId?._id) setAssignDeptId(c.assignedDepartmentId._id);
                    }}
                    className={`w-full rounded-lg border p-3.5 text-left transition ${
                      selected?._id === c._id
                        ? 'border-[#146C43] bg-white shadow-sm'
                        : 'border-black/10 bg-white/75 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#146C43]">
                        {c.complaintCode}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {c.potentialDuplicates && c.potentialDuplicates.length > 0 && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-900">
                            DUP MATCH
                          </span>
                        )}
                        <PriorityBadge priority={c.priority} />
                      </div>
                    </div>
                    <div className="mt-1 text-sm font-bold line-clamp-1">{c.title}</div>
                    <div className="mt-1.5 flex items-center justify-between">
                      <StatusBadge status={c.status} />
                      <span className="text-[11px] text-stone-500">{c.publicAreaLabel}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7">
              {selected && (
                <div className="space-y-5 rounded-lg border border-black/10 bg-white p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-black/10 pb-4">
                    <div>
                      <span className="font-mono text-xs font-bold text-[#146C43]">
                        {selected.complaintCode}
                      </span>
                      <h2 className="mt-1 text-lg font-extrabold">{selected.title}</h2>
                      <p className="mt-0.5 text-xs text-stone-500">
                        {selected.categoryId?.name} · {selected.address}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <PriorityBadge priority={selected.priority} />
                      <StatusBadge status={selected.status} />
                    </div>
                  </div>

                  <p className="text-sm text-stone-700">{selected.description}</p>

                  {/* AI Analysis Summary */}
                  <div className="rounded-md border border-black/10 bg-[#111413] p-4 text-xs text-white">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-emerald-400">
                      <span>AI CLASSIFICATION: {selected.aiPredictedCategory || 'N/A'}</span>
                      <span>
                        CONFIDENCE:{' '}
                        {selected.aiConfidence ? `${Math.round(selected.aiConfidence * 100)}%` : 'N/A'}
                      </span>
                    </div>
                    {selected.aiSummary && (
                      <p className="mt-2 leading-relaxed text-stone-300">{selected.aiSummary}</p>
                    )}
                  </div>

                  {/* Potential Duplicate Merge */}
                  {selected.potentialDuplicates && selected.potentialDuplicates.length > 0 && (
                    <div className="rounded-md border border-amber-300 bg-amber-50 p-4 text-xs">
                      <div className="flex items-center gap-1.5 font-bold text-amber-950">
                        <GitMerge className="h-4 w-4" />
                        Potential Duplicate Reports Detected
                      </div>
                      <div className="mt-2 space-y-2">
                        {selected.potentialDuplicates.map((d: any) => (
                          <div
                            key={d._id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-200 bg-white p-2.5"
                          >
                            <div>
                              <span className="font-mono font-bold">
                                {d.targetComplaintId?.complaintCode}
                              </span>{' '}
                              — {d.targetComplaintId?.title} ({d.geoDistanceMeters}m,{' '}
                              {Math.round(d.overallScore * 100)}% match)
                            </div>
                            <button
                              onClick={() =>
                                runAction(
                                  () =>
                                    apiRequest(`/api/admin/complaints/${selected._id}/merge`, {
                                      method: 'POST',
                                      body: JSON.stringify({
                                        targetComplaintId: d.targetComplaintId?._id,
                                      }),
                                    }),
                                  `Merged ${selected.complaintCode} into ${d.targetComplaintId?.complaintCode} (history preserved).`
                                )
                              }
                              className="btn-press rounded bg-amber-700 px-2.5 py-1 font-bold text-white"
                            >
                              Confirm &amp; Merge
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Assign Department & Worker + Priority Override */}
                  <div className="grid grid-cols-1 gap-4 rounded-md border border-black/10 bg-[#F9F8F5] p-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-bold text-stone-600">Department</label>
                      <select
                        value={assignDeptId}
                        onChange={(e) => setAssignDeptId(e.target.value)}
                        className="mt-1 w-full rounded border border-black/15 bg-white px-2.5 py-1.5 text-xs"
                      >
                        {departments.map((d) => (
                          <option key={d._id} value={d._id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-stone-600">
                        Field Worker (Optional)
                      </label>
                      <select
                        value={assignWorkerId}
                        onChange={(e) => setAssignWorkerId(e.target.value)}
                        className="mt-1 w-full rounded border border-black/15 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="">-- Route to Department Queue --</option>
                        {workers.map((w) => (
                          <option key={w._id} value={w._id}>
                            {w.fullName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-stone-600">
                        Priority Override
                      </label>
                      <div className="mt-1 flex gap-2">
                        <select
                          value={overridePrio}
                          onChange={(e) => setOverridePrio(e.target.value)}
                          className="flex-1 rounded border border-black/15 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="LOW">LOW</option>
                          <option value="MEDIUM">MEDIUM</option>
                          <option value="HIGH">HIGH</option>
                          <option value="CRITICAL">CRITICAL</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              () =>
                                apiRequest(`/api/admin/complaints/${selected._id}/priority`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ priority: overridePrio }),
                                }),
                              `Priority overridden to ${overridePrio}.`
                            )
                          }
                          className="rounded border border-black/15 bg-white px-2.5 py-1.5 text-xs font-bold hover:bg-stone-100"
                        >
                          Set
                        </button>
                      </div>
                    </div>

                    <div className="flex items-end gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            () =>
                              apiRequest(`/api/admin/complaints/${selected._id}/assign`, {
                                method: 'POST',
                                body: JSON.stringify({
                                  departmentId: assignDeptId,
                                  workerId: assignWorkerId || undefined,
                                  priority: overridePrio,
                                }),
                              }),
                            `Dispatched ${selected.complaintCode}.`
                          )
                        }
                        className="btn-press flex-1 rounded bg-[#146C43] py-2 text-xs font-bold text-white"
                      >
                        Approve &amp; Assign
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            () =>
                              apiRequest(`/api/admin/complaints/${selected._id}/approve`, {
                                method: 'POST',
                                body: JSON.stringify({ departmentId: assignDeptId }),
                              }),
                            `Approved ${selected.complaintCode}.`
                          )
                        }
                        className="btn-press inline-flex items-center gap-1 rounded border border-[#146C43] px-3 py-2 text-xs font-bold text-[#146C43]"
                      >
                        <Check className="h-3.5 w-3.5" /> Approve
                      </button>
                    </div>
                  </div>

                  {/* Reject / Manual Merge */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Rejection reason (min 5 chars)..."
                        className="flex-1 rounded border border-black/15 px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            () =>
                              apiRequest(`/api/admin/complaints/${selected._id}/reject`, {
                                method: 'POST',
                                body: JSON.stringify({ reason: rejectReason }),
                              }),
                            `Rejected ${selected.complaintCode}.`
                          )
                        }
                        className="btn-press inline-flex items-center gap-1 rounded bg-red-600 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Reject
                      </button>
                    </div>

                    <div className="flex gap-2">
                      <select
                        value={mergeTargetId}
                        onChange={(e) => setMergeTargetId(e.target.value)}
                        className="flex-1 rounded border border-black/15 px-2.5 py-1.5 text-xs"
                      >
                        <option value="">Merge into another ticket...</option>
                        {complaints
                          .filter((c) => c._id !== selected._id && c.status !== 'MERGED')
                          .map((c) => (
                            <option key={c._id} value={c._id}>
                              {c.complaintCode} — {c.title.slice(0, 28)}
                            </option>
                          ))}
                      </select>
                      <button
                        type="button"
                        disabled={!mergeTargetId}
                        onClick={() =>
                          runAction(
                            () =>
                              apiRequest(`/api/admin/complaints/${selected._id}/merge`, {
                                method: 'POST',
                                body: JSON.stringify({ targetComplaintId: mergeTargetId }),
                              }),
                            `Merged ${selected.complaintCode} while preserving history.`
                          )
                        }
                        className="rounded border border-black/20 px-3 py-1.5 text-xs font-bold disabled:opacity-40"
                      >
                        Merge
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: CHARTS, MAP & PREDICTIVE ANALYTICS */}
        {tab === 'analytics' && (
          <div className="mt-6 space-y-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-lg border border-black/10 bg-white p-5">
                <h2 className="mb-4 text-sm font-bold uppercase tracking-wider text-stone-600">
                  Complaints by Category
                </h2>
                <Bar
                  data={{
                    labels: (dash?.categoryChart || []).map((c: any) => c.name),
                    datasets: [
                      {
                        label: 'Complaints',
                        data: (dash?.categoryChart || []).map((c: any) => c.count),
                        backgroundColor: '#146C43',
                      },
                    ],
                  }}
                  options={{ responsive: true, plugins: { legend: { display: false } } }}
                />
              </div>

              <div className="rounded-lg border border-black/10 bg-white p-5">
                <h2 className="mb-4 text-sm font-bold uppercase tracking-wider text-stone-600">
                  Monthly Complaint Volume
                </h2>
                <Line
                  data={{
                    labels: (dash?.monthlyChart || []).map((m: any) => m.month),
                    datasets: [
                      {
                        label: 'Reports',
                        data: (dash?.monthlyChart || []).map((m: any) => m.count),
                        borderColor: '#111413',
                        backgroundColor: '#146C43',
                      },
                    ],
                  }}
                  options={{ responsive: true }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="rounded-lg border border-black/10 bg-white p-5 lg:col-span-7">
                <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-stone-600">
                  Area-Wise Problem &amp; Hotspot Map
                </h2>
                <CivicMap
                  markers={complaints.map((c) => ({
                    id: c._id,
                    complaintCode: c.complaintCode,
                    title: c.title,
                    category: c.categoryId?.name,
                    status: c.status,
                    latitude: c.latitude,
                    longitude: c.longitude,
                    publicAreaLabel: c.publicAreaLabel,
                  }))}
                  heightClass="h-80"
                  showHotspots
                />
              </div>

              <div className="rounded-lg border border-black/10 bg-[#111413] p-5 text-white lg:col-span-5">
                <p className="font-mono text-[11px] uppercase tracking-widest text-emerald-400">
                  Module 6 · Predictive Community Analytics
                </p>
                <h2 className="mt-1 text-lg font-bold">
                  Mode: {predictive?.mode || 'LOADING'}
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-stone-300">{predictive?.note}</p>

                <div className="mt-4 grid grid-cols-2 gap-3 font-mono text-xs">
                  <div className="rounded border border-white/10 bg-white/5 p-3">
                    <div className="text-stone-400">AVG RESOLUTION</div>
                    <div className="mt-1 text-lg font-bold">
                      {predictive?.avg_resolution_hours !== null &&
                      predictive?.avg_resolution_hours !== undefined
                        ? `${predictive.avg_resolution_hours}h`
                        : 'N/A'}
                    </div>
                  </div>
                  <div className="rounded border border-white/10 bg-white/5 p-3">
                    <div className="text-stone-400">CLUSTERS (DBSCAN)</div>
                    <div className="mt-1 text-lg font-bold">
                      {predictive?.hotspots?.length ?? 0} hotspots
                    </div>
                  </div>
                </div>

                {predictive?.hotspots?.length > 0 && (
                  <div className="mt-4 space-y-2 text-xs">
                    <div className="font-mono text-[11px] text-stone-400">TOP SPATIAL HOTSPOTS</div>
                    {predictive.hotspots.map((h: any) => (
                      <div
                        key={h.cluster_id}
                        className="flex justify-between rounded bg-white/5 px-3 py-2"
                      >
                        <span>
                          {h.area_label} ({h.dominant_category})
                        </span>
                        <span className="font-mono font-bold text-emerald-400">
                          {h.complaint_count} reports
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Department Performance Table */}
            <div className="rounded-lg border border-black/10 bg-white p-5">
              <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-stone-600">
                Departmental Performance
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-black/10 font-mono text-[11px] uppercase text-stone-500">
                    <tr>
                      <th className="py-2">Department</th>
                      <th className="py-2">Code</th>
                      <th className="py-2">Total</th>
                      <th className="py-2">Active</th>
                      <th className="py-2">Resolved</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5">
                    {(dash?.departmentPerformance || []).map((d: any) => (
                      <tr key={d.departmentId}>
                        <td className="py-2.5 font-semibold">{d.name}</td>
                        <td className="py-2.5 font-mono text-stone-500">{d.code}</td>
                        <td className="py-2.5 font-mono">{d.total}</td>
                        <td className="py-2.5 font-mono text-amber-700">{d.active}</td>
                        <td className="py-2.5 font-mono font-bold text-[#146C43]">{d.resolved}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: ESCALATIONS */}
        {tab === 'escalations' && (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-6">
              <div className="rounded-lg border border-black/10 bg-white p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold">Configurable Escalation Rules</h2>
                  <button
                    onClick={() =>
                      runAction(
                        () => apiRequest('/api/admin/escalations/run', { method: 'POST' }),
                        'Escalation check executed.'
                      )
                    }
                    className="btn-press inline-flex items-center gap-1.5 rounded bg-[#146C43] px-3 py-1.5 text-xs font-bold text-white"
                  >
                    <Play className="h-3.5 w-3.5" /> Run Escalation Job Now
                  </button>
                </div>

                <div className="mt-4 space-y-2.5">
                  {escalations.rules.map((r) => (
                    <div
                      key={r._id}
                      className="flex items-center justify-between rounded border border-black/10 p-3 text-xs"
                    >
                      <div>
                        <div className="font-bold">{r.name}</div>
                        <div className="font-mono text-[11px] text-stone-500">
                          Status: {r.triggerStatus} · Threshold: {r.thresholdHours}h · Level{' '}
                          {r.escalationLevel} → {r.targetRole}
                        </div>
                      </div>
                      <span
                        className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                          r.isActive ? 'bg-emerald-100 text-[#146C43]' : 'bg-stone-200 text-stone-600'
                        }`}
                      >
                        {r.isActive ? 'ACTIVE' : 'PAUSED'}
                      </span>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runAction(
                      () =>
                        apiRequest('/api/admin/escalation-rules', {
                          method: 'POST',
                          body: JSON.stringify({
                            name: ruleName,
                            triggerStatus: ruleStatus,
                            thresholdHours: ruleHours,
                            escalationLevel: ruleLevel,
                          }),
                        }),
                      'Escalation rule added.'
                    );
                    setRuleName('');
                  }}
                  className="mt-5 grid grid-cols-2 gap-2.5 border-t border-black/10 pt-4 text-xs"
                >
                  <input
                    required
                    value={ruleName}
                    onChange={(e) => setRuleName(e.target.value)}
                    placeholder="New rule name..."
                    className="col-span-2 rounded border border-black/15 px-3 py-2"
                  />
                  <select
                    value={ruleStatus}
                    onChange={(e) => setRuleStatus(e.target.value)}
                    className="rounded border border-black/15 px-2.5 py-2"
                  >
                    <option value="SUBMITTED">SUBMITTED</option>
                    <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                    <option value="APPROVED">APPROVED</option>
                    <option value="ASSIGNED">ASSIGNED</option>
                    <option value="IN_PROGRESS">IN_PROGRESS</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={ruleHours}
                    onChange={(e) => setRuleHours(Number(e.target.value))}
                    placeholder="Threshold Hours"
                    className="rounded border border-black/15 px-2.5 py-2"
                  />
                  <button
                    type="submit"
                    className="col-span-2 rounded bg-[#111413] py-2 font-bold text-white"
                  >
                    Add Escalation Rule
                  </button>
                </form>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="rounded-lg border border-black/10 bg-white p-5">
                <h2 className="mb-3 flex items-center gap-2 text-base font-bold">
                  <AlertTriangle className="h-4 w-4 text-red-600" /> Escalation History Log
                </h2>
                {escalations.history.length === 0 ? (
                  <p className="py-6 text-center text-xs text-stone-500">
                    No overdue escalations triggered yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {escalations.history.map((h) => (
                      <div key={h._id} className="rounded border border-red-200 bg-red-50/40 p-3 text-xs">
                        <div className="flex justify-between font-mono text-[11px]">
                          <span className="font-bold text-red-900">
                            {h.complaintId?.complaintCode} · LEVEL {h.escalationLevel}
                          </span>
                          <span className="text-stone-500">
                            {new Date(h.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="mt-1 text-stone-800">{h.reason}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: USERS & CATEGORIES */}
        {tab === 'users' && (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <div className="rounded-lg border border-black/10 bg-white p-5">
                <h2 className="mb-3 text-base font-bold">User Accounts &amp; Roles</h2>
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {users.map((u) => (
                    <div
                      key={u._id || u.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-black/10 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-bold">{u.fullName}</span>{' '}
                        <span className="text-stone-500">({u.email})</span>
                        <div className="font-mono text-[10px] text-[#146C43]">{u.role}</div>
                      </div>
                      <button
                        onClick={() =>
                          runAction(
                            () =>
                              apiRequest(`/api/admin/users/${u._id || u.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ isActive: !u.isActive }),
                              }),
                            `Updated ${u.fullName} status.`
                          )
                        }
                        className={`rounded border px-2.5 py-1 font-semibold ${
                          u.isActive
                            ? 'border-emerald-300 bg-emerald-50 text-[#146C43]'
                            : 'border-red-300 bg-red-50 text-red-700'
                        }`}
                      >
                        {u.isActive ? 'Active' : 'Disabled'}
                      </button>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runAction(
                      () =>
                        apiRequest('/api/admin/users', {
                          method: 'POST',
                          body: JSON.stringify({
                            fullName: newUserName,
                            email: newUserEmail,
                            password: newUserPass,
                            role: newUserRole,
                            departmentId:
                              newUserRole === 'MUNICIPAL_AUTHORITY' || newUserRole === 'FIELD_WORKER'
                                ? newUserDeptId
                                : null,
                          }),
                        }),
                      `Created ${newUserRole} account for ${newUserEmail}.`
                    );
                    setNewUserName('');
                    setNewUserEmail('');
                  }}
                  className="mt-5 grid grid-cols-1 gap-2.5 border-t border-black/10 pt-4 text-xs sm:grid-cols-2"
                >
                  <div className="sm:col-span-2 font-bold uppercase tracking-wider text-stone-600">
                    Provision Staff Account
                  </div>
                  <input
                    required
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    placeholder="Full Name"
                    className="rounded border border-black/15 px-3 py-2"
                  />
                  <input
                    required
                    type="email"
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    placeholder="Staff Email"
                    className="rounded border border-black/15 px-3 py-2"
                  />
                  <select
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value)}
                    className="rounded border border-black/15 px-3 py-2"
                  >
                    <option value="MUNICIPAL_AUTHORITY">MUNICIPAL_AUTHORITY</option>
                    <option value="FIELD_WORKER">FIELD_WORKER</option>
                    <option value="VERIFICATION_OFFICER">VERIFICATION_OFFICER</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                  <select
                    value={newUserDeptId}
                    onChange={(e) => setNewUserDeptId(e.target.value)}
                    className="rounded border border-black/15 px-3 py-2"
                  >
                    {departments.map((d) => (
                      <option key={d._id} value={d._id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                  <input
                    required
                    minLength={8}
                    value={newUserPass}
                    onChange={(e) => setNewUserPass(e.target.value)}
                    placeholder="Initial password (8+ chars)"
                    className="sm:col-span-2 rounded border border-black/15 px-3 py-2"
                  />
                  <button
                    type="submit"
                    className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 rounded bg-[#146C43] py-2 font-bold text-white"
                  >
                    <Plus className="h-3.5 w-3.5" /> Create Staff Account
                  </button>
                </form>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-lg border border-black/10 bg-white p-5">
                <h2 className="mb-3 text-base font-bold">Complaint Categories</h2>
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {categories.map((cat) => (
                    <div
                      key={cat._id}
                      className="flex items-center justify-between rounded border border-black/10 px-3 py-2 text-xs"
                    >
                      <div>
                        <div className="font-bold">{cat.name}</div>
                        <div className="font-mono text-[10px] text-stone-500">
                          SLA {cat.slaHours}h · Base {cat.defaultPriority}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runAction(
                      () =>
                        apiRequest('/api/admin/categories', {
                          method: 'POST',
                          body: JSON.stringify({
                            name: catName,
                            slaHours: catSla,
                            defaultPriority: catPrio,
                            defaultDepartmentId: assignDeptId,
                          }),
                        }),
                      `Category "${catName}" saved.`
                    );
                    setCatName('');
                  }}
                  className="mt-4 space-y-2.5 border-t border-black/10 pt-4 text-xs"
                >
                  <input
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="New category name..."
                    className="w-full rounded border border-black/15 px-3 py-2"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={1}
                      value={catSla}
                      onChange={(e) => setCatSla(Number(e.target.value))}
                      className="rounded border border-black/15 px-3 py-2"
                    />
                    <select
                      value={catPrio}
                      onChange={(e) => setCatPrio(e.target.value)}
                      className="rounded border border-black/15 px-3 py-2"
                    >
                      <option value="LOW">LOW</option>
                      <option value="MEDIUM">MEDIUM</option>
                      <option value="HIGH">HIGH</option>
                      <option value="CRITICAL">CRITICAL</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded bg-[#111413] py-2 font-bold text-white"
                  >
                    Add Complaint Category
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
