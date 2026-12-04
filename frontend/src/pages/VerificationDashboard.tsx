import { useEffect, useState } from 'react';
import { CheckCircle2, RotateCcw, ShieldCheck } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { PriorityBadge, StatusBadge } from '../components/StatusBadge';
import { apiRequest } from '../api/client';
import type { Complaint } from '../types';

export function VerificationDashboard() {
  const [pending, setPending] = useState<Complaint[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [selected, setSelected] = useState<Complaint | null>(null);
  const [remarks, setRemarks] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    apiRequest<{ pending: Complaint[]; history: any[] }>('/api/verification/pending')
      .then((res) => {
        setPending(res.pending || []);
        setHistory(res.history || []);
        if (res.pending?.length) {
          setSelected((prev) => res.pending.find((p) => p._id === prev?._id) || res.pending[0]);
        } else {
          setSelected(null);
        }
      })
      .catch((err) => setError(err.message));
  };

  useEffect(() => {
    load();
  }, []);

  const handleApprove = async () => {
    if (!selected) return;
    setError('');
    setMessage('');
    try {
      await apiRequest(`/api/verification/${selected._id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ remarks: remarks || 'Repair verified against photographic evidence.' }),
      });
      setMessage(`Approved and marked ${selected.complaintCode} as RESOLVED.`);
      setRemarks('');
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleReject = async () => {
    if (!selected) return;
    if (remarks.trim().length < 5) {
      setError('Please enter verification remarks (min 5 chars) explaining why rework is required.');
      return;
    }
    setError('');
    setMessage('');
    try {
      await apiRequest(`/api/verification/${selected._id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ remarks, returnForRework: true }),
      });
      setMessage(`Returned ${selected.complaintCode} to field worker for rework.`);
      setRemarks('');
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const beforeImg = selected?.images?.find((i) => i.imageType === 'ORIGINAL');
  const afterImg = selected?.images
    ?.slice()
    .reverse()
    .find((i) => i.imageType === 'AFTER_REPAIR');

  return (
    <div className="min-h-screen bg-[#F5F4EF] text-[#111413]">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="border-b border-black/10 pb-4">
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#146C43]">
            Independent Quality Gate
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight">
            Repair Verification Workspace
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

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Pending Queue */}
          <div className="space-y-3 lg:col-span-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500">
              Awaiting Verification ({pending.length})
            </h2>
            {pending.length === 0 ? (
              <div className="rounded-lg border border-black/10 bg-white p-6 text-center text-sm text-stone-500">
                Verification queue is clear.
              </div>
            ) : (
              pending.map((p) => (
                <button
                  key={p._id}
                  onClick={() => setSelected(p)}
                  className={`w-full rounded-lg border p-4 text-left transition ${
                    selected?._id === p._id
                      ? 'border-[#146C43] bg-white shadow-sm'
                      : 'border-black/10 bg-white/75 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[#146C43]">
                      {p.complaintCode}
                    </span>
                    <PriorityBadge priority={p.priority} />
                  </div>
                  <div className="mt-1 text-sm font-bold">{p.title}</div>
                  <div className="mt-1 text-xs text-stone-500">
                    {p.assignedDepartmentId?.name} · {p.publicAreaLabel}
                  </div>
                </button>
              ))
            )}
          </div>

          {/* Before vs After Inspector */}
          <div className="lg:col-span-8">
            {selected && (
              <div className="space-y-5 rounded-lg border border-black/10 bg-white p-6">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-black/10 pb-4">
                  <div>
                    <span className="font-mono text-xs font-bold text-[#146C43]">
                      {selected.complaintCode}
                    </span>
                    <h2 className="mt-1 text-xl font-extrabold">{selected.title}</h2>
                    <p className="text-xs text-stone-500">
                      Worker: {selected.assignedWorkerId?.fullName || 'N/A'} · Category:{' '}
                      {selected.categoryId?.name}
                    </p>
                  </div>
                  <StatusBadge status={selected.status} />
                </div>

                {/* Before / After Comparison */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="overflow-hidden rounded-md border border-black/15 bg-stone-50">
                    <div className="border-b border-black/10 bg-[#111413] px-3 py-1.5 font-mono text-[11px] font-bold text-white">
                      BEFORE · ORIGINAL CITIZEN PHOTO
                    </div>
                    {beforeImg ? (
                      <img
                        src={beforeImg.filePath}
                        alt="Original"
                        className="h-56 w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-56 items-center justify-center text-xs text-stone-400">
                        No original image attached
                      </div>
                    )}
                  </div>

                  <div className="overflow-hidden rounded-md border border-[#146C43]/40 bg-stone-50">
                    <div className="border-b border-[#146C43]/30 bg-[#146C43] px-3 py-1.5 font-mono text-[11px] font-bold text-white">
                      AFTER · FIELD REPAIR PHOTO
                    </div>
                    {afterImg ? (
                      <img
                        src={afterImg.filePath}
                        alt="After repair"
                        className="h-56 w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-56 items-center justify-center text-xs text-stone-400">
                        No after-repair image attached
                      </div>
                    )}
                  </div>
                </div>

                {/* AI Repair Verification Assistant */}
                {selected.aiComparison && (
                  <div className="rounded-md border border-black/10 bg-[#111413] p-4 text-white">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-mono text-xs font-bold text-emerald-400">
                        <ShieldCheck className="h-4 w-4" /> AI REPAIR VERIFICATION ASSISTANT
                      </span>
                      <span className="rounded bg-white/15 px-2.5 py-0.5 font-mono text-xs font-bold">
                        {String(selected.aiComparison.recommendation || '').replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-stone-300">
                      {selected.aiComparison.explanation}
                    </p>
                    {selected.aiComparison.metrics && (
                      <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-[11px]">
                        <div className="rounded bg-white/5 p-2">
                          <div className="text-stone-400">SSIM SCORE</div>
                          <div>{selected.aiComparison.metrics.ssim_score ?? 'N/A'}</div>
                        </div>
                        <div className="rounded bg-white/5 p-2">
                          <div className="text-stone-400">PIXEL CHANGE</div>
                          <div>
                            {selected.aiComparison.metrics.changed_pixel_ratio !== undefined
                              ? `${Math.round(selected.aiComparison.metrics.changed_pixel_ratio * 100)}%`
                              : 'N/A'}
                          </div>
                        </div>
                        <div className="rounded bg-white/5 p-2">
                          <div className="text-stone-400">SCENE CORR</div>
                          <div>{selected.aiComparison.metrics.scene_histogram_correlation ?? 'N/A'}</div>
                        </div>
                      </div>
                    )}
                    <p className="mt-2 text-[11px] italic text-stone-400">
                      Officer decision is final — AI does not auto-close tickets.
                    </p>
                  </div>
                )}

                <div className="space-y-3 border-t border-black/10 pt-4">
                  <label className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                    Verification Officer Remarks
                  </label>
                  <textarea
                    rows={3}
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Record inspection observations, surface quality, or rework instructions..."
                    className="w-full rounded-md border border-black/15 bg-[#F9F8F5] px-3 py-2 text-sm"
                  />
                  <div className="flex flex-wrap gap-3">
                    <button
                      onClick={handleApprove}
                      className="btn-press inline-flex items-center gap-2 rounded-md bg-[#146C43] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#115a38]"
                    >
                      <CheckCircle2 className="h-4 w-4" /> Approve &amp; Mark Resolved
                    </button>
                    <button
                      onClick={handleReject}
                      className="btn-press inline-flex items-center gap-2 rounded-md border border-red-300 bg-red-50 px-5 py-2.5 text-xs font-bold text-red-800 hover:bg-red-100"
                    >
                      <RotateCcw className="h-4 w-4" /> Reject &amp; Return for Rework
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Verification History */}
            <div className="mt-6 rounded-lg border border-black/10 bg-white p-5">
              <h3 className="mb-3 text-sm font-bold">Recent Verification History</h3>
              {history.length === 0 ? (
                <p className="text-xs text-stone-500">No verification decisions recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {history.slice(0, 10).map((h) => (
                    <div
                      key={h._id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-black/10 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-[#146C43]">
                          {h.complaintId?.complaintCode}
                        </span>{' '}
                        — {h.remarks}
                      </div>
                      <StatusBadge status={h.decision === 'APPROVED' ? 'RESOLVED' : h.decision} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
