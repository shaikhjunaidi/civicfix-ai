import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, ShieldCheck } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { dashboardPathForRole } from '../api/client';

const DEMO_ACCOUNTS = [
  { label: 'Citizen', email: 'citizen@civicfix.local' },
  { label: 'Administrator', email: 'admin@civicfix.local' },
  { label: 'Municipal Lead', email: 'municipal@civicfix.local' },
  { label: 'Field Worker', email: 'worker@civicfix.local' },
  { label: 'Verification Officer', email: 'verifier@civicfix.local' },
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      navigate(dashboardPathForRole(user.role));
    } catch (err: any) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F4EF] text-[#111413]">
      <Navbar />
      <div className="mx-auto grid max-w-5xl grid-cols-1 gap-8 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-5">
          <div className="rounded-lg border border-black/10 bg-[#111413] p-6 text-white">
            <div className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-emerald-400">
              <ShieldCheck className="h-4 w-4" /> Role-Based Access
            </div>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight">
              Sign in to CivicFix AI
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-stone-300">
              Sessions are protected with HTTP-only cookies and role-based route authorization.
              Privileged municipal, worker, and verification accounts are provisioned by an
              administrator.
            </p>

            <div className="mt-6 border-t border-white/10 pt-4">
              <p className="font-mono text-[11px] uppercase tracking-wider text-stone-400">
                Seeded Local Test Accounts (Pass: CivicFix@2026)
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword('CivicFix@2026');
                    }}
                    className="btn-press rounded border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-stone-200 hover:border-emerald-400 hover:text-white"
                  >
                    Fill {acc.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7">
          <form
            onSubmit={handleSubmit}
            className="rounded-lg border border-black/10 bg-white p-6 shadow-sm sm:p-8"
          >
            <div className="flex items-center gap-2 border-b border-black/10 pb-4">
              <Lock className="h-4 w-4 text-[#146C43]" />
              <h2 className="text-lg font-bold">Account Credentials</h2>
            </div>

            {error && (
              <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
                {error}
              </div>
            )}

            <div className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@civicfix.local"
                  className="mt-1.5 w-full rounded-md border border-black/15 bg-[#F9F8F5] px-3.5 py-2.5 text-sm outline-none focus:border-[#146C43]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="mt-1.5 w-full rounded-md border border-black/15 bg-[#F9F8F5] px-3.5 py-2.5 text-sm outline-none focus:border-[#146C43]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-press mt-6 w-full rounded-md bg-[#146C43] py-2.5 text-sm font-bold text-white hover:bg-[#115a38] disabled:opacity-60"
            >
              {submitting ? 'Authenticating...' : 'Sign In'}
            </button>

            <p className="mt-4 text-center text-sm text-stone-600">
              New community resident?{' '}
              <Link to="/register" className="font-semibold text-[#146C43] hover:underline">
                Create a Citizen Account
              </Link>
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
