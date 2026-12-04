import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  Cpu,
  FileCheck2,
  Layers,
  MapPin,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { CivicMap, type MapMarkerItem } from '../components/CivicMap';
import { apiRequest } from '../api/client';
import type { Category } from '../types';
import { useAuth } from '../context/AuthContext';

interface PublicOverview {
  stats: {
    totalComplaints: number;
    resolvedComplaints: number;
    inProgressComplaints: number;
    avgResolutionHours: number | null;
    resolutionRatePercent: number;
  };
  categories: Category[];
  mapPoints: MapMarkerItem[];
}

const WORKFLOW_STAGES = [
  {
    code: '01',
    label: 'INTAKE & VISION',
    title: 'Citizen captures photo & GPS pin',
    detail: 'OpenCV & CNN extract visual cues; NLP structures location and urgency.',
    status: 'SUBMITTED',
  },
  {
    code: '02',
    label: 'DEDUPLICATION & SLA',
    title: 'Haversine + TF-IDF duplicate check',
    detail: 'Nearby reports within 350m are surfaced for admin review — never auto-rejected.',
    status: 'APPROVED',
  },
  {
    code: '03',
    label: 'FIELD DISPATCH',
    title: 'Department routes crew & deadline',
    detail: 'Municipal authority assigns crew; worker uploads progress & after-repair evidence.',
    status: 'IN_PROGRESS',
  },
  {
    code: '04',
    label: 'AI-ASSISTED VERIFICATION',
    title: 'SSIM diff + Officer sign-off',
    detail: 'Before/after comparison highlights structural changes; officer makes final call.',
    status: 'RESOLVED',
  },
];

