"use client";
import { useEffect, useState } from 'react';
import {
  getUserPortfolioProjects,
  createUserPortfolioProject,
  updateUserPortfolioProject,
  deleteUserPortfolioProject,
} from '@/lib/api';

type Project = {
  id?: string;
  title: string;
  description: string;
  url: string;
};

function emptyProject(): Project {
  return { title: '', description: '', url: '' };
}

export default function PortfolioSection() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Project | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const items = await getUserPortfolioProjects();
        if (mounted) setProjects(items);
      } catch {
        if (mounted) setProjects([]);
      }
    })();
    return () => { mounted = false; };
  }, []);

  const saveProject = async (proj: Project) => {
    if (!proj.title.trim()) {
      setError('Project title is required');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      if (editingId) {
        const updated = await updateUserPortfolioProject(editingId, {
          title: proj.title,
          description: proj.description,
          url: proj.url,
        });
        setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      } else {
        const created = await createUserPortfolioProject({
          title: proj.title,
          description: proj.description,
          url: proj.url,
        });
        setProjects((prev) => [created, ...prev]);
      }
      setEditing(null);
      setEditingId(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save project');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string, title?: string) => {
    const ok = confirm(`Delete project "${title ?? ''}"? This action cannot be undone.`);
    if (!ok) return;
    setLoading(true);
    try {
      await deleteUserPortfolioProject(id);
      setProjects((prev) => prev.filter((p) => p.id !== id));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete project');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="mt-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold mb-3">Portfolio</h2>
        <button
          onClick={() => {
            setEditing(emptyProject());
            setEditingId(null);
          }}
          className="px-3 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          Add Project
        </button>
      </div>

      {error && <div className="text-sm text-red-700 bg-red-50 p-2 rounded-lg mb-3">{error}</div>}

      {editing && (
        <div className="p-4 border rounded-lg mb-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveProject(editing);
            }}
            className="space-y-3"
          >
            <div>
              <label className="text-sm block mb-1">Title *</label>
              <input
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg"
                required
              />
            </div>
            <div>
              <label className="text-sm block mb-1">Description</label>
              <textarea
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg"
                rows={4}
                placeholder="Describe the project, the problem you solved, your contribution, the technologies used, and the outcome."
              />
            </div>
            <div>
              <label className="text-sm block mb-1">URL</label>
              <input
                value={editing.url}
                onChange={(e) => setEditing({ ...editing, url: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg"
                placeholder="https://yourproject.example"
              />
            </div>

            <div className="flex gap-2">
              <button type="submit" disabled={loading} className="px-4 py-2 bg-green-600 text-white rounded-lg disabled:opacity-50">
                {loading ? 'Saving…' : editingId ? 'Save Project' : 'Create Project'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setEditingId(null);
                }}
                className="px-4 py-2 bg-gray-100 rounded-lg"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {projects.length === 0 ? (
        <div className="p-4 border border-dashed border-gray-300 rounded-lg text-gray-500 text-sm">
          You haven&apos;t added any projects yet.
        </div>
      ) : (
        <ul className="space-y-3">
          {projects.map((p) => (
            <li key={p.id} className="p-4 border rounded-lg">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-medium">{p.title}</h3>
                  {p.description && <p className="text-sm text-gray-600 mt-1 line-clamp-2">{p.description}</p>}
                  {p.url && (
                    <a href={p.url} target="_blank" rel="noopener noreferrer" className="text-sm text-blue-600 hover:underline">
                      View ↗
                    </a>
                  )}
                </div>
                <div className="flex gap-2 ml-4 shrink-0">
                  <button
                    onClick={() => {
                      setEditing(p);
                      setEditingId(p.id ?? null);
                    }}
                    className="px-3 py-1.5 bg-gray-100 rounded-lg"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(p.id!, p.title)}
                    className="px-3 py-1.5 bg-red-50 text-red-700 rounded-lg"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
