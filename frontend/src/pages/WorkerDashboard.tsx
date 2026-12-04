import { useEffect, useState } from 'react';
import { Camera, CheckCircle2, PlayCircle } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { CivicMap } from '../components/CivicMap';
import { PriorityBadge, StatusBadge } from '../components/StatusBadge';
import { apiRequest } from '../api/client';
import type { Complaint } from '../types';

export function WorkerDashboard() {
  const [tasks, setTasks] = useState<Complaint[]>([]);
  const [selected, setSelected] = useState<Complaint | null>(null);
  const [progressRemarks, setProgressRemarks] = useState('');
  const [progressFile, setProgressFile] = useState<File | null>(null);
  const [completionRemarks, setCompletionRemarks] = useState('');
  const [completionFile, setCompletionFile] = useState<File | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadTasks = () => {
    apiRequest<{ tasks: Complaint[] }>('/api/worker/tasks')
      .then((res) => {
        setTasks(res.tasks || []);
        if (res.tasks?.length) {
          setSelected((prev) => res.tasks.find((t) => t._id === prev?._id) || res.tasks[0]);
        }
      })
      .catch((err) => setError(err.message));
  };

  useEffect(() => {
    loadTasks();
  }, []);

  const handleProgressUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setError('');
    setMessage('');
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('status', 'IN_PROGRESS');
      fd.append('remarks', progressRemarks || 'Work underway on site.');
      if (progressFile) fd.append('image', progressFile);
      await apiRequest(`/api/worker/tasks/${selected._id}/status`, {
        method: 'PATCH',
        body: fd,
      });
      setMessage(`Updated ${selected.complaintCode} to IN PROGRESS.`);
      setProgressRemarks('');
      setProgressFile(null);
      loadTasks();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitCompletion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !completionFile) {
      setError('After-repair completion photograph is required.');
      return;
    }
    setError('');
    setMessage('');
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('remarks', completionRemarks);
      fd.append('image', completionFile);
      await apiRequest(`/api/worker/tasks/${selected._id}/completion`, {
        method: 'POST',
        body: fd,
      });
      setMessage(`Completion submitted for ${selected.complaintCode}. Verification officer notified.`);
      setCompletionRemarks('');
      setCompletionFile(null);
      loadTasks();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F4EF] text-[#111413]">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="border-b border-black/10 pb-4">
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#146C43]">
            Field Crew Execution
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight">Assigned Field Tasks</h1>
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
          <div className="space-y-3 lg:col-span-5">
            {tasks.length === 0 ? (
              <div className="rounded-lg border border-black/10 bg-white p-6 text-center text-sm text-stone-500">
                No tasks assigned to your crew right now.
              </div>
            ) : (
              tasks.map((t) => (
                <button
                  key={t._id}
                  onClick={() => setSelected(t)}
                  className={`w-full rounded-lg border p-4 text-left transition ${
                    selected?._id === t._id
                      ? 'border-[#146C43] bg-white shadow-sm'
                      : 'border-black/10 bg-white/70 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#146C43]">
                      {t.complaintCode}
                    </span>
                    <PriorityBadge priority={t.priority} />
                  </div>
                  <h3 className="mt-1.5 text-sm font-bold">{t.title}</h3>
                  <div className="mt-2 flex items-center justify-between">
                    <StatusBadge status={t.status} />
                    <span className="text-xs text-stone-500">{t.publicAreaLabel}</span>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-7">
            {selected && (
              <div className="space-y-5 rounded-lg border border-black/10 bg-white p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-black/10 pb-4">
                  <div>
                    <span className="font-mono text-xs font-bold text-[#146C43]">
                      {selected.complaintCode}
                    </span>
                    <h2 className="mt-1 text-xl font-extrabold">{selected.title}</h2>
                    <p className="mt-1 text-xs text-stone-600">
                      Address: {selected.address} ({selected.latitude}, {selected.longitude})
                    </p>
                  </div>
                  <StatusBadge status={selected.status} />
                </div>

                <p className="text-sm text-stone-700">{selected.description}</p>

                {selected.images && selected.images.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {selected.images.map((img) => (
                      <div key={img._id} className="overflow-hidden rounded border border-black/10">
                        <img src={img.filePath} alt={img.imageType} className="h-32 w-full object-cover" />
                        <div className="bg-stone-50 px-2 py-1 font-mono text-[10px] font-semibold">
                          {img.imageType}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <CivicMap
                  markers={[
                    {
                      id: selected._id,
                      complaintCode: selected.complaintCode,
                      title: selected.title,
                      category: selected.categoryId?.name,
                      status: selected.status,
                      latitude: selected.latitude,
                      longitude: selected.longitude,
                      publicAreaLabel: selected.publicAreaLabel,
                    },
                  ]}
                  center={[selected.latitude, selected.longitude]}
                  heightClass="h-48"
                />

                {!['RESOLVED', 'AWAITING_VERIFICATION'].includes(selected.status) && (
                  <div className="grid grid-cols-1 gap-5 border-t border-black/10 pt-5 md:grid-cols-2">
                    <form
                      onSubmit={handleProgressUpdate}
                      className="rounded-md border border-black/10 bg-[#F9F8F5] p-4 space-y-3"
                    >
                      <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider">
                        <PlayCircle className="h-4 w-4 text-sky-700" /> Mark In Progress
                      </h3>
                      <textarea
                        rows={2}
                        value={progressRemarks}
                        onChange={(e) => setProgressRemarks(e.target.value)}
                        placeholder="Site arrival or progress remarks..."
                        className="w-full rounded border border-black/15 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => setProgressFile(e.target.files?.[0] || null)}
                        className="block w-full text-xs"
                      />
                      <button
                        type="submit"
                        disabled={submitting}
                        className="btn-press w-full rounded bg-[#111413] py-2 text-xs font-bold text-white"
                      >
                        Update Progress
                      </button>
                    </form>

                    <form
                      onSubmit={handleSubmitCompletion}
                      className="rounded-md border border-[#146C43]/30 bg-emerald-50/40 p-4 space-y-3"
                    >
                      <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#146C43]">
                        <Camera className="h-4 w-4" /> Submit After-Repair Evidence
                      </h3>
                      <textarea
                        rows={2}
                        required
                        minLength={5}
                        value={completionRemarks}
                        onChange={(e) => setCompletionRemarks(e.target.value)}
                        placeholder="Describe completed repair (e.g. patched & compacted)..."
                        className="w-full rounded border border-black/15 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="file"
                        required
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => setCompletionFile(e.target.files?.[0] || null)}
                        className="block w-full text-xs"
                      />
                      <button
                        type="submit"
                        disabled={submitting}
                        className="btn-press inline-flex w-full items-center justify-center gap-1.5 rounded bg-[#146C43] py-2 text-xs font-bold text-white"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Submit for Verification
                      </button>
                    </form>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
