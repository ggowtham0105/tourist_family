import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Calendar, Heart, Settings, Share2, Trash2, Wallet, Sparkles, Compass } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { DestinationSummary, TravelPlan } from '../types';
import { DestinationCard } from '../components/DestinationCard';
import { Badge, Button, Card, EmptyState, Skeleton } from '../components/ui';
import { formatINR } from '../utils/geo';

export function DashboardPage() {
  const { user, loading: authLoading, refreshUser } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [trips, setTrips] = useState<TravelPlan[]>([]);
  const [saved, setSaved] = useState<Array<{ id: string; destination_id: string; destination?: DestinationSummary }>>([]);
  const [loading, setLoading] = useState(true);

  const [fullName, setFullName] = useState('');
  const [homeCity, setHomeCity] = useState('');
  const [prefLang, setPrefLang] = useState('en');

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/login');
      return;
    }
    if (user) {
      setFullName(user.full_name);
      setHomeCity(user.home_city || '');
      setPrefLang(user.preferred_language || 'en');
      Promise.all([api.getMyTrips(), api.getSavedDestinations()])
        .then(([t, s]) => {
          setTrips(t);
          setSaved(s);
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    }
  }, [user, authLoading, navigate]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.updateMe({ full_name: fullName, home_city: homeCity, preferred_language: prefLang });
      await refreshUser();
      notify('Account settings updated.', 'success');
    } catch (err: any) {
      notify(err.message || 'Update failed.', 'error');
    }
  };

  const handleDeleteTrip = async (tripId: string) => {
    try {
      await api.deleteTrip(tripId);
      setTrips((prev) => prev.filter((t) => t.id !== tripId));
      notify('Trip deleted.', 'info');
    } catch (err: any) {
      notify(err.message || 'Failed to delete trip.', 'error');
    }
  };

  const handleRemoveSaved = async (destId: string) => {
    try {
      await api.removeSavedDestination(destId);
      setSaved((prev) => prev.filter((s) => s.destination_id !== destId));
      notify('Removed from saved destinations.', 'info');
    } catch (err: any) {
      notify(err.message || 'Could not remove bookmark.', 'error');
    }
  };

  if (authLoading || loading) {
    return (
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-10">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!user) return null;

  const todayStr = new Date().toISOString().slice(0, 10);
  const upcomingTrips = trips.filter((t) => t.end_date >= todayStr && t.status !== 'completed');
  const completedTrips = trips.filter((t) => t.end_date < todayStr || t.status === 'completed');

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Badge tone="ocean">{user.role.toUpperCase()} ACCOUNT</Badge>
          <h1 className="mt-2 text-3xl font-extrabold text-[#101B35]">Welcome, {user.full_name}</h1>
          <p className="text-sm text-slate-600">{user.email}{user.home_city ? ` · ${user.home_city}` : ''}</p>
        </div>
        <div className="flex gap-2">
          <Link to="/planner"><Button variant="secondary"><Sparkles className="h-4 w-4" /> Plan New Trip</Button></Link>
          <Link to="/budget"><Button variant="outline"><Wallet className="h-4 w-4" /> Expense Records</Button></Link>
        </div>
      </div>

      {/* Upcoming & Saved Itineraries */}
      <section className="space-y-4">
        <h2 className="flex items-center gap-2 text-2xl font-extrabold text-[#101B35]">
          <Calendar className="h-5 w-5 text-[#246BCE]" /> Upcoming &amp; Planned Trips ({upcomingTrips.length})
        </h2>
        {upcomingTrips.length === 0 ? (
          <EmptyState
            icon={<Compass className="h-6 w-6" />}
            title="No upcoming trips yet"
            description="Generate an AI-curated itinerary across India to see it tracked here."
            action={<Link to="/planner"><Button>Create First Trip</Button></Link>}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {upcomingTrips.map((t) => (
              <Card key={t.id} className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Badge tone="teal">{t.status}</Badge>
                    <h3 className="mt-1.5 text-lg font-bold text-[#101B35]">{t.title}</h3>
                    <p className="text-xs text-slate-500">{t.start_date} to {t.end_date} · {t.duration_days} days</p>
                  </div>
                  <div className="text-right text-sm font-bold text-[#101B35]">
                    {formatINR(t.total_budget_inr || t.estimated_budget_json?.total_inr)}
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link to={`/guide/${t.share_slug}`}><Button size="sm">Open Itinerary</Button></Link>
                  <Link to={`/budget?trip=${t.id}`}><Button size="sm" variant="outline">Expenses</Button></Link>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      void navigator.clipboard.writeText(`${window.location.origin}/guide/${t.share_slug}`);
                      notify('Share link copied!', 'success');
                    }}
                  >
                    <Share2 className="h-3.5 w-3.5" /> Share
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => handleDeleteTrip(t.id)} className="ml-auto text-rose-600">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Completed Trips */}
      {completedTrips.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-bold text-[#101B35]">Completed Trips ({completedTrips.length})</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {completedTrips.map((t) => (
              <Card key={t.id} className="flex items-center justify-between p-4">
                <div>
                  <div className="font-bold text-[#101B35]">{t.title}</div>
                  <div className="text-xs text-slate-500">{t.start_date} – {t.end_date}</div>
                </div>
                <Link to={`/guide/${t.share_slug}`}><Button size="sm" variant="outline">View</Button></Link>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Saved & Favourite Destinations */}
      <section className="space-y-4">
        <h2 className="flex items-center gap-2 text-2xl font-extrabold text-[#101B35]">
          <Heart className="h-5 w-5 text-rose-500" /> Saved &amp; Favourite Destinations ({saved.length})
        </h2>
        {saved.length === 0 ? (
          <p className="text-sm text-slate-500">Tap the heart icon on any destination in Explore India to bookmark it here.</p>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {saved
              .filter((s) => Boolean(s.destination))
              .map((s) => (
                <DestinationCard
                  key={s.id}
                  destination={s.destination!}
                  isSaved
                  onToggleSave={handleRemoveSaved}
                />
              ))}
          </div>
        )}
      </section>

      {/* Account Settings */}
      <Card className="p-6">
        <h2 className="flex items-center gap-2 text-xl font-bold text-[#101B35]">
          <Settings className="h-5 w-5 text-[#246BCE]" /> Account Settings
        </h2>
        <form onSubmit={handleSaveProfile} className="mt-4 grid gap-4 sm:grid-cols-4">
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Full name"
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={homeCity}
            onChange={(e) => setHomeCity(e.target.value)}
            placeholder="Home city"
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <select value={prefLang} onChange={(e) => setPrefLang(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm">
            <option value="en">English</option>
            <option value="ta">தமிழ் (Tamil)</option>
          </select>
          <Button type="submit">Update Profile</Button>
        </form>
      </Card>
    </div>
  );
}

