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
      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 className="border-l-2 border-accent pl-3 text-xl font-semibold text-ink font-display">
          Portfolio
        </h2>
        <button
          onClick={() => {
            setEditing(emptyProject());
            setEditingId(null);
          }}
          className="px-4 py-2 bg-accent text-white text-sm font-medium rounded-md hover:bg-accent/90 transition-colors"
        >
          Add Project
        </button>
      </div>

      {error && <div role="alert" className="text-sm text-destructive bg-destructive/10 p-3 rounded-md mb-4">{error}</div>}

      {editing && (
        <div className="p-4 border border-gray-200 rounded-md bg-white mb-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveProject(editing);
            }}
            className="space-y-3"
          >
            <div>
              <label htmlFor="project-title" className="text-sm font-medium block mb-1 text-ink">Title *</label>
              <input
                id="project-title"
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                className="w-full px-3 py-2 text-ink border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-accent focus:border-accent"
                required
              />
            </div>
            <div>
              <label htmlFor="project-description" className="text-sm font-medium block mb-1 text-ink">Description</label>
              <textarea
                id="project-description"
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                className="w-full px-3 py-2 text-ink border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-accent focus:border-accent"
                rows={4}
                placeholder="Describe the project, the problem you solved, your contribution, the technologies used, and the outcome."
              />
            </div>
            <div>
              <label htmlFor="project-url" className="text-sm font-medium block mb-1 text-ink">URL</label>
              <input
                id="project-url"
                value={editing.url}
                onChange={(e) => setEditing({ ...editing, url: e.target.value })}
                className="w-full px-3 py-2 text-ink border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-accent focus:border-accent"
                placeholder="https://yourproject.example"
              />
            </div>

            <div className="flex gap-2">
              <button type="submit" disabled={loading} className="px-4 py-2 bg-accent text-white font-medium rounded-md hover:bg-accent/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
                {loading ? 'Saving…' : editingId ? 'Save Project' : 'Create Project'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setEditingId(null);
                }}
                className="px-4 py-2 bg-surface text-ink font-medium rounded-md hover:bg-gray-200 transition-colors"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {projects.length === 0 ? (
        <div className="p-5 border border-dashed border-gray-300 rounded-md text-muted text-sm">
          You haven&apos;t added any projects yet. Add a project to showcase your professional work.
        </div>
      ) : (
        <ul className="space-y-4">
          {projects.map((p) => (
            <li key={p.id} className="p-4 border border-gray-200 border-l-4 border-l-accent rounded-md bg-white">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-medium text-ink">{p.title}</h3>
                  {p.description && <p className="text-sm text-muted mt-1 line-clamp-2">{p.description}</p>}
                  {p.url && (
                    <a href={p.url} target="_blank" rel="noopener noreferrer" className="text-sm text-accent hover:underline">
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
                    className="px-3 py-1.5 bg-surface text-ink text-sm font-medium rounded-md hover:bg-gray-200 transition-colors"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(p.id!, p.title)}
                    className="px-3 py-1.5 border border-destructive/40 text-destructive text-sm font-medium rounded-md hover:bg-destructive/10 transition-colors"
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
