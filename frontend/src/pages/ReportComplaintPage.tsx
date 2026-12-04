import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Crosshair,
  Sparkles,
  Upload,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { CivicMap } from '../components/CivicMap';
import { PriorityBadge } from '../components/StatusBadge';
import { apiRequest } from '../api/client';
import type { Category } from '../types';

export function ReportComplaintPage() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState<Category[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [reportedSeverity, setReportedSeverity] = useState('MEDIUM');
  const [coords, setCoords] = useState<[number, number]>([28.6315, 77.2167]);
  const [selectedCity, setSelectedCity] = useState('New Delhi');
  const [geoMessage, setGeoMessage] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>('');

  const [visionResult, setVisionResult] = useState<any>(null);
  const [nlpResult, setNlpResult] = useState<any>(null);
  const [priorityResult, setPriorityResult] = useState<any>(null);
  const [duplicates, setDuplicates] = useState<any[]>([]);
  const [analyzingImage, setAnalyzingImage] = useState(false);
  const [analyzingText, setAnalyzingText] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<{ categories: Category[] }>('/api/analytics/public-overview')
      .then((data) => {
        setCategories(data.categories || []);
        if (data.categories?.length) setCategoryId(data.categories[0]._id);
      })
      .catch(() => {});
  }, []);

  const selectedCategoryName =
    categories.find((c) => c._id === categoryId)?.name || 'Other Infrastructure Damage';

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    setAnalyzingImage(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await apiRequest('/api/ai/classify-image', {
        method: 'POST',
        body: fd,
      });
      setVisionResult(res);
      if (res.suggested_title && !title) setTitle(res.suggested_title);
      const matchedCat = categories.find(
        (c) => c.name.toLowerCase() === String(res.predicted_category || '').toLowerCase()
      );
      if (matchedCat) setCategoryId(matchedCat._id);
    } catch {
      // Non-blocking
    } finally {
      setAnalyzingImage(false);
    }
  };

  const runTextAndPriorityAnalysis = async () => {
    if (description.trim().length < 5) return;
    setAnalyzingText(true);
    try {
      const nlp = await apiRequest('/api/ai/analyse-description', {
        method: 'POST',
        body: JSON.stringify({ title, description, address }),
      });
      setNlpResult(nlp);

      const prio = await apiRequest('/api/ai/recommend-priority', {
        method: 'POST',
        body: JSON.stringify({
          category: selectedCategoryName,
          description,
          reported_severity: reportedSeverity,
          address,
          similar_count: duplicates.length,
          image_confidence: visionResult?.confidence ?? null,
          image_severity_hint: visionResult?.visual_severity_hint ?? null,
        }),
      });
      setPriorityResult(prio);

      const dup = await apiRequest('/api/ai/detect-duplicates', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description,
          category: selectedCategoryName,
          latitude: coords[0],
          longitude: coords[1],
        }),
      });
      setDuplicates(dup.matches || []);
    } catch {
      // Non-blocking
    } finally {
      setAnalyzingText(false);
    }
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setGeoMessage('Browser geolocation unavailable. Click the map to select your location.');
      return;
    }
    setGeoMessage('Detecting coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setCoords([lat, lng]);
        setGeoMessage(`GPS captured: ${lat}, ${lng}`);
      },
      () => {
        setGeoMessage('Location permission denied. Please click directly on the map to pin the issue.');
      },
      { timeout: 6000 }
    );
  };

  const handleMapSelect = async (lat: number, lng: number) => {
    setCoords([lat, lng]);
    setGeoMessage(`Pinned coordinates: ${lat}, ${lng}`);
    try {
      const dup = await apiRequest('/api/ai/detect-duplicates', {
        method: 'POST',
        body: JSON.stringify({
          title: title || selectedCategoryName,
          description: description || selectedCategoryName,
          category: selectedCategoryName,
          latitude: lat,
          longitude: lng,
        }),
      });
      setDuplicates(dup.matches || []);
    } catch {
      // Non-blocking
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('title', title);
      fd.append('description', description);
      fd.append('address', address);
      fd.append('latitude', String(coords[0]));
      fd.append('longitude', String(coords[1]));
      fd.append('categoryId', categoryId);
      fd.append('reportedSeverity', reportedSeverity);
      if (imageFile) fd.append('image', imageFile);

      const res = await apiRequest<{ complaint: { _id: string } }>('/api/complaints', {
        method: 'POST',
        body: fd,
      });
      navigate(`/track?id=${res.complaint._id}`);
    } catch (err: any) {
      setError(err.message || 'Failed to submit complaint.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F4EF] text-[#111413]">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 border-b border-black/10 pb-4">
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#146C43]">
            Citizen Complaint Intake
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
            Report an Infrastructure Problem
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Upload a photograph and pin the location. AI suggests classification and priority, which
            you may adjust before submitting.
          </p>
        </div>

        {error && (
          <div className="mb-6 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            {/* Step 1: Photo Upload + AI Vision */}
            <div className="rounded-lg border border-black/10 bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-stone-700">
                  <Camera className="h-4 w-4 text-[#146C43]" /> 1. Photographic Evidence
                </h2>
                <span className="font-mono text-[11px] text-stone-500">JPG / PNG / WEBP · MAX 5MB</span>
              </div>

              <label className="mt-3 flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-black/25 bg-[#F9F8F5] p-6 transition hover:border-[#146C43]">
                {imagePreview ? (
                  <img
                    src={imagePreview}
                    alt="Complaint preview"
                    className="max-h-56 rounded-md object-contain"
                  />
                ) : (
                  <div className="text-center">
                    <Upload className="mx-auto h-7 w-7 text-stone-400" />
                    <p className="mt-2 text-sm font-semibold">Click to upload photograph</p>
                    <p className="text-xs text-stone-500">Triggers real-time AI classification</p>
                  </div>
                )}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageChange}
                  className="hidden"
                />
              </label>

              {analyzingImage && (
                <p className="mt-3 font-mono text-xs text-[#146C43]">
                  Running image classification model...
                </p>
              )}

              {visionResult && (
                <div className="mt-4 rounded-md border border-[#146C43]/30 bg-emerald-50/50 p-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#146C43]">
                      AI Suggested Category: {visionResult.predicted_category}
                    </span>
                    <span className="rounded bg-white px-2 py-0.5 font-mono font-semibold text-stone-700">
                      Confidence: {Math.round((visionResult.confidence || 0) * 100)}%
                    </span>
                  </div>
                  <p className="mt-1 text-stone-600">{visionResult.note}</p>
                  <div className="mt-1 font-mono text-[11px] text-stone-500">
                    Model: {visionResult.model_name} · Status: {visionResult.analysis_status}
                  </div>
                </div>
              )}
            </div>

            {/* Step 2: Details & Category Override */}
            <div className="rounded-lg border border-black/10 bg-white p-5 space-y-4">
              <h2 className="text-sm font-bold uppercase tracking-wider text-stone-700">
                2. Problem Classification &amp; Description
              </h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-stone-600">
                    Category (You may override AI suggestion)
                  </label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="mt-1.5 w-full rounded-md border border-black/15 bg-[#F9F8F5] px-3 py-2 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-600">
                    Citizen Reported Severity
                  </label>
                  <select
                    value={reportedSeverity}
                    onChange={(e) => setReportedSeverity(e.target.value)}
                    className="mt-1.5 w-full rounded-md border border-black/15 bg-[#F9F8F5] px-3 py-2 text-sm"
                  >
                    <option value="LOW">Low (Minor inconvenience)</option>
                    <option value="MEDIUM">Medium (Moderate hazard)</option>
                    <option value="HIGH">High (Safety or traffic risk)</option>
                    <option value="CRITICAL">Critical (Urgent infrastructure hazard)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-600">Complaint Title</label>
                <input
                  type="text"
                  required
                  minLength={4}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Deep pothole near Central Market crosswalk"
                  className="mt-1.5 w-full rounded-md border border-black/15 bg-[#F9F8F5] px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-600">
                  Detailed Description (Include landmarks &amp; impact)
                </label>
                <textarea
                  rows={4}
                  required
                  minLength={10}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the exact problem, duration, and nearby landmarks (e.g. school, hospital, main road)..."
                  className="mt-1.5 w-full rounded-md border border-black/15 bg-[#F9F8F5] px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-600">
                  Street Address / Nearby Landmark
                </label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g. Janpath Marg, Connaught Place, New Delhi"
                  className="mt-1.5 w-full rounded-md border border-black/15 bg-[#F9F8F5] px-3.5 py-2 text-sm"
                />
              </div>

              <button
                type="button"
                onClick={runTextAndPriorityAnalysis}
                disabled={analyzingText || description.trim().length < 5}
                className="btn-press inline-flex items-center gap-2 rounded-md border border-[#146C43] bg-emerald-50 px-3.5 py-2 text-xs font-bold text-[#146C43] hover:bg-emerald-100 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {analyzingText ? 'Analyzing Description & Priority...' : 'Run AI Description & Priority Preview'}
              </button>
            </div>

            {/* Step 3: Location Map */}
            <div className="rounded-lg border border-black/10 bg-white p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-stone-700">
                  3. Confirm Location Coordinates (India)
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selectedCity}
                    onChange={(e) => {
                      const cityCoords: Record<string, [number, number]> = {
                        'New Delhi': [28.6315, 77.2167],
                        Bengaluru: [12.9716, 77.5946],
                        Mumbai: [19.076, 72.8777],
                        Hyderabad: [17.385, 78.4867],
                        Chennai: [13.0827, 80.2707],
                        Pune: [18.5204, 73.8567],
                        Kolkata: [22.5726, 88.3639],
                      };
                      const next = cityCoords[e.target.value];
                      setSelectedCity(e.target.value);
                      if (next) handleMapSelect(next[0], next[1]);
                    }}
                    className="rounded-md border border-black/15 bg-stone-50 px-2.5 py-1.5 text-xs font-semibold"
                  >
                    <option value="New Delhi">New Delhi</option>
                    <option value="Bengaluru">Bengaluru</option>
                    <option value="Mumbai">Mumbai</option>
                    <option value="Hyderabad">Hyderabad</option>
                    <option value="Chennai">Chennai</option>
                    <option value="Pune">Pune</option>
                    <option value="Kolkata">Kolkata</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleUseGps}
                    className="btn-press inline-flex items-center gap-1.5 rounded-md border border-black/15 bg-stone-50 px-3 py-1.5 text-xs font-semibold hover:bg-stone-100"
                  >
                    <Crosshair className="h-3.5 w-3.5 text-[#146C43]" />
                    Use My Location
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 font-mono text-xs">
                <div className="rounded border border-black/10 bg-[#F9F8F5] px-3 py-2">
                  LAT: <span className="font-bold">{coords[0]}</span>
                </div>
                <div className="rounded border border-black/10 bg-[#F9F8F5] px-3 py-2">
                  LNG: <span className="font-bold">{coords[1]}</span>
                </div>
              </div>
              {geoMessage && <p className="text-xs text-stone-600">{geoMessage}</p>}

              <CivicMap
                selectable
                selectedPosition={coords}
                onSelectPosition={handleMapSelect}
                heightClass="h-72"
              />
            </div>
          </div>

          {/* Right Column: Live AI Triage & Duplicate Inspector */}
          <div className="space-y-6 lg:col-span-5">
            <div className="sticky top-24 space-y-5">
              <div className="rounded-lg border border-black/10 bg-[#111413] p-5 text-white">
                <p className="font-mono text-[11px] uppercase tracking-widest text-emerald-400">
                  AI Triage Assistant
                </p>
                <h3 className="mt-1 text-lg font-bold">Pre-Submission Analysis</h3>

                {nlpResult ? (
                  <div className="mt-4 space-y-3 text-xs">
                    <div className="rounded border border-white/10 bg-white/5 p-3">
                      <div className="text-stone-400">STRUCTURED SUMMARY</div>
                      <p className="mt-1 leading-relaxed text-stone-100">{nlpResult.structured_summary}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded border border-white/10 bg-white/5 p-2.5">
                        <div className="text-stone-400">SUGGESTED DEPT</div>
                        <div className="mt-0.5 font-semibold text-emerald-300">
                          {nlpResult.suggested_department}
                        </div>
                      </div>
                      <div className="rounded border border-white/10 bg-white/5 p-2.5">
                        <div className="text-stone-400">URGENCY LEVEL</div>
                        <div className="mt-0.5 font-mono font-bold">{nlpResult.urgency_level}</div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-stone-400">
                    Fill in your description and click "Run AI Description &amp; Priority Preview" — or
                    submit directly and AI triage will execute automatically.
                  </p>
                )}

                {priorityResult && (
                  <div className="mt-4 border-t border-white/10 pt-4 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-stone-300">Recommended Priority</span>
                      <PriorityBadge priority={priorityResult.recommended_priority} />
                    </div>
                    <div className="mt-2 space-y-1.5">
                      {(priorityResult.factor_breakdown || []).map((f: any) => (
                        <div key={f.factor} className="flex items-center justify-between text-[11px]">
                          <span className="text-stone-400">{f.factor}</span>
                          <span className="font-mono text-emerald-300">
                            +{f.points}/{f.max}
                          </span>
                        </div>
                      ))}
                    </div>
                    <p className="mt-3 text-[11px] italic text-stone-400">
                      {priorityResult.disclaimer}
                    </p>
                  </div>
                )}
              </div>

              {/* Nearby Potential Duplicates */}
              <div className="rounded-lg border border-black/10 bg-white p-5">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-sm font-bold">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                    Potentially Similar Reports ({duplicates.length})
                  </h3>
                </div>
                <p className="mt-1 text-xs text-stone-500">
                  Checked via Haversine distance (&lt;350m) &amp; TF-IDF similarity. Your report is never
                  auto-rejected.
                </p>

                {duplicates.length === 0 ? (
                  <div className="mt-3 flex items-center gap-2 rounded-md bg-stone-50 p-3 text-xs text-stone-600">
                    <CheckCircle2 className="h-4 w-4 text-[#146C43]" />
                    No overlapping open complaints found at this location.
                  </div>
                ) : (
                  <div className="mt-3 space-y-2">
                    {duplicates.map((d) => (
                      <div
                        key={d.candidate_id}
                        className="rounded-md border border-amber-200 bg-amber-50/50 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between font-mono text-[11px]">
                          <span className="font-bold text-amber-900">{d.complaint_code}</span>
                          <span>{d.geo_distance_meters}m away</span>
                        </div>
                        <div className="mt-1 font-semibold text-stone-800">{d.title}</div>
                        <div className="mt-0.5 text-[11px] text-stone-600">
                          Match Score: {Math.round(d.overall_score * 100)}%
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-press mt-5 w-full rounded-md bg-[#146C43] py-3 text-sm font-bold text-white hover:bg-[#115a38] disabled:opacity-60"
                >
                  {submitting ? 'Submitting & Running Full AI Pipeline...' : 'Submit Official Complaint'}
                </button>
              </div>
            </div>
          </div>
        </form>
      </main>
    </div>
  );
}
