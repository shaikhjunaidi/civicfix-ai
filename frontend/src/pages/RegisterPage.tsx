import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await register({ fullName, email, password, phone });
      navigate('/dashboard/citizen');
    } catch (err: any) {
      setError(err.message || 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F4EF] text-[#111413]">
      <Navbar />
      <div className="mx-auto max-w-xl px-4 py-12 sm:px-6">
        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-black/10 bg-white p-6 shadow-sm sm:p-8"
        >
          <div className="flex items-center gap-2 border-b border-black/10 pb-4">
            <UserPlus className="h-5 w-5 text-[#146C43]" />
            <div>
              <h1 className="text-xl font-extrabold tracking-tight">Citizen Registration</h1>
              <p className="text-xs text-stone-500">
                Report infrastructure problems, track repair timelines, and verify resolutions.
              </p>
            </div>
          </div>

          {error && (
            <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              {error}
            </div>
          )}

          <div className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                Full Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Aarav Sharma"
                className="mt-1.5 w-full rounded-md border border-black/15 bg-[#F9F8F5] px-3.5 py-2.5 text-sm outline-none focus:border-[#146C43]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="resident@example.com"
                className="mt-1.5 w-full rounded-md border border-black/15 bg-[#F9F8F5] px-3.5 py-2.5 text-sm outline-none focus:border-[#146C43]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                Phone Number (Optional)
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="mt-1.5 w-full rounded-md border border-black/15 bg-[#F9F8F5] px-3.5 py-2.5 text-sm outline-none focus:border-[#146C43]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                Password (8+ characters)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="mt-1.5 w-full rounded-md border border-black/15 bg-[#F9F8F5] px-3.5 py-2.5 text-sm outline-none focus:border-[#146C43]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn-press mt-6 w-full rounded-md bg-[#146C43] py-2.5 text-sm font-bold text-white hover:bg-[#115a38] disabled:opacity-60"
          >
            {submitting ? 'Creating Account...' : 'Register Citizen Account'}
          </button>

          <p className="mt-4 text-center text-sm text-stone-600">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-[#146C43] hover:underline">
              Sign in here
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
