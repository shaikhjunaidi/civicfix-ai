import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  LogOut,
  MapPin,
  Menu,
  PlusCircle,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dashboardPathForRole } from '../api/client';

export function Navbar({ dark = false }: { dark?: boolean }) {
  const { user, logout, notifications, unreadCount, markNotificationRead, markAllRead } = useAuth();
  const navigate = useNavigate();
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const bgClass = dark
    ? 'bg-[#111413]/95 border-white/10 text-white'
    : 'bg-white/95 border-black/10 text-[#111413]';

  const linkMuted = dark ? 'text-stone-300 hover:text-white' : 'text-stone-600 hover:text-[#111413]';

  return (
    <header className={`sticky top-0 z-50 border-b backdrop-blur-md ${bgClass}`}>
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-8">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#146C43] text-white">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div className="leading-none">
              <span className="text-base font-extrabold tracking-tight">CivicFix</span>
              <span className="ml-1 font-mono text-[11px] font-semibold text-[#198754]">AI</span>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium md:flex">
            <Link to="/" className={linkMuted}>
              Platform
            </Link>
            <Link to="/track" className={linkMuted}>
              Track Issue
            </Link>
            {user && (
              <Link to={dashboardPathForRole(user.role)} className={linkMuted}>
                Dashboard
              </Link>
            )}
            {(!user || user.role === 'CITIZEN') && (
              <Link
                to={user ? '/report' : '/login'}
                className="inline-flex items-center gap-1.5 font-semibold text-[#198754] hover:underline"
              >
                <PlusCircle className="h-4 w-4" />
                Report Problem
              </Link>
            )}
          </nav>
        </div>

        <div className="hidden items-center gap-3 md:flex">
          {user ? (
            <>
              <div className="relative">
                <button
                  onClick={() => setNotifOpen((v) => !v)}
                  className={`btn-press relative rounded-md border p-2 ${
                    dark ? 'border-white/15 hover:bg-white/10' : 'border-black/10 hover:bg-stone-100'
                  }`}
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#146C43] px-1 font-mono text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-lg border border-black/12 bg-white p-3 text-[#111413] shadow-xl">
                    <div className="mb-2 flex items-center justify-between border-b border-black/10 pb-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                        Notifications
                      </span>
                      {unreadCount > 0 && (
                        <button
                          onClick={markAllRead}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#146C43] hover:underline"
                        >
                          <CheckCheck className="h-3.5 w-3.5" />
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-72 space-y-2 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <p className="py-6 text-center text-xs text-stone-500">No notifications yet.</p>
                      ) : (
                        notifications.slice(0, 8).map((n) => (
                          <button
                            key={n._id}
                            onClick={() => markNotificationRead(n._id)}
                            className={`w-full rounded-md border p-2.5 text-left transition ${
                              n.isRead
                                ? 'border-black/5 bg-stone-50 text-stone-600'
                                : 'border-[#146C43]/30 bg-emerald-50/60 text-[#111413]'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold">{n.title}</span>
                              {!n.isRead && <span className="h-1.5 w-1.5 rounded-full bg-[#146C43]" />}
                            </div>
                            <p className="mt-0.5 text-[11px] leading-snug text-stone-600">{n.message}</p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 rounded-md border border-black/10 bg-stone-500/10 px-3 py-1.5 text-xs">
                <span className="font-semibold">{user.fullName}</span>
                <span className="rounded bg-[#146C43] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                  {user.role.replace(/_/g, ' ')}
                </span>
              </div>

              <button
                onClick={handleLogout}
                className={`btn-press inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold ${
                  dark ? 'border-white/15 hover:bg-white/10' : 'border-black/12 hover:bg-stone-100'
                }`}
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className={`btn-press rounded-md px-3.5 py-1.5 text-sm font-semibold ${linkMuted}`}
              >
                Sign in
              </Link>
              <Link
                to="/register"
                className="btn-press rounded-md bg-[#146C43] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#115a38]"
              >
                Citizen Register
              </Link>
            </>
          )}
        </div>

        <button
          onClick={() => setMobileOpen((v) => !v)}
          className="rounded-md border border-current/20 p-2 md:hidden"
          aria-label="Toggle Menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-black/10 bg-white px-4 py-4 text-[#111413] md:hidden">
          <div className="flex flex-col gap-3 text-sm font-medium">
            <Link to="/" onClick={() => setMobileOpen(false)}>
              Platform Overview
            </Link>
            <Link to="/track" onClick={() => setMobileOpen(false)}>
              Track Complaint
            </Link>
            {user ? (
              <>
                <Link to={dashboardPathForRole(user.role)} onClick={() => setMobileOpen(false)}>
                  My Role Dashboard ({user.role.replace(/_/g, ' ')})
                </Link>
                {user.role === 'CITIZEN' && (
                  <Link
                    to="/report"
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex items-center gap-1.5 font-semibold text-[#146C43]"
                  >
                    <MapPin className="h-4 w-4" /> Report Infrastructure Issue
                  </Link>
                )}
                <button
                  onClick={() => {
                    setMobileOpen(false);
                    handleLogout();
                  }}
                  className="mt-2 rounded-md border border-black/15 px-3 py-2 text-left text-xs font-semibold"
                >
                  Sign out ({user.fullName})
                </button>
              </>
            ) : (
              <div className="flex gap-2 pt-2">
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-md border border-black/15 py-2 text-center font-semibold"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-md bg-[#146C43] py-2 text-center font-semibold text-white"
                >
                  Register
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
