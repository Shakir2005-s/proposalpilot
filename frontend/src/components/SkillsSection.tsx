"use client";
import { useEffect, useState } from 'react';
import { getUserSkills, createUserSkill, deleteUserSkill } from '@/lib/api';

export default function SkillsSection() {
  const [skills, setSkills] = useState<{ id: string; name: string }[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const items = await getUserSkills();
        if (mounted) setSkills(items);
      } catch {
        if (mounted) setSkills([]);
      }
    })();
    return () => { mounted = false; };
  }, []);

  const addSkill = async (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    if (skills.some((s) => s.name.toLowerCase() === trimmed.toLowerCase())) {
      setError('This skill was already added');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const created = await createUserSkill(trimmed);
      setSkills((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      setInput('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to add skill');
    } finally {
      setLoading(false);
    }
  };

  const handleKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addSkill(input);
    }
  };

  const removeSkill = async (skill: { id: string; name: string }) => {
    const ok = confirm(`Remove skill "${skill.name}"?`);
    if (!ok) return;
    setLoading(true);
    setError(null);
    try {
      await deleteUserSkill(skill.id);
      setSkills((prev) => prev.filter((s) => s.id !== skill.id));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to remove skill');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section>
      <h2 className="border-l-2 border-accent pl-3 text-xl font-semibold text-ink font-display mb-3">
        My Skills
      </h2>

      <p className="text-sm text-muted mb-4">Add your technical and professional skills to improve job matching.</p>

      <div className="flex gap-3 items-start">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKey}
          placeholder="Add a skill (press Enter)"
          className="flex-1 px-3 py-2 text-ink border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-accent focus:border-accent disabled:bg-gray-50 disabled:text-muted"
          aria-label="Add a skill"
          disabled={loading}
        />
        <button
          onClick={() => addSkill(input)}
          disabled={loading || !input.trim()}
          className="px-4 py-2 bg-accent text-white text-sm font-medium rounded-md hover:bg-accent/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {loading ? 'Adding…' : 'Add'}
        </button>
      </div>

      {error && (
        <div role="alert" className="mt-3 text-sm text-destructive bg-destructive/10 p-3 rounded-md">{error}</div>
      )}

      <div className="mt-5">
        {skills.length === 0 ? (
          <div className="p-5 border border-dashed border-gray-300 rounded-md text-muted text-sm">
            You haven&apos;t added any skills yet. Use the field above to add your first technical or professional skill.
          </div>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {skills.map((skill) => (
              <li key={skill.id} className="flex items-center gap-2 bg-surface border border-accent/25 text-ink px-3 py-1.5 rounded-md text-sm font-medium">
                <span>{skill.name}</span>
                <button
                  onClick={() => removeSkill(skill)}
                  aria-label={`Remove ${skill.name}`}
                  className="text-muted hover:text-destructive"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
