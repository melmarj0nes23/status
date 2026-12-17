import { useState, type FormEvent } from 'react';
import { Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Button, Container, Eyebrow, Flag, Notice, SectionHeader } from '../components/ui';

export interface AdminProject {
  id: number;
  name: string;
  url: string;
  category: string;
  description: string;
  is_alive: number | null;
  status_code: number | null;
  latency_ms: number | null;
  last_checked_at: string | null;
}

const CATEGORIES = [
  'Core Portal',
  'Transparency',
  'Public Utility',
  'Community',
  'Organization',
  'Civic Tech',
  'Discovered',
];

function stripProtocol(url: string): string {
  return url.replace(/^https?:\/\//, '');
}

export function AdminPage({
  projects,
  isLocalhost,
  onProjectsChanged,
}: {
  projects: AdminProject[];
  isLocalhost: boolean;
  onProjectsChanged: () => Promise<void>;
}) {
  const [adminToken, setAdminToken] = useState<string>(
    () => sessionStorage.getItem('bg_admin_token') ?? ''
  );
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState('Civic Tech');
  const [description, setDescription] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const authHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (adminToken.trim()) {
      headers.Authorization = `Bearer ${adminToken.trim()}`;
    }
    return headers;
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setUrl('');
    setCategory('Civic Tech');
    setDescription('');
  };

  const handleTokenChange = (value: string) => {
    setAdminToken(value);
    if (value.trim()) {
      sessionStorage.setItem('bg_admin_token', value.trim());
    } else {
      sessionStorage.removeItem('bg_admin_token');
    }
  };

  const handleRefreshNow = async () => {
    try {
      setChecking(true);
      setFeedback(null);
      const res = await fetch('/api/check-now', {
        method: 'POST',
        headers: authHeaders(),
      });
      const body = (await res.json()) as {
        error?: string;
        batchResult?: { checked: number; alive: number; dead: number };
      };
      if (!res.ok) {
        throw new Error(body.error ?? `Refresh failed (${res.status})`);
      }
      await onProjectsChanged();
      const b = body.batchResult;
      setFeedback({
        type: 'success',
        message: b
          ? `Checked ${b.checked} projects (${b.alive} alive, ${b.dead} dead).`
          : 'Health check batch completed.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to run health check.',
      });
    } finally {
      setChecking(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      setFeedback(null);

      const endpoint = editingId ? `/api/admin/projects/${editingId}` : '/api/admin/projects';
      const method = editingId ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: authHeaders(),
        body: JSON.stringify({ name, url, category, description }),
      });

      const body = (await res.json()) as { error?: string; project?: AdminProject };
      if (!res.ok) {
        throw new Error(body.error ?? `Save failed (${res.status})`);
      }

      await onProjectsChanged();
      setFeedback({
        type: 'success',
        message: editingId
          ? `Updated "${body.project?.name ?? name}".`
          : `Added "${body.project?.name ?? name}" to directory.`,
      });
      resetForm();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not save project.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (project: AdminProject) => {
    setEditingId(project.id);
    setName(project.name);
    setUrl(project.url);
    setCategory(project.category || 'Civic Tech');
    setDescription(project.description || '');
    setFeedback(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (project: AdminProject) => {
    if (!window.confirm(`Delete "${project.name}" (${stripProtocol(project.url)})?`)) {
      return;
    }
    try {
      setDeletingId(project.id);
      setFeedback(null);
      const res = await fetch(`/api/admin/projects/${project.id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(body.error ?? `Delete failed (${res.status})`);
      }
      if (editingId === project.id) {
        resetForm();
      }
      await onProjectsChanged();
      setFeedback({
        type: 'success',
        message: `Deleted "${project.name}" from directory.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not delete project.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <>
      <section className="bg-ed-paper-2 border-b border-ed-ink text-ed-ink py-16 max-md:py-7">
        <Container>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <Eyebrow tone="navy">Directory Management</Eyebrow>
              <h1 className="mt-3 font-serif-ed font-bold text-[clamp(32px,5vw,56px)] leading-none tracking-[-0.02em] max-md:text-[26px]">
                Admin Console
              </h1>
              <p className="mt-4 max-w-2xl font-sans-ed text-lg leading-relaxed text-ed-ink-2 max-md:text-[15px] max-md:leading-snug">
                Trigger immediate health-check batches and add, edit, or remove projects in the
                BetterGov.ph status directory.
              </p>
            </div>

            <Button
              type="button"
              variant="solid"
              size="md"
              onClick={handleRefreshNow}
              disabled={checking}
            >
              <RefreshCw size={15} className={checking ? 'animate-spin' : ''} aria-hidden="true" />
              <span>{checking ? 'Running check...' : 'Refresh check batch'}</span>
            </Button>
          </div>
        </Container>
      </section>

      <section className="mt-12 max-md:mt-8">
        <Container>
          {!isLocalhost && (
            <Notice
              eyebrow="Production Authentication"
              title="Admin token required"
              className="mb-8"
            >
              <p className="mb-3">
                Enter your <code className="font-mono-ed text-xs">ADMIN_SECRET</code> token to
                authorize changes and manual refreshes in production.
              </p>
              <input
                type="password"
                value={adminToken}
                onChange={(e) => handleTokenChange(e.target.value)}
                placeholder="Paste ADMIN_SECRET token"
                aria-label="Admin token"
                className="h-11 w-full max-w-md border border-ed-ink bg-white px-3.5 font-mono-ed text-sm text-ed-ink placeholder:text-ed-ink-4"
              />
            </Notice>
          )}

          {feedback && (
            <div
              role="status"
              className={`mb-8 border-l-4 bg-ed-paper-2 p-4 font-sans-ed text-sm ${
                feedback.type === 'error'
                  ? 'border-ed-red text-ed-red-ink'
                  : 'border-ed-navy text-ed-ink'
              }`}
            >
              {feedback.message}
            </div>
          )}

          {/* Add / Edit Form */}
          <div className="mb-12 border border-ed-ink bg-white p-6 max-md:p-5">
            <SectionHeader
              title={editingId ? 'Edit Project' : 'Add Project'}
              meta={
                <span className="font-mono-ed text-[11px] uppercase tracking-[0.12em]">
                  {editingId ? `Editing ID #${editingId}` : 'New directory entry'}
                </span>
              }
            />

            <form onSubmit={handleSubmit} className="grid grid-cols-2 gap-5 max-md:grid-cols-1">
              <div>
                <label
                  htmlFor="admin-project-name"
                  className="block font-mono-ed text-[11px] font-medium uppercase tracking-[0.12em] text-ed-ink-3"
                >
                  Project Name
                </label>
                <input
                  id="admin-project-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Budget Portal"
                  className="mt-1.5 h-11 w-full border border-ed-rule-strong bg-white px-3.5 font-sans-ed text-sm text-ed-ink focus:border-ed-navy"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-project-url"
                  className="block font-mono-ed text-[11px] font-medium uppercase tracking-[0.12em] text-ed-ink-3"
                >
                  Project URL
                </label>
                <input
                  id="admin-project-url"
                  type="url"
                  required
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://budget.bettergov.ph"
                  className="mt-1.5 h-11 w-full border border-ed-rule-strong bg-white px-3.5 font-mono-ed text-sm text-ed-ink focus:border-ed-navy"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-project-category"
                  className="block font-mono-ed text-[11px] font-medium uppercase tracking-[0.12em] text-ed-ink-3"
                >
                  Category
                </label>
                <select
                  id="admin-project-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1.5 h-11 w-full border border-ed-rule-strong bg-white px-3.5 font-sans-ed text-sm text-ed-ink focus:border-ed-navy"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="admin-project-desc"
                  className="block font-mono-ed text-[11px] font-medium uppercase tracking-[0.12em] text-ed-ink-3"
                >
                  Description
                </label>
                <input
                  id="admin-project-desc"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short description of what this project does"
                  className="mt-1.5 h-11 w-full border border-ed-rule-strong bg-white px-3.5 font-sans-ed text-sm text-ed-ink focus:border-ed-navy"
                />
              </div>

              <div className="col-span-full flex flex-wrap items-center gap-3 pt-1">
                <Button type="submit" variant="solid" size="md" disabled={submitting}>
                  <Plus size={15} aria-hidden="true" />
                  <span>
                    {submitting
                      ? 'Saving...'
                      : editingId
                        ? 'Save Changes'
                        : 'Add Project'}
                  </span>
                </Button>

                {editingId && (
                  <Button type="button" variant="ghost" size="md" onClick={resetForm}>
                    Cancel Edit
                  </Button>
                )}
              </div>
            </form>
          </div>

          {/* Manage Existing Projects */}
          <SectionHeader
            title="Manage Projects"
            meta={
              <span className="font-mono-ed text-[11px] uppercase tracking-[0.12em]">
                {projects.length} total entries
              </span>
            }
          />

          {/* Mobile Stacked List */}
          <div className="md:hidden divide-y divide-ed-rule border-y border-ed-ink bg-white">
            {projects.map((project) => (
              <article key={project.id} className="py-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-serif-ed text-base font-semibold text-ed-ink">
                      {project.name}
                    </div>
                    <div className="font-mono-ed text-[11px] text-ed-ink-3 break-all">
                      {stripProtocol(project.url)}
                    </div>
                  </div>
                  <Flag tone={project.is_alive === 1 ? 'success' : project.is_alive === 0 ? 'red' : 'default'}>
                    {project.is_alive === 1 ? 'Alive' : project.is_alive === 0 ? 'Dead' : 'Pending'}
                  </Flag>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleEdit(project)}
                  >
                    <Pencil size={13} aria-hidden="true" />
                    <span>Edit</span>
                  </Button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(project)}
                    disabled={deletingId === project.id}
                    className="inline-flex h-9 items-center gap-1.5 border border-ed-red px-3 font-sans-ed text-xs font-medium text-ed-red transition-colors hover:bg-ed-red hover:text-white cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 size={13} aria-hidden="true" />
                    <span>{deletingId === project.id ? 'Deleting...' : 'Delete'}</span>
                  </button>
                </div>
              </article>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto border-y border-ed-ink">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-ed-ink bg-ed-paper-2 font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-ink-3">
                  <th className="px-4 py-3.5">Project</th>
                  <th className="px-4 py-3.5">URL</th>
                  <th className="px-4 py-3.5 text-center">Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ed-rule bg-white">
                {projects.map((project) => (
                  <tr key={project.id} className="transition-colors hover:bg-ed-paper-2/60">
                    <td className="px-4 py-3.5 align-middle">
                      <div className="font-serif-ed text-base font-semibold text-ed-ink">
                        {project.name}
                      </div>
                      <div className="mt-0.5 font-mono-ed text-[10px] uppercase tracking-[0.12em] text-ed-ink-3">
                        {project.category}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-middle font-mono-ed text-xs text-ed-ink-2">
                      {stripProtocol(project.url)}
                    </td>
                    <td className="px-4 py-3.5 align-middle text-center">
                      <Flag tone={project.is_alive === 1 ? 'success' : project.is_alive === 0 ? 'red' : 'default'}>
                        {project.is_alive === 1 ? 'Alive' : project.is_alive === 0 ? 'Dead' : 'Pending'}
                      </Flag>
                    </td>
                    <td className="px-4 py-3.5 align-middle text-right">
                      <div className="inline-flex items-center gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleEdit(project)}
                        >
                          <Pencil size={13} aria-hidden="true" />
                          <span>Edit</span>
                        </Button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(project)}
                          disabled={deletingId === project.id}
                          className="inline-flex h-9 items-center gap-1.5 border border-ed-red px-3 font-sans-ed text-xs font-medium text-ed-red transition-colors hover:bg-ed-red hover:text-white cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 size={13} aria-hidden="true" />
                          <span>{deletingId === project.id ? 'Deleting...' : 'Delete'}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Container>
      </section>
    </>
  );
}
