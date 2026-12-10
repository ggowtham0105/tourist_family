import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Wallet, Plus, Trash2, Printer, Users, Calculator } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { ExpenseItem, TravelPlan, TripMember } from '../types';
import { Badge, Button, Card } from '../components/ui';
import { formatINR } from '../utils/geo';

const EXPENSE_CATEGORIES = [
  { id: 'fuel', label: 'Fuel' },
  { id: 'transportation', label: 'Transportation' },
  { id: 'accommodation', label: 'Accommodation' },
  { id: 'food', label: 'Food' },
  { id: 'entry_tickets', label: 'Entry Tickets' },
  { id: 'shopping', label: 'Shopping' },
  { id: 'miscellaneous', label: 'Miscellaneous' },
];

export function BudgetManagerPage() {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { notify } = useToast();

  // Standalone Deterministic Calculator State
  const [days, setDays] = useState(3);
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [transportMode, setTransportMode] = useState('car');
  const [budgetTier, setBudgetTier] = useState('moderate');
  const [distanceKm, setDistanceKm] = useState(220);
  const [calcResult, setCalcResult] = useState<{
    total_inr: number;
    per_person_inr: number;
    categories: Record<string, number>;
    disclaimer: string;
  } | null>(null);

  // Connected Trip Ledger State
  const [myTrips, setMyTrips] = useState<TravelPlan[]>([]);
  const [selectedTripId, setSelectedTripId] = useState(searchParams.get('trip') || '');
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [members, setMembers] = useState<TripMember[]>([]);
  const [summary, setSummary] = useState<{
    total_estimated_inr: number;
    total_actual_inr: number;
    remaining_budget_inr: number;
    per_person_actual_inr: number;
    categories: Array<{ category: string; estimated_inr: number; actual_inr: number; variance_inr: number }>;
    member_settlements: Array<{ member_id: string; name: string; paid_inr: number; fair_share_inr: number; net_balance_inr: number; status: string }>;
  } | null>(null);

  const [newExpCat, setNewExpCat] = useState('food');
  const [newExpDesc, setNewExpDesc] = useState('');
  const [newExpAmount, setNewExpAmount] = useState('');
  const [newExpType, setNewExpType] = useState<'actual' | 'estimated'>('actual');
  const [newExpPayer, setNewExpPayer] = useState('');
  const [newMemberName, setNewMemberName] = useState('');

  const runCalculator = async () => {
    try {
      const res = await api.calculateBudget({
        duration_days: days,
        adults,
        children,
        transport_mode: transportMode,
        budget_tier: budgetTier,
        estimated_distance_km: distanceKm,
      });
      setCalcResult(res);
    } catch (err: any) {
      notify(err.message || 'Calculation failed.', 'error');
    }
  };

  useEffect(() => {
    void runCalculator();
  }, [days, adults, children, transportMode, budgetTier, distanceKm]);

  useEffect(() => {
    if (!user) return;
    api.getMyTrips()
      .then((list) => {
        setMyTrips(list);
        if (!selectedTripId && list.length > 0) {
          setSelectedTripId(list[0].id);
        }
      })
      .catch(() => {});
  }, [user]);

  const loadTripLedger = async (tripId: string) => {
    if (!tripId) return;
    try {
      const [expRows, memRows, sumRes] = await Promise.all([
        api.getExpenses(tripId),
        api.getMembers(tripId),
        api.getBudgetSummary(tripId),
      ]);
      setExpenses(expRows);
      setMembers(memRows);
      setSummary(sumRes);
    } catch (err: any) {
      notify(err.message || 'Unable to load trip expenses.', 'error');
    }
  };

  useEffect(() => {
    if (selectedTripId) {
      void loadTripLedger(selectedTripId);
    }
  }, [selectedTripId]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTripId || !newExpDesc.trim() || !newExpAmount) return;
    try {
      await api.addExpense(selectedTripId, {
        category: newExpCat,
        description: newExpDesc.trim(),
        amount_inr: Number(newExpAmount),
        expense_type: newExpType,
        paid_by_member_id: newExpPayer || null,
      });
      setNewExpDesc('');
      setNewExpAmount('');
      await loadTripLedger(selectedTripId);
      notify('Expense recorded.', 'success');
    } catch (err: any) {
      notify(err.message || 'Could not add expense.', 'error');
    }
  };

  const handleDeleteExpense = async (expenseId: string) => {
    if (!selectedTripId) return;
    try {
      await api.deleteExpense(selectedTripId, expenseId);
      await loadTripLedger(selectedTripId);
      notify('Expense removed.', 'info');
    } catch (err: any) {
      notify(err.message || 'Could not delete expense.', 'error');
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTripId || !newMemberName.trim()) return;
    try {
      await api.addMember(selectedTripId, { name: newMemberName.trim() });
      setNewMemberName('');
      await loadTripLedger(selectedTripId);
      notify('Companion added to split ledger.', 'success');
    } catch (err: any) {
      notify(err.message || 'Failed to add member.', 'error');
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-10 sm:px-6">
      <div className="no-print flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge tone="teal">Deterministic Decimal Financial Engine</Badge>
          <h1 className="mt-2 text-3xl font-extrabold text-[#101B35]">Travel Budget &amp; Expense Manager</h1>
          <p className="mt-1 text-sm text-slate-600">
            Calculate exact INR budgets, track actual expenses vs estimates, and split group trip costs fairly.
          </p>
        </div>
        <Button variant="outline" onClick={() => window.print()}>
          <Printer className="h-4 w-4" /> Export Budget PDF
        </Button>
      </div>

      {/* Deterministic Estimator */}
      <Card className="print-card p-6">
        <div className="flex items-center gap-2">
          <Calculator className="h-5 w-5 text-[#246BCE]" />
          <h2 className="text-xl font-bold text-[#101B35]">Deterministic Trip Cost Estimator</h2>
        </div>
        <div className="no-print mt-4 grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <div>
            <label className="text-xs font-bold text-slate-600">Days</label>
            <input type="number" min={1} max={30} value={days} onChange={(e) => setDays(Math.max(1, Number(e.target.value)))} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600">Adults</label>
            <input type="number" min={1} max={30} value={adults} onChange={(e) => setAdults(Math.max(1, Number(e.target.value)))} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600">Children</label>
            <input type="number" min={0} max={20} value={children} onChange={(e) => setChildren(Math.max(0, Number(e.target.value)))} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600">Transport</label>
            <select value={transportMode} onChange={(e) => setTransportMode(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <option value="bike">Bike</option>
              <option value="car">Car</option>
              <option value="bus">Bus</option>
              <option value="train">Train</option>
              <option value="flight">Flight</option>
              <option value="public_transport">Public Transport</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600">Tier</label>
            <select value={budgetTier} onChange={(e) => setBudgetTier(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <option value="budget">Budget</option>
              <option value="moderate">Moderate</option>
              <option value="luxury">Luxury</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600">Est. Distance (km)</label>
            <input type="number" min={0} max={10000} value={distanceKm} onChange={(e) => setDistanceKm(Math.max(0, Number(e.target.value)))} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
          </div>
        </div>

        {calcResult && (
          <div className="mt-6 space-y-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-9">
              {EXPENSE_CATEGORIES.map((cat) => (
                <div key={cat.id} className="rounded-xl bg-[#FAF8F2] p-3">
                  <div className="text-[11px] font-bold uppercase text-slate-500">{cat.label}</div>
                  <div className="mt-0.5 text-sm font-extrabold text-[#101B35]">
                    {formatINR(calcResult.categories[cat.id])}
                  </div>
                </div>
              ))}
              <div className="rounded-xl bg-[#246BCE]/10 p-3">
                <div className="text-[11px] font-bold uppercase text-[#246BCE]">Per Person</div>
                <div className="mt-0.5 text-sm font-extrabold text-[#101B35]">{formatINR(calcResult.per_person_inr)}</div>
              </div>
              <div className="rounded-xl bg-[#101B35] p-3 text-white">
                <div className="text-[11px] font-bold uppercase text-[#68f0df]">Total INR</div>
                <div className="mt-0.5 text-sm font-extrabold">{formatINR(calcResult.total_inr)}</div>
              </div>
            </div>
            <p className="text-xs text-slate-500">{calcResult.disclaimer}</p>
          </div>
        )}
      </Card>

      {/* Connected Trip Expense Tracker & Split Manager */}
      <Card className="print-card space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Wallet className="h-5 w-5 text-[#18A999]" />
            <h2 className="text-xl font-bold text-[#101B35]">Trip Expense Ledger &amp; Group Splitting</h2>
          </div>

          {myTrips.length > 0 && (
            <select
              value={selectedTripId}
              onChange={(e) => setSelectedTripId(e.target.value)}
              className="no-print rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold"
            >
              <option value="">Select a saved trip...</option>
              {myTrips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.start_date})
                </option>
              ))}
            </select>
          )}
        </div>

        {!selectedTripId ? (
          <p className="text-sm text-slate-600">
            Generate or open a trip in the AI Trip Planner (or sign in to choose from your saved trips) to record real expenses and split costs among companions.
          </p>
        ) : (
          <>
            {summary && (
              <div className="grid gap-6 lg:grid-cols-2">
                {/* Budget vs Actual Chart Bars */}
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-4 text-sm">
                    <span><strong>Estimated:</strong> {formatINR(summary.total_estimated_inr)}</span>
                    <span><strong>Actual Spent:</strong> {formatINR(summary.total_actual_inr)}</span>
                    <span className={summary.remaining_budget_inr >= 0 ? 'text-emerald-700 font-bold' : 'text-rose-600 font-bold'}>
                      {summary.remaining_budget_inr >= 0
                        ? `Under by ${formatINR(summary.remaining_budget_inr)}`
                        : `Over by ${formatINR(Math.abs(summary.remaining_budget_inr))}`}
                    </span>
                  </div>

                  <div className="space-y-2.5 pt-2">
                    {summary.categories.map((row) => {
                      const maxVal = Math.max(row.estimated_inr, row.actual_inr, 1);
                      const estPct = Math.min(100, Math.round((row.estimated_inr / maxVal) * 100));
                      const actPct = Math.min(100, Math.round((row.actual_inr / maxVal) * 100));
                      return (
                        <div key={row.category} className="space-y-1 text-xs">
                          <div className="flex justify-between font-semibold capitalize text-slate-700">
                            <span>{row.category.replace('_', ' ')}</span>
                            <span>{formatINR(row.actual_inr)} / {formatINR(row.estimated_inr)}</span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div className="h-full bg-slate-300" style={{ width: `${estPct}%` }} />
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full ${row.actual_inr > row.estimated_inr ? 'bg-rose-500' : 'bg-[#18A999]'}`}
                              style={{ width: `${actPct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Group Members & Fair-Share Settlements */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-1.5 font-bold text-[#101B35]">
                      <Users className="h-4 w-4 text-[#246BCE]" /> Group Split Ledger
                    </h3>
                    <span className="text-xs text-slate-500">Per-person actual: {formatINR(summary.per_person_actual_inr)}</span>
                  </div>

                  <form onSubmit={handleAddMember} className="no-print flex gap-2">
                    <input
                      type="text"
                      value={newMemberName}
                      onChange={(e) => setNewMemberName(e.target.value)}
                      placeholder="Add trip companion name..."
                      className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                    <Button type="submit" size="sm" variant="secondary"><Plus className="h-4 w-4" /> Add</Button>
                  </form>

                  {summary.member_settlements.length === 0 ? (
                    <p className="text-xs text-slate-500">Add trip members to compute deterministic group settlements.</p>
                  ) : (
                    <div className="space-y-2">
                      {summary.member_settlements.map((m) => (
                        <div key={m.member_id} className="flex items-center justify-between rounded-xl bg-[#FAF8F2] px-3.5 py-2.5 text-xs">
                          <div>
                            <div className="font-bold text-[#101B35]">{m.name}</div>
                            <div className="text-slate-500">Paid {formatINR(m.paid_inr)} · Share {formatINR(m.fair_share_inr)}</div>
                          </div>
                          <Badge tone={m.net_balance_inr > 0 ? 'teal' : m.net_balance_inr < 0 ? 'rose' : 'slate'}>
                            {m.net_balance_inr > 0
                              ? `Gets ${formatINR(m.net_balance_inr)}`
                              : m.net_balance_inr < 0
                              ? `Owes ${formatINR(Math.abs(m.net_balance_inr))}`
                              : 'Settled'}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Add Expense Form & History */}
            <div className="border-t border-slate-100 pt-5">
              <h3 className="font-bold text-[#101B35]">Expense History ({expenses.length})</h3>
              <form onSubmit={handleAddExpense} className="no-print mt-3 grid gap-2 sm:grid-cols-6">
                <select value={newExpCat} onChange={(e) => setNewExpCat(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold">
                  {EXPENSE_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
                <input
                  type="text"
                  required
                  value={newExpDesc}
                  onChange={(e) => setNewExpDesc(e.target.value)}
                  placeholder="Expense description..."
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm sm:col-span-2"
                />
                <input
                  type="number"
                  required
                  min={0}
                  step="0.01"
                  value={newExpAmount}
                  onChange={(e) => setNewExpAmount(e.target.value)}
                  placeholder="Amount (INR)"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <select value={newExpPayer} onChange={(e) => setNewExpPayer(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-xs">
                  <option value="">Paid by (Optional)</option>
                  {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
                <Button type="submit" size="sm"><Plus className="h-4 w-4" /> Log Expense</Button>
              </form>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pr-4">Category</th>
                      <th className="py-2 pr-4">Description</th>
                      <th className="py-2 pr-4">Type</th>
                      <th className="py-2 pr-4">Amount</th>
                      <th className="no-print py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {expenses.map((exp) => (
                      <tr key={exp.id}>
                        <td className="py-2.5 pr-4 font-semibold capitalize">{exp.category.replace('_', ' ')}</td>
                        <td className="py-2.5 pr-4">{exp.description}</td>
                        <td className="py-2.5 pr-4 capitalize">{exp.expense_type}</td>
                        <td className="py-2.5 pr-4 font-bold text-[#101B35]">{formatINR(exp.amount_inr)}</td>
                        <td className="no-print py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteExpense(exp.id)}
                            className="text-slate-400 hover:text-rose-600"
                            aria-label="Delete expense"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}

