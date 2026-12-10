import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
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
  Info,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Compass, end: true },
  { to: '/explore', label: 'Explore India', icon: Compass },
  { to: '/planner', label: 'AI Planner', icon: Sparkles },
  { to: '/map', label: 'Travel Map', icon: MapIcon },
  { to: '/budget', label: 'Budget', icon: Wallet },
  { to: '/local-discovery', label: 'Nearby', icon: MapPin },
  { to: '/assistant', label: 'Assistant', icon: Bot },
  { to: '/about', label: 'About Us', icon: Info },
];

export function MainLayout() {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const isHomeHero = location.pathname === '/';
  const transparentTop = isHomeHero && !scrolled && !mobileOpen;

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 40);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F5EF] text-[#222B29]">
      <header
        className={`no-print ${isHomeHero ? 'fixed inset-x-0 top-0' : 'sticky top-0'} z-40 transition-all duration-300 ${
          transparentTop
            ? 'border-b border-white/15 bg-gradient-to-b from-[#102C25]/85 to-transparent text-white'
            : 'border-b border-[#E8E6DF] bg-white/95 text-[#222B29] shadow-[0_2px_18px_rgba(16,44,37,0.06)] backdrop-blur-md'
        }`}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link to="/" className="flex shrink-0 items-center gap-2.5">
            <BrandLogo size="md" variant={transparentTop ? 'dark' : 'light'} />
            <div>
              <span
                className={`font-editorial block text-lg font-bold tracking-tight ${
                  transparentTop ? 'text-white' : 'text-[#102C25]'
                }`}
              >
                YatraVerse <span className="text-[#D5A65B]">AI</span>
              </span>
              <span
                className={`block text-[11px] font-medium ${
                  transparentTop ? 'text-white/80' : 'text-[#777F79]'
                }`}
              >
                Tourist Family · Travel Your Way
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Primary Navigation">
            {NAV_ITEMS.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `relative rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors ${
                    transparentTop
                      ? isActive
                        ? 'bg-white/15 text-[#D5A65B]'
                        : 'text-white/90 hover:bg-white/10 hover:text-white'
                      : isActive
                        ? 'bg-[#153D32]/10 font-semibold text-[#153D32]'
                        : 'text-[#222B29]/80 hover:bg-[#F7F5EF] hover:text-[#153D32]'
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden shrink-0 items-center gap-2 lg:flex">
            {user ? (
              <>
                <Link
                  to="/dashboard"
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                    transparentTop
                      ? 'border-white/30 bg-white/10 text-white hover:bg-white/20'
                      : 'border-[#E8E6DF] bg-white text-[#102C25] hover:border-[#153D32]'
                  }`}
                >
                  <User className="h-3.5 w-3.5 text-[#D5A65B]" />
                  <span>My Trips ({user.full_name.split(' ')[0]})</span>
                </Link>
                {user.role === 'admin' && (
                  <Link
                    to="/admin"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#153D32] px-3 py-2 text-xs font-semibold text-white hover:bg-[#102C25]"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-[#D5A65B]" />
                    <span>Admin</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    navigate('/');
                  }}
                  className={`rounded-xl p-2 transition ${
                    transparentTop ? 'text-white/80 hover:bg-white/15' : 'text-[#777F79] hover:bg-[#F7F5EF] hover:text-rose-600'
                  }`}
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                  transparentTop
                    ? 'bg-[#D5A65B] text-[#102C25] hover:bg-[#e1b76f]'
                    : 'bg-[#153D32] text-white hover:bg-[#102C25]'
                }`}
              >
                <User className="h-3.5 w-3.5" />
                <span>Sign In</span>
              </Link>
            )}
          </div>

          <button
            type="button"
            className={`rounded-xl p-2 lg:hidden ${
              transparentTop ? 'text-white hover:bg-white/15' : 'text-[#102C25] hover:bg-[#F7F5EF]'
            }`}
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="border-t border-[#E8E6DF] bg-white px-4 py-3 text-[#222B29] lg:hidden">
            <div className="flex flex-col gap-1">
              {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold ${
                      isActive ? 'bg-[#153D32]/10 text-[#153D32]' : 'text-[#222B29]'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
                </NavLink>
              ))}
              <div className="mt-2 flex flex-wrap gap-2 border-t border-[#E8E6DF] pt-2">
                {user ? (
                  <>
                    <Link
                      to="/dashboard"
                      onClick={() => setMobileOpen(false)}
                      className="rounded-xl border border-[#E8E6DF] px-3 py-2 text-sm font-semibold"
                    >
                      My Trips
                    </Link>
                    {user.role === 'admin' && (
                      <Link
                        to="/admin"
                        onClick={() => setMobileOpen(false)}
                        className="rounded-xl bg-[#153D32] px-3 py-2 text-sm font-semibold text-white"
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
                    className="rounded-xl bg-[#153D32] px-4 py-2 text-sm font-semibold text-white"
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

      <footer className="no-print border-t border-[#153D32] bg-[#102C25] text-slate-300">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          <div>
            <div className="flex items-center gap-2.5 text-lg font-bold text-white">
              <BrandLogo size="sm" variant="dark" />
              <span className="font-editorial">YatraVerse AI</span>
            </div>
            <p className="mt-1 text-xs font-medium text-[#D5A65B]">
              Tourist Family · Discover India. Create Memories. Travel Your Way.
            </p>
            <p className="mt-3 text-sm leading-relaxed text-slate-300/85">
              India-wide verified travel discovery &amp; AI trip planning across all 28 States &amp; 8 Union Territories, preserving all 38 Tamil Nadu districts.
            </p>
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-[0.14em] text-[#D5A65B]">Explore Destinations</h4>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link to="/explore" className="hover:text-white">All 36 States &amp; Union Territories</Link></li>
              <li><Link to="/states/tamil-nadu" className="hover:text-white">Tamil Nadu (38 Districts)</Link></li>
              <li><Link to="/states/kerala" className="hover:text-white">Kerala Highlands &amp; Backwaters</Link></li>
              <li><Link to="/states/rajasthan" className="hover:text-white">Rajasthan Royal Heritage</Link></li>
              <li><Link to="/states/ladakh" className="hover:text-white">Ladakh High Passes</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-[0.14em] text-[#D5A65B]">Platform &amp; Tools</h4>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link to="/planner" className="hover:text-white">AI Trip Planner</Link></li>
              <li><Link to="/map" className="hover:text-white">Interactive India Map</Link></li>
              <li><Link to="/budget" className="hover:text-white">Travel Budget Manager</Link></li>
              <li><Link to="/local-discovery" className="hover:text-white">Nearby Hotels, EV &amp; Hospitals</Link></li>
              <li><Link to="/assistant" className="hover:text-white">AI Assistant (English &amp; தமிழ்)</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-[0.14em] text-[#D5A65B]">Trust &amp; Legal</h4>
            <p className="mt-3 text-xs leading-relaxed text-slate-300/85">
              Destinations are grounded in verified database records &amp; Wikimedia Commons attributions. Map tiles © OpenStreetMap contributors.
            </p>
            <ul className="mt-3 space-y-1.5 text-xs">
              <li><Link to="/about" className="hover:text-white">About YatraVerse AI &amp; Contact</Link></li>
              <li><Link to="/about#privacy" className="hover:text-white">Privacy Policy</Link></li>
              <li><Link to="/about#terms" className="hover:text-white">Terms &amp; Data Attribution</Link></li>
            </ul>
            <p className="mt-4 text-[11px] text-slate-400">
              © {new Date().getFullYear()} YatraVerse AI · Tourist Family.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