export function LandingPage() {
  const { user } = useAuth();
  const [overview, setOverview] = useState<PublicOverview | null>(null);
  const [activeStage, setActiveStage] = useState(0);
  const [heroView, setHeroView] = useState<'stageshow' | 'blueprint'>('stageshow');
  const [catFilter, setCatFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showHotspots, setShowHotspots] = useState(true);

  useEffect(() => {
    apiRequest<PublicOverview>('/api/analytics/public-overview')
      .then(setOverview)
      .catch(() => {});
  }, []);

  const filteredMarkers = useMemo(() => {
    const pts = overview?.mapPoints || [];
    return pts.filter((p) => {
      if (catFilter !== 'ALL' && p.category !== catFilter) return false;
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      return true;
    });
  }, [overview, catFilter, statusFilter]);

  const stats = overview?.stats || {
    totalComplaints: 0,
    resolvedComplaints: 0,
    inProgressComplaints: 0,
    avgResolutionHours: null,
    resolutionRatePercent: 0,
  };

  return (
    <div className="min-h-screen bg-[#F5F4EF] text-[#111413]">
      <Navbar dark />

      {/* HERO SECTION */}
      <section className="relative overflow-hidden border-b border-black/15 bg-[#111413] text-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-45"
          style={{
            background:
              'radial-gradient(60% 55% at 78% 20%, rgba(20, 108, 67, 0.35), transparent 70%), radial-gradient(45% 40% at 15% 85%, rgba(25, 135, 84, 0.16), transparent 70%)',
          }}
        />
        <div className="relative mx-auto grid max-w-7xl grid-cols-1 gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:items-center lg:px-8 lg:py-20">
          <div className="lg:col-span-6">
            <div className="mb-5 inline-flex items-center gap-2 rounded-md border border-white/15 bg-white/5 px-3 py-1 font-mono text-[11px] uppercase tracking-widest text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Civic Infrastructure Intelligence
            </div>

            <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-[3.25rem] lg:leading-[1.08]">
              Report. Detect.
              <br />
              <span className="text-emerald-400">Resolve. Improve.</span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-stone-300 sm:text-lg">
              CivicFix AI connects residents, municipal departments, field crews, and verification
              officers in one auditable resolution pipeline — powered by computer vision, NLP triage,
              and geospatial hotspot analytics.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to={user ? (user.role === 'CITIZEN' ? '/report' : `/dashboard/${user.role === 'ADMIN' ? 'admin' : user.role === 'MUNICIPAL_AUTHORITY' ? 'municipal' : user.role === 'FIELD_WORKER' ? 'worker' : 'verification'}`) : '/register'}
                className="btn-press inline-flex items-center gap-2 rounded-md bg-[#198754] px-5 py-3 text-sm font-bold text-white hover:bg-[#146C43]"
              >
                {user?.role === 'CITIZEN' || !user ? 'Report an Infrastructure Issue' : 'Open Role Workspace'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/track"
                className="btn-press inline-flex items-center gap-2 rounded-md border border-white/20 bg-white/5 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10"
              >
                Track Complaint Status
              </Link>
            </div>

            {/* Live DB Telemetry Bar */}
            <div className="mt-10 grid grid-cols-2 gap-4 border-t border-white/12 pt-6 sm:grid-cols-4">
              <div>
                <div className="font-mono text-2xl font-bold tabular-nums text-white">
                  {stats.totalComplaints}
                </div>
                <div className="text-xs text-stone-400">Live Logged Reports</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-bold tabular-nums text-emerald-400">
                  {stats.resolvedComplaints}
                </div>
                <div className="text-xs text-stone-400">Verified Resolved</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-bold tabular-nums text-white">
                  {stats.inProgressComplaints}
                </div>
                <div className="text-xs text-stone-400">Active Dispatch</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-bold tabular-nums text-white">
                  {stats.avgResolutionHours !== null ? `${stats.avgResolutionHours}h` : `${stats.resolutionRatePercent}%`}
                </div>
                <div className="text-xs text-stone-400">
                  {stats.avgResolutionHours !== null ? 'Avg Resolution Time' : 'Resolution Rate'}
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Stageshow + Monochrome Dimensional Schematic */}
          <div className="lg:col-span-6">
            <div className="rounded-lg border border-white/15 bg-[#171B19] shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                <div className="flex items-center gap-2 font-mono text-[11px] text-stone-400">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  CFX-PIPELINE · LIVE ENGINE PREVIEW
                </div>
                <div className="flex rounded-md border border-white/10 bg-black/30 p-0.5 text-[11px]">
                  <button
                    onClick={() => setHeroView('stageshow')}
                    className={`rounded px-2.5 py-1 font-medium transition ${
                      heroView === 'stageshow' ? 'bg-white/15 text-white' : 'text-stone-400 hover:text-white'
                    }`}
                  >
                    Triage Flow
                  </button>
                  <button
                    onClick={() => setHeroView('blueprint')}
                    className={`rounded px-2.5 py-1 font-medium transition ${
                      heroView === 'blueprint' ? 'bg-white/15 text-white' : 'text-stone-400 hover:text-white'
                    }`}
                  >
                    Spec Blueprint
                  </button>
                </div>
              </div>

              {heroView === 'stageshow' ? (
                <div className="p-5">
                  <div className="grid grid-cols-4 gap-2">
                    {WORKFLOW_STAGES.map((st, idx) => (
                      <button
                        key={st.code}
                        onClick={() => setActiveStage(idx)}
                        className={`rounded-md border px-2.5 py-2 text-left transition ${
                          activeStage === idx
                            ? 'border-emerald-500/70 bg-emerald-500/15 text-white'
                            : 'border-white/10 bg-white/[0.02] text-stone-400 hover:border-white/25'
                        }`}
                      >
                        <div className="font-mono text-[10px] text-emerald-400">{st.code}</div>
                        <div className="mt-0.5 truncate text-[11px] font-semibold">{st.label}</div>
                      </button>
                    ))}
                  </div>

                  <motion.div
                    key={activeStage}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                    className="mt-4 rounded-md border border-white/10 bg-[#111413] p-4"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <span className="font-mono text-[11px] uppercase tracking-wider text-emerald-400">
                          Stage {WORKFLOW_STAGES[activeStage].code} · {WORKFLOW_STAGES[activeStage].status}
                        </span>
                        <h3 className="mt-1 text-base font-bold text-white">
                          {WORKFLOW_STAGES[activeStage].title}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-stone-300">
                          {WORKFLOW_STAGES[activeStage].detail}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-3 font-mono text-[11px]">
                      <div className="rounded bg-white/[0.04] p-2">
                        <div className="text-stone-400">VISION MODEL</div>
                        <div className="mt-0.5 text-emerald-300">OpenCV + CNN</div>
                      </div>
                      <div className="rounded bg-white/[0.04] p-2">
                        <div className="text-stone-400">GEO RADIUS</div>
                        <div className="mt-0.5 text-white">Haversine 350m</div>
                      </div>
                      <div className="rounded bg-white/[0.04] p-2">
                        <div className="text-stone-400">FINAL GATE</div>
                        <div className="mt-0.5 text-white">Officer Sign-off</div>
                      </div>
                    </div>
                  </motion.div>
                </div>
              ) : (
                <div className="p-5 font-mono text-[11px] text-stone-300">
                  <div className="rounded-md border border-dashed border-white/25 bg-[#111413] p-4">
                    <div className="flex items-center justify-between border-b border-white/10 pb-2 text-[10px] tracking-widest text-stone-400">
                      <span>DWG NO: CFX-ARCH-001</span>
                      <span>UNITS: MS / METERS / SLA-HRS</span>
                    </div>
                    <svg viewBox="0 0 520 190" className="mt-3 w-full">
                      <rect x="12" y="20" width="110" height="58" rx="4" fill="none" stroke="#a8a29e" strokeWidth="1.2" />
                      <text x="22" y="42" fill="#e7e5e4" fontSize="10" fontWeight="bold">CITIZEN INTAKE</text>
                      <text x="22" y="58" fill="#a8a29e" fontSize="8">IMG + GPS + DESC</text>

                      <line x1="122" y1="49" x2="156" y2="49" stroke="#22c55e" strokeWidth="1.4" />
                      <rect x="156" y="20" width="128" height="58" rx="4" fill="none" stroke="#22c55e" strokeWidth="1.2" strokeDasharray="4 2" />
                      <text x="166" y="42" fill="#4ade80" fontSize="10" fontWeight="bold">FASTAPI AI ENGINE</text>
                      <text x="166" y="58" fill="#a8a29e" fontSize="8">CV · NLP · TF-IDF · SCORE</text>

                      <line x1="284" y1="49" x2="318" y2="49" stroke="#a8a29e" strokeWidth="1.2" />
                      <rect x="318" y="20" width="188" height="58" rx="4" fill="none" stroke="#a8a29e" strokeWidth="1.2" />
                      <text x="328" y="42" fill="#e7e5e4" fontSize="10" fontWeight="bold">ADMIN &amp; MUNICIPAL TRIAGE</text>
                      <text x="328" y="58" fill="#a8a29e" fontSize="8">DEDUPE · ROUTE · SLA CRON</text>

                      <line x1="412" y1="78" x2="412" y2="112" stroke="#a8a29e" strokeWidth="1.2" />
                      <rect x="318" y="112" width="188" height="58" rx="4" fill="none" stroke="#a8a29e" strokeWidth="1.2" />
                      <text x="328" y="134" fill="#e7e5e4" fontSize="10" fontWeight="bold">FIELD CREW EXECUTION</text>
                      <text x="328" y="150" fill="#a8a29e" fontSize="8">IN_PROGRESS · AFTER_REPAIR</text>

                      <line x1="318" y1="141" x2="260" y2="141" stroke="#22c55e" strokeWidth="1.4" />
                      <rect x="12" y="112" width="248" height="58" rx="4" fill="none" stroke="#22c55e" strokeWidth="1.4" />
                      <text x="22" y="134" fill="#4ade80" fontSize="10" fontWeight="bold">VERIFICATION GATE (SSIM + OFFICER)</text>
                      <text x="22" y="150" fill="#a8a29e" fontSize="8">APPROVE → RESOLVED | REJECT → REWORK</text>
                    </svg>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 border-b border-black/10 pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#146C43]">
              Workflow Architecture
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Accountable end-to-end resolution
            </h2>
          </div>
          <p className="max-w-md text-sm text-stone-600">
            Every state change is logged in an immutable audit trail. AI assists triage and
            verification without replacing human authority.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: MapPin,
              step: '01',
              title: 'Submit with Photo & Pin',
              desc: 'Upload evidence and pin coordinates. Vision AI suggests the category while letting you override.',
            },
            {
              icon: Cpu,
              step: '02',
              title: 'AI Triage & Deduplication',
              desc: 'NLP routes to the right municipal department, scores transparent priority factors, and flags nearby duplicates.',
            },
            {
              icon: Wrench,
              step: '03',
              title: 'Municipal Crew Dispatch',
              desc: 'Department leads assign field crews with SLA deadlines. Overdue jobs escalate automatically.',
            },
            {
              icon: FileCheck2,
              step: '04',
              title: 'Before/After Verification',
              desc: 'Verification officers inspect OpenCV structural comparisons and field photos before closing a ticket.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-lg border border-black/10 bg-white p-5 transition hover:border-[#146C43]/40"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-md bg-[#111413] text-white">
                  <item.icon className="h-4 w-4" />
                </span>
                <span className="font-mono text-xs font-semibold text-stone-400">STEP {item.step}</span>
              </div>
              <h3 className="mt-4 text-base font-bold">{item.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-stone-600">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* INTERACTIVE COMMUNITY MAP PREVIEW */}
      <section className="border-y border-black/10 bg-[#ECEAE3]/60 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div>
              <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#146C43]">
                Public Spatial Telemetry
              </p>
              <h2 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
                Live community infrastructure map
              </h2>
              <p className="mt-1 text-sm text-stone-600">
                Showing public area labels only — exact residential addresses and citizen identities are never exposed.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                className="rounded-md border border-black/15 bg-white px-3 py-1.5 text-xs font-medium"
              >
                <option value="ALL">All Categories</option>
                {(overview?.categories || []).map((c) => (
                  <option key={c._id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-md border border-black/15 bg-white px-3 py-1.5 text-xs font-medium"
              >
                <option value="ALL">All Statuses</option>
                <option value="SUBMITTED">Submitted</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="AWAITING_VERIFICATION">Awaiting Verification</option>
                <option value="RESOLVED">Resolved</option>
              </select>
              <button
                onClick={() => setShowHotspots((v) => !v)}
                className={`btn-press rounded-md border px-3 py-1.5 text-xs font-semibold ${
                  showHotspots
                    ? 'border-[#146C43] bg-[#146C43] text-white'
                    : 'border-black/15 bg-white text-stone-700'
                }`}
              >
                {showHotspots ? 'Hotspot Zones: ON' : 'Hotspot Zones: OFF'}
              </button>
            </div>
          </div>

          <CivicMap markers={filteredMarkers} heightClass="h-[420px]" showHotspots={showHotspots} />
        </div>
      </section>

      {/* SUPPORTED CATEGORIES FROM DATABASE */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#146C43]">
              Category Registry
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight">
              Supported infrastructure domains
            </h2>
          </div>
          <span className="font-mono text-xs text-stone-500">
            Synced directly from MongoDB Category Registry
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(overview?.categories || []).map((cat) => (
            <div
              key={cat._id}
              className="flex flex-col justify-between rounded-lg border border-black/10 bg-white p-4"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">{cat.name}</span>
                  <span className="rounded bg-stone-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-stone-700">
                    {cat.count ?? 0} logged
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-stone-600">{cat.description}</p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-black/5 pt-2.5 font-mono text-[11px] text-stone-500">
                <span>SLA: {cat.slaHours}h</span>
                <span>BASE: {cat.defaultPriority}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ACCOUNTABILITY & TRANSPARENCY */}
      <section className="border-t border-black/10 bg-[#111413] py-16 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
            <div>
              <p className="font-mono text-xs font-semibold uppercase tracking-widest text-emerald-400">
                Governance Safeguards
              </p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight">
                AI assists. Authorities decide.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-stone-300">
                CivicFix AI manages complaint intake, triage, and evidence verification. Physical
                repairs are executed exclusively by authorised municipal maintenance teams.
              </p>
            </div>
            <div className="space-y-4 lg:col-span-2">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {[
                  {
                    icon: ShieldAlert,
                    title: 'No Automatic Rejections',
                    text: 'Potential duplicate reports are flagged for administrator review and merged only with full history preserved.',
                  },
                  {
                    icon: Activity,
                    title: 'Transparent Priority Scoring',
                    text: 'Priority recommendations show exact factor points and disclaimers; administrators can override anytime.',
                  },
                  {
                    icon: CheckCircle2,
                    title: 'Human Verification Gate',
                    text: 'AI before/after comparison never closes a ticket on its own — a Verification Officer must sign off.',
                  },
                  {
                    icon: Clock,
                    title: 'Configurable SLA Escalation',
                    text: 'Automated background checks flag overdue complaints and escalate according to admin-configured rules.',
                  },
                ].map((card) => (
                  <div key={card.title} className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
                    <div className="flex items-center gap-2 text-emerald-400">
                      <card.icon className="h-4 w-4" />
                      <h3 className="text-sm font-bold text-white">{card.title}</h3>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-stone-300">{card.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/10 bg-[#0B0D0C] py-8 text-xs text-stone-400">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-emerald-500" />
            <span className="font-semibold text-stone-200">CivicFix AI</span>
            <span>· Smart Community Problem Detection &amp; Resolution Platform</span>
          </div>
          <div className="flex gap-5">
            <Link to="/track" className="hover:text-white">
              Track Ticket
            </Link>
            <Link to="/login" className="hover:text-white">
              Role Sign In
            </Link>
            <Link to="/register" className="hover:text-white">
              Citizen Registration
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
