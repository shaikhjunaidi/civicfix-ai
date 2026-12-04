import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, PlusCircle } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { CivicMap, type MapMarkerItem } from '../components/CivicMap';
import { PriorityBadge, StatusBadge } from '../components/StatusBadge';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { Complaint } from '../types';

export function CitizenDashboard() {
  const { user } = useAuth();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [nearby, setNearby] = useState<MapMarkerItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiRequest<{ complaints: Complaint[] }>('/api/complaints'),
      apiRequest<{ complaints: MapMarkerItem[] }>('/api/complaints?scope=community'),
    ])
      .then(([mine, comm]) => {
        setComplaints(mine.complaints || []);
        setNearby(comm.complaints || []);
      })
      .finally(() => setLoading(false));
  }, []);

  const total = complaints.length;
  const pending = complaints.filter((c) => ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED'].includes(c.status)).length;
  const inProgress = complaints.filter((c) =>
    ['ASSIGNED', 'IN_PROGRESS', 'AWAITING_VERIFICATION', 'RETURNED_FOR_REWORK', 'ESCALATED'].includes(c.status)
  ).length;
  const resolved = complaints.filter((c) => c.status === 'RESOLVED').length;

  return (
    <div className="min-h-screen bg-[#F5F4EF] text-[#111413]">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 border-b border-black/10 pb-5 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#146C43]">
              Citizen Portal
            </p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight">
              Welcome back, {user?.fullName}
            </h1>
          </div>
          <Link
            to="/report"
            className="btn-press inline-flex items-center gap-2 rounded-md bg-[#146C43] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#115a38]"
          >
            <PlusCircle className="h-4 w-4" />
            Report New Problem
          </Link>
        </div>

        {/* KPI Grid */}
        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            { label: 'Total Submitted', value: total, tone: 'text-[#111413]' },
            { label: 'Pending Triage', value: pending, tone: 'text-amber-700' },
            { label: 'Active Repair / Review', value: inProgress, tone: 'text-sky-700' },
            { label: 'Verified Resolved', value: resolved, tone: 'text-[#146C43]' },
          ].map((kpi) => (
            <div key={kpi.label} className="rounded-lg border border-black/10 bg-white p-4">
              <div className="text-xs font-semibold text-stone-500">{kpi.label}</div>
              <div className={`mt-1 font-mono text-3xl font-extrabold tabular-nums ${kpi.tone}`}>
                {kpi.value}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* My Complaints */}
          <div className="lg:col-span-7">
            <div className="rounded-lg border border-black/10 bg-white p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-bold">My Recent Complaint Activity</h2>
                <Link to="/track" className="text-xs font-semibold text-[#146C43] hover:underline">
                  Full Timeline Explorer →
                </Link>
              </div>

              {loading ? (
                <p className="py-8 text-center text-sm text-stone-500">Loading complaints...</p>
              ) : complaints.length === 0 ? (
                <div className="rounded-md border border-dashed border-black/15 p-8 text-center">
                  <p className="text-sm text-stone-600">You have not submitted any complaints yet.</p>
                  <Link
                    to="/report"
                    className="mt-3 inline-block rounded-md bg-[#146C43] px-4 py-2 text-xs font-bold text-white"
                  >
                    Submit Your First Report
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  {complaints.map((c) => (
                    <Link
                      key={c._id}
                      to={`/track?id=${c._id}`}
                      className="block rounded-md border border-black/10 p-4 transition hover:border-[#146C43]/50 hover:bg-stone-50"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-[#146C43]">
                          {c.complaintCode}
                        </span>
                        <div className="flex items-center gap-2">
                          <PriorityBadge priority={c.priority} />
                          <StatusBadge status={c.status} />
                        </div>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold">{c.title}</h3>
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-stone-400" />
                      </div>
                      <div className="mt-1 flex flex-wrap gap-3 text-xs text-stone-500">
                        <span>{c.categoryId?.name}</span>
                        <span>·</span>
                        <span>{c.publicAreaLabel}</span>
                        <span>·</span>
                        <span>{new Date(c.createdAt).toLocaleDateString()}</span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Nearby Community Map */}
          <div className="lg:col-span-5">
            <div className="rounded-lg border border-black/10 bg-white p-5">
              <h2 className="text-base font-bold">Nearby Community Problems</h2>
              <p className="mb-3 mt-1 text-xs text-stone-500">
                Public anonymized view of active neighborhood reports.
              </p>
              <CivicMap markers={nearby} heightClass="h-96" showHotspots />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
