import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, Send, Languages, Sparkles } from 'lucide-react';
import { api } from '../services/api';
import { Badge, Button, Card } from '../components/ui';
import { formatINR } from '../utils/geo';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  suggestions?: Array<{
    name: string;
    slug: string;
    state?: string;
    distance_km_from_anchor?: number;
    budget_tier: string;
    best_visiting_season?: string;
    attractions: string[];
  }>;
  budget?: {
    duration_days: number;
    total_inr: number;
    per_person_inr: number;
    categories: Record<string, number>;
  } | null;
}

const SAMPLE_PROMPTS = [
  'Plan a two-day trip near Coimbatore',
  'Find budget-friendly destinations in Kerala',
  'Recommend family-friendly destinations in Rajasthan',
  'Calculate the cost of a bike trip',
  'Find attractions near Ooty',
  'Suggest a December holiday destination',
];

export function AssistantPage() {
  const [language, setLanguage] = useState<'en' | 'ta'>('en');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Namaste / Vanakkam! Ask me to plan trips across India, find budget-friendly or family destinations, estimate bike/car trip costs, or search attractions in English or Tamil.',
    },
  ]);

  const sendMessage = async (textToSend?: string) => {
    const query = (textToSend ?? input).trim();
    if (!query || loading) return;

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: query };
    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInput('');
    setLoading(true);

    try {
      const res = await api.assistantChat({ message: query, language });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          suggestions: res.suggested_destinations,
          budget: res.budget_estimate,
        },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, role: 'assistant', text: `Unable to reach assistant: ${err.message}` },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Badge tone="ocean">Conversational Travel Intelligence · EN / தமிழ்</Badge>
          <h1 className="mt-2 text-3xl font-extrabold text-[#101B35]">YatraVerse AI Travel Assistant</h1>
        </div>
        <div className="flex items-center gap-2">
          <Languages className="h-4 w-4 text-slate-500" />
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as 'en' | 'ta')}
            aria-label="Assistant language"
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold"
          >
            <option value="en">English</option>
            <option value="ta">தமிழ் (Tamil)</option>
          </select>
        </div>
      </div>

      {/* Example Prompt Chips */}
      <div className="flex flex-wrap gap-2">
        {SAMPLE_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => void sendMessage(prompt)}
            className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#101B35] transition hover:border-[#246BCE] hover:text-[#246BCE]"
          >
            {prompt}
          </button>
        ))}
      </div>

      <Card className="flex h-[540px] flex-col overflow-hidden">
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {messages.map((m) => (
            <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                  m.role === 'user'
                    ? 'bg-[#246BCE] text-white'
                    : 'border border-slate-200 bg-[#FAF8F2] text-[#101B35]'
                }`}
              >
                {m.role === 'assistant' && (
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[#18A999]">
                    <Bot className="h-4 w-4" /> YatraVerse Assistant
                  </div>
                )}
                <div className="whitespace-pre-line leading-relaxed">{m.text}</div>

                {m.suggestions && m.suggestions.length > 0 && (
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {m.suggestions.map((s) => (
                      <Link
                        key={s.slug}
                        to={`/destinations/${s.slug}`}
                        className="rounded-xl border border-slate-200 bg-white p-2.5 text-xs hover:border-[#246BCE]"
                      >
                        <div className="font-bold text-[#101B35]">{s.name}</div>
                        <div className="text-slate-500">
                          {s.state} · {s.budget_tier}
                          {s.distance_km_from_anchor != null ? ` · ${s.distance_km_from_anchor} km` : ''}
                        </div>
                      </Link>
                    ))}
                  </div>
                )}

                {m.budget && (
                  <div className="mt-3 rounded-xl bg-white p-3 text-xs">
                    <div className="font-bold text-[#101B35]">
                      Estimated Total ({m.budget.duration_days}d): {formatINR(m.budget.total_inr)} ({formatINR(m.budget.per_person_inr)}/person)
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="text-xs font-semibold text-slate-500">
              <Sparkles className="mr-1 inline h-4 w-4 animate-spin text-[#246BCE]" /> Querying verified destinations...
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="flex gap-2 border-t border-slate-200 bg-white p-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              language === 'ta'
                ? 'உங்கள் பயணக் கேள்வியை தமிழில் அல்லது ஆங்கிலத்தில் கேளுங்கள்...'
                : 'Ask about destinations, trips, costs, or attractions across India...'
            }
            className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#246BCE] focus:outline-none"
          />
          <Button type="submit" disabled={loading || !input.trim()}>
            <Send className="h-4 w-4" /> Send
          </Button>
        </form>
      </Card>
    </div>
  );
}

