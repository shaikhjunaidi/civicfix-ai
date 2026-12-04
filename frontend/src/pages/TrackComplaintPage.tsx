import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Clock, MessageSquarePlus, Search, ShieldAlert } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { CivicMap } from '../components/CivicMap';
import { PriorityBadge, StatusBadge } from '../components/StatusBadge';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { Complaint } from '../types';

export function TrackComplaintPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialId = searchParams.get('id') || '';

  const [queryId, setQueryId] = useState(initialId);
  const [myComplaints, setMyComplaints] = useState<Complaint[]>([]);
  const [detail, setDetail] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Citizen feedback state
  const [rating, setRating] = useState(5);
  const [fbComment, setFbComment] = useState('');
  const [reopen, setReopen] = useState(false);
  const [fbSuccess, setFbSuccess] = useState('');

  const loadDetail = async (idOrCode: string) => {
    if (!idOrCode) return;
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest(`/api/complaints/${encodeURIComponent(idOrCode)}`);
      setDetail(data);
    } catch (err: any) {
      setDetail(null);
      setError(err.message || 'Could not retrieve complaint.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      apiRequest<{ complaints: Complaint[] }>('/api/complaints')
        .then((res) => {
          setMyComplaints(res.complaints || []);
          if (!initialId && res.complaints?.length) {
            const firstId = res.complaints[0]._id;
            setQueryId(firstId);
            loadDetail(firstId);
          }
        })
        .catch(() => {});
    }
  }, [user]);

  useEffect(() => {
    if (initialId && user) {
      loadDetail(initialId);
    }
  }, [initialId, user]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!queryId.trim()) return;
    setSearchParams({ id: queryId.trim() });
    loadDetail(queryId.trim());
  };

  const handleFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail?.complaint?._id) return;
    setFbSuccess('');
    setError('');
    try {
      await apiRequest(`/api/complaints/${detail.complaint._id}/feedback`, {
        method: 'POST',
        body: JSON.stringify({ rating, comment: fbComment, isReopenRequested: reopen }),
      });
      setFbSuccess(
        reopen
          ? 'Dispute recorded and complaint reopened for rework.'
          : 'Thank you! Your resolution feedback has been saved.'
      );
      setFbComment('');
      setReopen(false);
      loadDetail(detail.complaint._id);
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F4EF] text-[#111413]">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col justify-between gap-4 border-b border-black/10 pb-4 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#146C43]">
              Audit &amp; Lifecycle Timeline
            </p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight">Track Complaint</h1>
          </div>

          <form onSubmit={handleSearch} className="flex w-full max-w-md gap-2">
            <input
              type="text"
              value={queryId}
              onChange={(e) => setQueryId(e.target.value)}
              placeholder="Enter Complaint Code (CFX-2026-...) or ID"
              className="flex-1 rounded-md border border-black/15 bg-white px-3 py-2 font-mono text-xs"
            />
            <button
              type="submit"
              className="btn-press inline-flex items-center gap-1.5 rounded-md bg-[#111413] px-4 py-2 text-xs font-bold text-white"
            >
              <Search className="h-3.5 w-3.5" /> Lookup
            </button>
          </form>
        </div>

        {!user && (
          <div className="rounded-lg border border-black/10 bg-white p-6 text-sm text-stone-700">
            Please sign in to inspect detailed private complaint timelines, photographs, and AI triage reports.
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
            {error}
          </div>
        )}

        {user && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <div className="rounded-lg border border-black/10 bg-white p-4">
                <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500">
                  Accessible Records ({myComplaints.length})
                </h2>
                <div className="mt-3 max-h-[540px] space-y-2 overflow-y-auto">
                  {myComplaints.map((c) => (
                    <button
                      key={c._id}
                      onClick={() => {
                        setQueryId(c._id);
                        setSearchParams({ id: c._id });
                        loadDetail(c._id);
                      }}
                      className={`w-full rounded-md border p-3 text-left transition ${
                        detail?.complaint?._id === c._id
                          ? 'border-[#146C43] bg-emerald-50/50'
                          : 'border-black/10 hover:bg-stone-50'
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono text-[11px] text-stone-500">
                        <span>{c.complaintCode}</span>
                        <PriorityBadge priority={c.priority} />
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
            </div>

            <div className="lg:col-span-8">
              {loading && (
                <div className="rounded-lg border border-black/10 bg-white p-8 text-center text-sm text-stone-500">
                  Loading complaint record...
                </div>
              )}

              {detail?.complaint && (
                <div className="space-y-6">
                  <div className="rounded-lg border border-black/10 bg-white p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-black/10 pb-4">
                      <div>
                        <span className="font-mono text-xs font-semibold text-[#146C43]">
                          {detail.complaint.complaintCode}
                        </span>
                        <h2 className="mt-1 text-xl font-extrabold">{detail.complaint.title}</h2>
                        <p className="mt-1 text-xs text-stone-500">
                          {detail.complaint.categoryId?.name} ·{' '}
                          {detail.complaint.assignedDepartmentId?.name || 'Pending Dept Routing'} ·{' '}
                          {detail.complaint.address}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <PriorityBadge priority={detail.complaint.priority} />
                        <StatusBadge status={detail.complaint.status} />
                      </div>
                    </div>

                    <p className="mt-4 text-sm leading-relaxed text-stone-700">
                      {detail.complaint.description}
                    </p>

                    {detail.complaint.aiSummary && (
                      <div className="mt-4 rounded-md border border-[#146C43]/25 bg-emerald-50/40 p-3 text-xs">
                        <span className="font-bold text-[#146C43]">AI Summary: </span>
                        <span className="text-stone-700">{detail.complaint.aiSummary}</span>
                      </div>
                    )}

                    {/* Photos */}
                    {detail.images?.length > 0 && (
                      <div className="mt-5">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500">
                          Photographic Evidence
                        </h3>
                        <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
                          {detail.images.map((img: any) => (
                            <div key={img._id} className="overflow-hidden rounded-md border border-black/10 bg-stone-50">
                              <img
                                src={img.filePath}
                                alt={img.imageType}
                                className="h-36 w-full object-cover"
                              />
                              <div className="px-2.5 py-1.5 font-mono text-[10px] font-semibold text-stone-600">
                                {img.imageType.replace(/_/g, ' ')}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="mt-5">
                      <CivicMap
                        markers={[
                          {
                            id: detail.complaint._id,
                            complaintCode: detail.complaint.complaintCode,
                            title: detail.complaint.title,
                            category: detail.complaint.categoryId?.name,
                            status: detail.complaint.status,
                            latitude: detail.complaint.latitude,
                            longitude: detail.complaint.longitude,
                            publicAreaLabel: detail.complaint.publicAreaLabel,
                          },
                        ]}
                        center={[detail.complaint.latitude, detail.complaint.longitude]}
                        heightClass="h-56"
                      />
                    </div>
                  </div>

                  {/* Status Timeline */}
                  <div className="rounded-lg border border-black/10 bg-white p-6">
                    <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-stone-600">
                      <Clock className="h-4 w-4 text-[#146C43]" /> Status History Timeline
                    </h3>
                    <div className="mt-4 space-y-4 border-l-2 border-stone-200 pl-4">
                      {(detail.history || []).map((h: any) => (
                        <div key={h._id} className="relative">
                          <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-[#146C43]" />
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge status={h.newStatus} />
                            <span className="font-mono text-[11px] text-stone-500">
                              {new Date(h.createdAt).toLocaleString()}
                            </span>
                            {h.updatedBy && (
                              <span className="text-xs font-medium text-stone-600">
                                by {h.updatedBy.fullName} ({h.updatedBy.role})
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-sm text-stone-700">{h.comment}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Escalations */}
                  {detail.escalations?.length > 0 && (
                    <div className="rounded-lg border border-red-200 bg-red-50/50 p-5">
                      <h3 className="flex items-center gap-1.5 text-sm font-bold text-red-900">
                        <ShieldAlert className="h-4 w-4" /> Escalation History
                      </h3>
                      <div className="mt-2 space-y-2 text-xs text-red-800">
                        {detail.escalations.map((esc: any) => (
                          <div key={esc._id} className="rounded border border-red-200 bg-white p-2.5">
                            <span className="font-mono font-bold">Level {esc.escalationLevel}:</span>{' '}
                            {esc.reason} ({new Date(esc.createdAt).toLocaleString()})
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Citizen Feedback / Reopen Dispute */}
                  {user.role === 'CITIZEN' && detail.complaint.status === 'RESOLVED' && (
                    <form
                      onSubmit={handleFeedback}
                      className="rounded-lg border border-black/10 bg-white p-6"
                    >
                      <h3 className="flex items-center gap-2 text-sm font-bold">
                        <MessageSquarePlus className="h-4 w-4 text-[#146C43]" />
                        Resolution Feedback &amp; Dispute
                      </h3>
                      {fbSuccess && (
                        <div className="mt-3 rounded bg-emerald-50 p-2.5 text-xs font-semibold text-[#146C43]">
                          {fbSuccess}
                        </div>
                      )}
                      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-bold text-stone-600">Rating (1–5)</label>
                          <select
                            value={rating}
                            onChange={(e) => setRating(Number(e.target.value))}
                            className="mt-1 w-full rounded-md border border-black/15 px-3 py-2 text-sm"
                          >
                            <option value={5}>5 — Fully Resolved</option>
                            <option value={4}>4 — Good</option>
                            <option value={3}>3 — Acceptable</option>
                            <option value={2}>2 — Substandard</option>
                            <option value={1}>1 — Unresolved</option>
                          </select>
                        </div>
                        <div className="flex items-end">
                          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-red-700">
                            <input
                              type="checkbox"
                              checked={reopen}
                              onChange={(e) => setReopen(e.target.checked)}
                            />
                            Dispute resolution &amp; request reopen
                          </label>
                        </div>
                      </div>
                      <textarea
                        rows={2}
                        value={fbComment}
                        onChange={(e) => setFbComment(e.target.value)}
                        placeholder="Share repair quality remarks..."
                        className="mt-3 w-full rounded-md border border-black/15 px-3 py-2 text-sm"
                      />
                      <button
                        type="submit"
                        className="btn-press mt-3 rounded-md bg-[#146C43] px-4 py-2 text-xs font-bold text-white"
                      >
                        Submit Feedback
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
