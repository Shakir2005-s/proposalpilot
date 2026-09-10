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
      <h2 className="text-lg font-semibold mb-3">My Skills</h2>

      <p className="text-sm text-gray-500 mb-3">Add your technical and professional skills to improve job matching.</p>

      <div className="flex gap-3 items-start">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKey}
          placeholder="Add a skill (press Enter)"
          className="flex-1 px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-200"
          aria-label="Add a skill"
          disabled={loading}
        />
        <button
          onClick={() => addSkill(input)}
          disabled={loading || !input.trim()}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? 'Adding…' : 'Add'}
        </button>
      </div>

      {error && (
        <div className="mt-3 text-sm text-red-700 bg-red-50 p-2 rounded-lg">{error}</div>
      )}

      <div className="mt-4">
        {skills.length === 0 ? (
          <div className="p-4 border border-dashed border-gray-300 rounded-lg text-gray-500 text-sm">
            No skills added yet. Add your technical and professional skills to improve job matching.
          </div>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {skills.map((skill) => (
              <li key={skill.id} className="flex items-center gap-2 bg-gray-100 px-3 py-1 rounded-full text-sm">
                <span>{skill.name}</span>
                <button
                  onClick={() => removeSkill(skill)}
                  aria-label={`Remove ${skill.name}`}
                  className="text-gray-500 hover:text-red-600"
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
