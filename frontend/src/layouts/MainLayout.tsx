import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Compass,
  Map as MapIcon,
  Sparkles,
  Wallet,
  MapPin,
  Bot,
  Menu,
  X,
  User,
  ShieldCheck,
  LogOut,
  Navigation,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { to: '/explore', label: 'Explore India', icon: Compass },
  { to: '/planner', label: 'AI Planner', icon: Sparkles },
  { to: '/map', label: 'Travel Map', icon: MapIcon },
  { to: '/budget', label: 'Budget', icon: Wallet },
  { to: '/local-discovery', label: 'Nearby Services', icon: MapPin },
  { to: '/assistant', label: 'AI Assistant', icon: Bot },
];

export function MainLayout() {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8F2] text-[#101B35]">
      <header className="no-print sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#101B35] via-[#246BCE] to-[#18A999] text-white shadow-sm">
              <Navigation className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-lg font-extrabold tracking-tight text-[#101B35]">
                YatraVerse <span className="text-[#246BCE]">AI</span>
              </span>
              <span className="block text-[11px] font-medium text-slate-500">
                Explore India. Plan Intelligently.
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary Navigation">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-[#246BCE]/10 text-[#246BCE]'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-[#101B35]'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="hidden items-center gap-2 lg:flex">
            {user ? (
              <>
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-[#101B35] hover:border-[#246BCE]"
                >
                  <User className="h-4 w-4 text-[#246BCE]" />
                  <span>{user.full_name.split(' ')[0]}</span>
                </Link>
                {user.role === 'admin' && (
                  <Link
                    to="/admin"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#101B35] px-3 py-2 text-sm font-semibold text-white hover:bg-[#1a2b52]"
                  >
                    <ShieldCheck className="h-4 w-4 text-[#18A999]" />
                    <span>Admin</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    navigate('/');
                  }}
                  className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-rose-600"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#101B35] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1c2e59]"
              >
                <User className="h-4 w-4" />
                <span>Sign In</span>
              </Link>
            )}
          </div>

          <button
            type="button"
            className="rounded-xl p-2 text-[#101B35] hover:bg-slate-100 lg:hidden"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="border-t border-slate-100 bg-white px-4 py-3 lg:hidden">
            <div className="flex flex-col gap-1">
              {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold ${
                      isActive ? 'bg-[#246BCE]/10 text-[#246BCE]' : 'text-slate-700'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
                </NavLink>
              ))}
              <div className="mt-2 flex flex-wrap gap-2 border-t border-slate-100 pt-2">
                {user ? (
                  <>
                    <Link
                      to="/dashboard"
                      onClick={() => setMobileOpen(false)}
                      className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold"
                    >
                      Dashboard
                    </Link>
                    {user.role === 'admin' && (
                      <Link
                        to="/admin"
                        onClick={() => setMobileOpen(false)}
                        className="rounded-xl bg-[#101B35] px-3 py-2 text-sm font-semibold text-white"
                      >
                        Admin Console
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        logout();
                        setMobileOpen(false);
                      }}
                      className="rounded-xl px-3 py-2 text-sm font-semibold text-rose-600"
                    >
                      Sign Out
                    </button>
                  </>
                ) : (
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-xl bg-[#246BCE] px-4 py-2 text-sm font-semibold text-white"
                  >
                    Sign In / Register
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="no-print border-t border-slate-200 bg-[#101B35] text-slate-300">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          <div>
            <div className="flex items-center gap-2 text-lg font-extrabold text-white">
              <Navigation className="h-5 w-5 text-[#18A999]" />
              <span>YatraVerse AI</span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              Explore India. Plan Intelligently. Travel Freely. Evolved from Namma TN Guide into an India-wide verified travel platform across 28 States & 8 Union Territories.
            </p>
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white">Discover</h4>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link to="/explore" className="hover:text-[#18A999]">Explore All 36 States & UTs</Link></li>
              <li><Link to="/states/tamil-nadu" className="hover:text-[#18A999]">Tamil Nadu (38 Districts)</Link></li>
              <li><Link to="/states/kerala" className="hover:text-[#18A999]">Kerala Backwaters & Hills</Link></li>
              <li><Link to="/states/rajasthan" className="hover:text-[#18A999]">Rajasthan Heritage Forts</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white">Smart Tools</h4>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link to="/planner" className="hover:text-[#18A999]">AI Trip Planner</Link></li>
              <li><Link to="/map" className="hover:text-[#18A999]">Interactive Route Map</Link></li>
              <li><Link to="/budget" className="hover:text-[#18A999]">Travel Budget Manager</Link></li>
              <li><Link to="/local-discovery" className="hover:text-[#18A999]">Nearby Hotels, EV & Hospitals</Link></li>
              <li><Link to="/assistant" className="hover:text-[#18A999]">AI Travel Assistant (EN / தமிழ்)</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white">Transparency</h4>
            <p className="mt-3 text-xs leading-relaxed text-slate-400">
              Destinations are grounded in verified database records & official tourism advisories. Map tiles © OpenStreetMap contributors; optional Google Maps Platform integration via API configuration.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}

