"use client";
import { useEffect, useState } from 'react';
import Protected from '@/components/Protected';
import { getJobs, createJobAdmin, updateJobAdmin, deleteJobAdmin } from '@/lib/api';
import type { Job } from '@/lib/types';

export default function AdminPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ title: '', description: '', clientName: '', source: '' });

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const { jobs } = await getJobs(1, 50);
        if (mounted) setJobs(jobs);
      } catch (err) {
        if (mounted) setError(err instanceof Error ? err.message : 'Failed to load jobs');
      }
    })();
    return () => { mounted = false; };
  }, []);

  const emptyForm = () => ({ title: '', description: '', clientName: '', source: '' });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.description.trim() || !form.clientName.trim() || !form.source.trim()) {
      setError('All fields are required.');
      return;
    }
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      if (editingId) {
        await updateJobAdmin(editingId, form);
        setSuccess('Job updated successfully.');
      } else {
        await createJobAdmin(form);
        setSuccess('Job created successfully.');
      }
      const { jobs } = await getJobs(1, 50);
      setJobs(jobs);
      setForm(emptyForm());
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save job');
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (job: Job) => {
    setEditingId(job.id);
    setForm({ title: job.title, description: job.description, clientName: job.clientName, source: job.source });
    setError(null);
    setSuccess(null);
  };

  const handleDelete = async (job: Job) => {
    const ok = confirm(`Delete job "${job.title}"? This action cannot be undone.`);
    if (!ok) return;
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      await deleteJobAdmin(job.id);
      setJobs((prev) => prev.filter((j) => j.id !== job.id));
      setSuccess('Job deleted successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete job');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Protected adminOnly>
      <main className="p-8">
        <header className="mb-6">
          <h1 className="text-2xl font-bold">Admin — Job Management</h1>
          <p className="text-sm text-gray-600 mt-1">Create, edit, and delete job postings.</p>
        </header>

        {error && (
          <div className="mt-3 text-sm text-red-700 bg-red-50 p-2 rounded-lg">{error}</div>
        )}
        {success && (
          <div className="mt-3 text-sm text-green-700 bg-green-50 p-2 rounded-lg">{success}</div>
        )}

        <section className="mt-6">
          <h2 className="text-lg font-semibold mb-3">{editingId ? 'Edit Job' : 'Create Job'}</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="text-sm block mb-1">Title *</label>
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg"
                required
              />
            </div>
            <div>
              <label className="text-sm block mb-1">Description *</label>
              <textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg"
                rows={4}
                required
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-sm block mb-1">Client Name *</label>
                <input
                  value={form.clientName}
                  onChange={(e) => setForm({ ...form, clientName: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg"
                  required
                />
              </div>
              <div>
                <label className="text-sm block mb-1">Source *</label>
                <input
                  value={form.source}
                  onChange={(e) => setForm({ ...form, source: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg"
                  required
                />
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 bg-green-600 text-white rounded-lg disabled:opacity-50"
              >
                {loading ? 'Saving…' : editingId ? 'Update Job' : 'Create Job'}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setForm(emptyForm());
                    setError(null);
                    setSuccess(null);
                  }}
                  className="px-4 py-2 bg-gray-100 rounded-lg"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>

        <section className="mt-8">
          <h2 className="text-lg font-semibold mb-3">Jobs ({jobs.length})</h2>
          {jobs.length === 0 ? (
            <div className="p-4 border border-dashed border-gray-300 rounded-lg text-gray-500 text-sm">
              No jobs available.
            </div>
          ) : (
            <ul className="space-y-3">
              {jobs.map((job) => (
                <li key={job.id} className="p-4 border rounded-lg">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-medium">{job.title}</h3>
                      <p className="text-sm text-gray-500 mt-0.5">{job.clientName} — {job.source}</p>
                      <p className="text-sm text-gray-600 mt-1 line-clamp-2">{job.description}</p>
                    </div>
                    <div className="flex gap-2 ml-4 shrink-0">
                      <button
                        onClick={() => handleEdit(job)}
                        className="px-3 py-1.5 bg-gray-100 rounded-lg"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDelete(job)}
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
      </main>
    </Protected>
  );
}
