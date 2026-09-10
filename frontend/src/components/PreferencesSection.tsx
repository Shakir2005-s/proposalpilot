"use client";
import { useEffect, useState } from 'react';
import {
  getUserMemory,
  upsertUserMemory,
  deleteUserMemory,
  MAX_MEMORY_VALUE_LENGTH,
} from '@/lib/api';
import type { UserMemoryItem } from '@/lib/types';

function generateKey(): string {
  return `pref-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function PreferencesSection() {
  const [preferences, setPreferences] = useState<UserMemoryItem[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const items = await getUserMemory();
        if (mounted) setPreferences(items);
      } catch (err: unknown) {
        if (mounted) {
          setPreferences([]);
          setError(err instanceof Error ? err.message : 'Failed to load preferences');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  const addPreference = async (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) {
      setError('Preference cannot be empty');
      return;
    }
    if (trimmed.length > MAX_MEMORY_VALUE_LENGTH) {
      setError(`Preference must be ${MAX_MEMORY_VALUE_LENGTH} characters or fewer`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const created = await upsertUserMemory(generateKey(), trimmed);
      setPreferences((prev) => [created, ...prev]);
      setInput('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to add preference');
    } finally {
      setSaving(false);
    }
  };

  const handleKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addPreference(input);
    }
  };

  const removePreference = async (pref: UserMemoryItem) => {
    const preview = pref.value.length > 60 ? `${pref.value.slice(0, 60)}…` : pref.value;
    const ok = confirm(`Remove preference "${preview}"?`);
    if (!ok) return;
    setDeletingKey(pref.key);
    setError(null);
    try {
      await deleteUserMemory(pref.key);
      setPreferences((prev) => prev.filter((p) => p.key !== pref.key));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to remove preference');
    } finally {
      setDeletingKey(null);
    }
  };

  return (
    <section>
      <h2 className="border-l-2 border-accent pl-3 text-xl font-semibold text-ink font-display mb-3">
        Preferences
      </h2>

      <p className="text-sm text-muted mb-4">
        Tell ProposalPilot how you&apos;d like your proposals written.
      </p>

      <div className="flex gap-3 items-start">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKey}
          maxLength={MAX_MEMORY_VALUE_LENGTH}
          placeholder="e.g. Always mention my 5 years of React experience"
          className="flex-1 px-3 py-2 text-ink border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-accent focus:border-accent disabled:bg-gray-50 disabled:text-muted"
          aria-label="Add a preference"
          disabled={saving}
        />
        <button
          onClick={() => addPreference(input)}
          disabled={saving || !input.trim()}
          className="px-4 py-2 bg-accent text-white text-sm font-medium rounded-md hover:bg-accent/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {saving ? 'Adding…' : 'Add'}
        </button>
      </div>

      {error && (
        <div role="alert" className="mt-3 text-sm text-destructive bg-destructive/10 p-3 rounded-md">{error}</div>
      )}

      <div className="mt-5">
        {loading ? (
          <div className="p-5 border border-dashed border-gray-300 rounded-md text-muted text-sm">
            Loading preferences…
          </div>
        ) : preferences.length === 0 ? (
          <div className="p-5 border border-dashed border-gray-300 rounded-md text-muted text-sm">
            You haven&apos;t added any preferences yet. Add one above to tell ProposalPilot how you&apos;d
            like your proposals written.
          </div>
        ) : (
          <ul className="space-y-3">
            {preferences.map((pref) => (
              <li key={pref.key} className="p-4 border border-gray-200 border-l-4 border-l-accent rounded-md bg-white">
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 text-sm text-ink">{pref.value}</p>
                  <button
                    onClick={() => removePreference(pref)}
                    disabled={deletingKey === pref.key}
                    className="px-3 py-1.5 border border-destructive/40 text-destructive text-sm font-medium rounded-md hover:bg-destructive/10 disabled:opacity-50 disabled:cursor-not-allowed shrink-0 transition-colors"
                  >
                    {deletingKey === pref.key ? 'Removing…' : 'Delete'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}