import { useEffect, useState } from 'react';
import { Bar } from 'react-chartjs-2';
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';
import { AlertTriangle, UserCheck } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { CivicMap } from '../components/CivicMap';
import { PriorityBadge, StatusBadge } from '../components/StatusBadge';
import { apiRequest } from '../api/client';
import type { Complaint, User } from '../types';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

export function MunicipalDashboard() {
  const [data, setData] = useState<any>(null);
  const [selectedComplaint, setSelectedComplaint] = useState<Complaint | null>(null);
  const [workerId, setWorkerId] = useState('');
  const [deadline, setDeadline] = useState('');
  const [notes, setNotes] = useState('');
  const [escalateReason, setEscalateReason] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    apiRequest('/api/municipal/dashboard')
      .then((res) => {
        setData(res);
        if (res.workers?.length && !workerId) setWorkerId(res.workers[0]._id);
      })
      .catch((err) => setError(err.message));
  };

  useEffect(() => {
    load();
  }, []);

  const handleAssignWorker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedComplaint) return;
    setError('');
    setMessage('');
    try {
      await apiRequest(`/api/municipal/complaints/${selectedComplaint._id}/assign-worker`, {
        method: 'POST',
        body: JSON.stringify({ workerId, resolutionDeadline: deadline || undefined, notes }),
      });
      setMessage(`Assigned ${selectedComplaint.complaintCode} to field worker.`);
      setSelectedComplaint(null);
      setNotes('');
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleEscalate = async (complaintId: string) => {
    setError('');
    setMessage('');
    try {
      await apiRequest(`/api/municipal/complaints/${complaintId}/escalate`, {
        method: 'POST',
        body: JSON.stringify({
          reason: escalateReason || 'Department escalation due to unresolved blocker or SLA risk.',
        }),
      });
      setMessage('Complaint escalated to system administrators.');
      setEscalateReason('');
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const stats = data?.stats || {};
  const complaints: Complaint[] = data?.complaints || [];
  const workers: User[] = data?.workers || [];
  const areaDist = data?.areaDistribution || [];

  return (
    <div className="min-h-screen bg-[#F5F4EF] text-[#111413]">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="border-b border-black/10 pb-4">
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#146C43]">
            Municipal Department Console
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight">
            {data?.department?.name || 'Department Operations'}
          </h1>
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

        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-6">
          {[
            { label: 'Dept Assignments', value: stats.departmentAssignments ?? 0 },
            { label: 'Active Work', value: stats.activeWork ?? 0 },
            { label: 'Available Crew', value: stats.availableWorkers ?? 0 },
            { label: 'Overdue Tasks', value: stats.overdueTasks ?? 0 },
            { label: 'Awaiting Verify', value: stats.awaitingVerification ?? 0 },
            { label: 'Resolved', value: stats.resolvedCount ?? 0 },
          ].map((k) => (
            <div key={k.label} className="rounded-lg border border-black/10 bg-white p-4">
              <div className="text-[11px] font-semibold text-stone-500">{k.label}</div>
              <div className="mt-1 font-mono text-2xl font-extrabold tabular-nums">{k.value}</div>
            </div>
          ))}
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="rounded-lg border border-black/10 bg-white p-5">
              <h2 className="mb-3 text-base font-bold">Department Complaints &amp; Dispatch</h2>
              <div className="space-y-3">
                {complaints.length === 0 ? (
                  <p className="py-6 text-center text-sm text-stone-500">
                    No complaints assigned to this department yet.
                  </p>
                ) : (
                  complaints.map((c) => (
                    <div key={c._id} className="rounded-md border border-black/10 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-[#146C43]">
                          {c.complaintCode}
                        </span>
                        <div className="flex items-center gap-2">
                          {c.isOverdue && (
                            <span className="rounded bg-red-600 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                              OVERDUE
                            </span>
                          )}
                          <PriorityBadge priority={c.priority} />
                          <StatusBadge status={c.status} />
                        </div>
                      </div>
                      <h3 className="mt-1.5 text-sm font-bold">{c.title}</h3>
                      <p className="mt-1 text-xs text-stone-600">
                        Area: {c.publicAreaLabel} · Worker:{' '}
                        {c.assignedWorkerId?.fullName || 'Unassigned'} · Deadline:{' '}
                        {c.resolutionDeadline
                          ? new Date(c.resolutionDeadline).toLocaleString()
                          : 'N/A'}
                      </p>

                      {!['RESOLVED', 'REJECTED', 'MERGED'].includes(c.status) && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            onClick={() => setSelectedComplaint(c)}
                            className="btn-press inline-flex items-center gap-1.5 rounded bg-[#146C43] px-3 py-1.5 text-xs font-bold text-white"
                          >
                            <UserCheck className="h-3.5 w-3.5" /> Assign Field Worker
                          </button>
                          <button
                            onClick={() => handleEscalate(c._id)}
                            className="btn-press inline-flex items-center gap-1.5 rounded border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-800"
                          >
                            <AlertTriangle className="h-3.5 w-3.5" /> Escalate
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="space-y-6 lg:col-span-5">
            {selectedComplaint && (
              <form
                onSubmit={handleAssignWorker}
                className="rounded-lg border-2 border-[#146C43] bg-white p-5 shadow-md"
              >
                <h3 className="text-sm font-bold">
                  Dispatch Field Worker — {selectedComplaint.complaintCode}
                </h3>
                <div className="mt-3 space-y-3 text-xs">
                  <div>
                    <label className="block font-bold text-stone-600">Field Worker</label>
                    <select
                      value={workerId}
                      onChange={(e) => setWorkerId(e.target.value)}
                      required
                      className="mt-1 w-full rounded border border-black/15 px-3 py-2"
                    >
                      {workers.map((w) => (
                        <option key={w._id} value={w._id}>
                          {w.fullName} ({w.isAvailableWorker ? 'Available' : 'Busy'})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-stone-600">Resolution Deadline</label>
                    <input
                      type="datetime-local"
                      value={deadline}
                      onChange={(e) => setDeadline(e.target.value)}
                      className="mt-1 w-full rounded border border-black/15 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-stone-600">Dispatch Instructions</label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Equipment or safety notes..."
                      className="mt-1 w-full rounded border border-black/15 px-3 py-2"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="btn-press rounded bg-[#146C43] px-4 py-2 font-bold text-white"
                    >
                      Confirm Dispatch
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedComplaint(null)}
                      className="rounded border border-black/15 px-4 py-2 font-semibold"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </form>
            )}

            <div className="rounded-lg border border-black/10 bg-white p-5">
              <h3 className="mb-3 text-sm font-bold">Department Complaint Locations</h3>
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
                heightClass="h-64"
              />
            </div>

            <div className="rounded-lg border border-black/10 bg-white p-5">
              <h3 className="mb-3 text-sm font-bold">Area-Wise Distribution</h3>
              <Bar
                data={{
                  labels: areaDist.map((a: any) => a.area),
                  datasets: [
                    {
                      label: 'Complaints',
                      data: areaDist.map((a: any) => a.count),
                      backgroundColor: '#146C43',
                    },
                  ],
                }}
                options={{ responsive: true, plugins: { legend: { display: false } } }}
              />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
