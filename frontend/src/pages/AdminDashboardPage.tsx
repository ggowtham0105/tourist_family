import React, { useEffect, useState } from 'react';
import { ShieldAlert, ShieldCheck, RefreshCw, CheckCircle2, XCircle, Database, Users, CopyCheck } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { DataSource, DestinationSummary, ReviewItem } from '../types';
import { Badge, Button, Card, ErrorBanner, Skeleton } from '../components/ui';

type AdminTab = 'analytics' | 'destinations' | 'duplicates' | 'moderation' | 'etl';

export function AdminDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const { notify } = useToast();

  const [tab, setTab] = useState<AdminTab>('analytics');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [analytics, setAnalytics] = useState<{ counts: Record<string, number>; top_states_by_destinations: Array<{ state: string; destinations: number }> } | null>(null);
  const [destinations, setDestinations] = useState<DestinationSummary[]>([]);
  const [duplicates, setDuplicates] = useState<{ checked_destinations: number; duplicate_candidates: Array<Record<string, unknown>> } | null>(null);
  const [sources, setSources] = useState<DataSource[]>([]);
  const [usersList, setUsersList] = useState<Array<{ id: string; email: string; full_name: string; role: string; is_active: boolean }>>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [etlLogs, setEtlLogs] = useState<Array<Record<string, any>>>([]);
  const [runningEtl, setRunningEtl] = useState(false);

  const loadAdminData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [an, dests, dups, srcs, usrs, revs, logs] = await Promise.all([
        api.getAdminAnalytics(),
        api.adminGetDestinations(),
        api.adminGetDuplicates(),
        api.adminGetSources(),
        api.adminGetUsers(),
        api.adminGetReviews(),
        api.adminGetEtlLogs(),
      ]);
      setAnalytics(an);
      setDestinations(dests);
      setDuplicates(dups);
      setSources(srcs);
      setUsersList(usrs);
      setReviews(revs);
      setEtlLogs(logs);
    } catch (err: any) {
      setError(err.message || 'Failed to load admin console.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'admin') {
      void loadAdminData();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [user, authLoading]);

  if (authLoading || loading) {
    return (
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-10">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!user || user.role !== 'admin') {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <Card className="p-8">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
          <h1 className="mt-3 text-2xl font-extrabold text-[#101B35]">Administrator Access Required</h1>
          <p className="mt-2 text-sm text-slate-600">
            This control center is protected by role-based authorization (`role === &apos;admin&apos;`).
          </p>
        </Card>
      </div>
    );
  }

  const handleVerifyToggle = async (dest: DestinationSummary) => {
    const next = dest.verification_status === 'verified' ? 'pending_review' : 'verified';
    await api.adminVerifyDestination(dest.id, next);
    setDestinations((prev) => prev.map((d) => (d.id === dest.id ? { ...d, verification_status: next } : d)));
    notify(`Updated ${dest.name} status to ${next}.`, 'success');
  };

  const handleModerateReview = async (id: string, statusVal: 'approved' | 'rejected') => {
    await api.adminModerateReview(id, statusVal);
    setReviews((prev) => prev.map((r) => (r.id === id ? { ...r, moderation_status: statusVal } : r)));
    notify(`Review marked ${statusVal}.`, 'success');
  };

  const handleToggleUserRole = async (u: { id: string; role: string }) => {
    const nextRole = u.role === 'admin' ? 'traveler' : 'admin';
    try {
      await api.adminUpdateUser(u.id, { role: nextRole });
      setUsersList((prev) => prev.map((x) => (x.id === u.id ? { ...x, role: nextRole } : x)));
      notify('User role updated.', 'success');
    } catch (err: any) {
      notify(err.message || 'Role update failed.', 'error');
    }
  };

  const handleRunEtl = async () => {
    setRunningEtl(true);
    try {
      await api.adminRunEtl();
      await loadAdminData();
      notify('Incremental ETL pipeline completed.', 'success');
    } catch (err: any) {
      notify(err.message || 'ETL run failed.', 'error');
    } finally {
      setRunningEtl(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Badge tone="navy">Role-Protected Admin Console</Badge>
          <h1 className="mt-2 text-3xl font-extrabold text-[#101B35]">YatraVerse AI Governance &amp; Analytics</h1>
        </div>
        <Button onClick={loadAdminData} variant="outline" size="sm">
          <RefreshCw className="h-4 w-4" /> Refresh Telemetry
        </Button>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadAdminData} />}

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {(
          [
            ['analytics', 'Analytics'],
            ['destinations', 'Destinations & Verification'],
            ['duplicates', 'Duplicates & Sources'],
            ['moderation', 'Users & Reviews'],
            ['etl', 'ETL Monitoring'],
          ] as Array<[AdminTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-xl px-4 py-2 text-sm font-bold transition ${
              tab === id ? 'bg-[#101B35] text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Analytics */}
      {tab === 'analytics' && analytics && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {Object.entries(analytics.counts).map(([k, v]) => (
              <Card key={k} className="p-4">
                <div className="text-[11px] font-bold uppercase text-slate-500">{k.replace(/_/g, ' ')}</div>
                <div className="mt-1 text-2xl font-extrabold text-[#101B35]">{v}</div>
              </Card>
            ))}
          </div>

          <Card className="p-6">
            <h2 className="font-bold text-[#101B35]">Top States by Verified Destinations (Live SQL Counts)</h2>
            <div className="mt-4 space-y-2.5">
              {analytics.top_states_by_destinations.map((row) => {
                const maxC = Math.max(...analytics.top_states_by_destinations.map((r) => r.destinations), 1);
                return (
                  <div key={row.state} className="flex items-center gap-3 text-xs">
                    <span className="w-40 shrink-0 font-semibold text-slate-700">{row.state}</span>
                    <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full bg-[#246BCE]"
                        style={{ width: `${Math.round((row.destinations / maxC) * 100)}%` }}
                      />
                    </div>
                    <span className="w-8 text-right font-bold text-[#101B35]">{row.destinations}</span>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      {/* Destinations & Verification */}
      {tab === 'destinations' && (
        <Card className="overflow-x-auto p-5">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 pr-4">Destination</th>
                <th className="py-2 pr-4">State</th>
                <th className="py-2 pr-4">Category</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {destinations.map((d) => (
                <tr key={d.id}>
                  <td className="py-2.5 pr-4 font-bold text-[#101B35]">{d.name}</td>
                  <td className="py-2.5 pr-4">{d.state_name}</td>
                  <td className="py-2.5 pr-4">{d.category_name}</td>
                  <td className="py-2.5 pr-4">
                    <Badge tone={d.verification_status === 'verified' ? 'teal' : 'amber'}>{d.verification_status}</Badge>
                  </td>
                  <td className="py-2.5 text-right">
                    <Button size="sm" variant="outline" onClick={() => handleVerifyToggle(d)}>
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {d.verification_status === 'verified' ? 'Set Pending' : 'Verify'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {/* Duplicates & Sources */}
      {tab === 'duplicates' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-5">
            <h2 className="flex items-center gap-2 font-bold text-[#101B35]">
              <CopyCheck className="h-4 w-4 text-[#246BCE]" /> Duplicate Scan ({duplicates?.checked_destinations || 0} checked)
            </h2>
            {duplicates && duplicates.duplicate_candidates.length === 0 ? (
              <p className="mt-3 text-sm text-emerald-700">Zero duplicate destination records detected.</p>
            ) : (
              <pre className="mt-3 overflow-auto rounded-xl bg-slate-50 p-3 text-xs">
                {JSON.stringify(duplicates?.duplicate_candidates || [], null, 2)}
              </pre>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="flex items-center gap-2 font-bold text-[#101B35]">
              <Database className="h-4 w-4 text-[#18A999]" /> Verified Data Sources ({sources.length})
            </h2>
            <div className="mt-3 space-y-2 text-xs">
              {sources.map((s) => (
                <div key={s.id} className="rounded-xl bg-[#FAF8F2] p-3">
                  <div className="font-bold text-[#101B35]">{s.name}</div>
                  <div className="text-slate-500">{s.source_type} · {s.license_info}</div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* Users & Reviews */}
      {tab === 'moderation' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-5">
            <h2 className="flex items-center gap-2 font-bold text-[#101B35]">
              <Users className="h-4 w-4 text-[#246BCE]" /> Registered Users ({usersList.length})
            </h2>
            <div className="mt-3 space-y-2 text-xs">
              {usersList.map((u) => (
                <div key={u.id} className="flex items-center justify-between rounded-xl bg-[#FAF8F2] p-3">
                  <div>
                    <div className="font-bold text-[#101B35]">{u.full_name}</div>
                    <div className="text-slate-500">{u.email}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={u.role === 'admin' ? 'navy' : 'slate'}>{u.role}</Badge>
                    {u.id !== user.id && (
                      <Button size="sm" variant="outline" onClick={() => handleToggleUserRole(u)}>
                        Toggle Role
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="font-bold text-[#101B35]">Review Moderation Queue ({reviews.length})</h2>
            <div className="mt-3 space-y-2 text-xs">
              {reviews.length === 0 ? (
                <p className="text-slate-500">No traveler reviews submitted yet.</p>
              ) : (
                reviews.map((r) => (
                  <div key={r.id} className="space-y-2 rounded-xl bg-[#FAF8F2] p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold">{r.title || 'Traveler Review'} ({r.rating}/5)</span>
                      <Badge tone={r.moderation_status === 'approved' ? 'teal' : 'amber'}>{r.moderation_status}</Badge>
                    </div>
                    <p className="text-slate-700">{r.comment}</p>
                    <div className="flex gap-2">
                      <Button size="sm" variant="secondary" onClick={() => handleModerateReview(r.id, 'approved')}>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => handleModerateReview(r.id, 'rejected')}>
                        <XCircle className="h-3.5 w-3.5" /> Reject
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      )}

      {/* ETL Monitoring */}
      {tab === 'etl' && (
        <Card className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-[#101B35]">Tourism Data Pipeline Telemetry</h2>
            <Button size="sm" onClick={handleRunEtl} disabled={runningEtl}>
              <RefreshCw className={`h-4 w-4 ${runningEtl ? 'animate-spin' : ''}`} />
              {runningEtl ? 'Running ETL...' : 'Trigger Incremental ETL Run'}
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Pipeline</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Extracted</th>
                  <th className="py-2 pr-4">Validated</th>
                  <th className="py-2 pr-4">Duplicates</th>
                  <th className="py-2 pr-4">Loaded</th>
                  <th className="py-2">Started</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {etlLogs.map((log, i) => (
                  <tr key={log.id || i}>
                    <td className="py-2.5 pr-4 font-bold">{log.pipeline_name}</td>
                    <td className="py-2.5 pr-4"><Badge tone="teal">{log.status}</Badge></td>
                    <td className="py-2.5 pr-4">{log.records_extracted}</td>
                    <td className="py-2.5 pr-4">{log.records_validated}</td>
                    <td className="py-2.5 pr-4">{log.records_duplicates}</td>
                    <td className="py-2.5 pr-4 font-bold">{log.records_loaded}</td>
                    <td className="py-2.5 text-slate-500">{log.started_at ? new Date(log.started_at).toLocaleString() : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

