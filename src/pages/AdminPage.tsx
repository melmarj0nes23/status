import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Lock, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Button, Container, Eyebrow, Flag, SectionHeader } from '../components/ui';
import { cn } from '../lib/cn';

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
  'Public API',
  'BetterLGU',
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
  const [unlocked, setUnlocked] = useState<boolean>(isLocalhost);
  const [verifying, setVerifying] = useState<boolean>(false);
  const [adminTab, setAdminTab] = useState<'projects' | 'apis' | 'betterlgu'>('projects');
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

  useEffect(() => {
    if (isLocalhost) {
      setUnlocked(true);
      return;
    }
    const saved = sessionStorage.getItem('bg_admin_token');
    if (!saved) {
      setUnlocked(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch('/api/admin/verify', {
          method: 'POST',
          headers: { Authorization: `Bearer ${saved}` },
        });
        if (!cancelled) {
          if (res.ok) {
            setUnlocked(true);
          } else {
            sessionStorage.removeItem('bg_admin_token');
            setAdminToken('');
            setUnlocked(false);
          }
        }
      } catch {
        if (!cancelled) setUnlocked(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isLocalhost]);

  const authHeaders = (tokenOverride?: string): Record<string, string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const token = (tokenOverride ?? adminToken).trim();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  };

  const handleUnlock = async (e: FormEvent) => {
    e.preventDefault();
    const token = adminToken.trim();
    if (!token) {
      setFeedback({ type: 'error', message: 'Please enter your ADMIN_SECRET token.' });
      return;
    }
    try {
      setVerifying(true);
      setFeedback(null);
      const res = await fetch('/api/admin/verify', {
        method: 'POST',
        headers: authHeaders(token),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(body.error ?? `Verification failed (${res.status})`);
      }
      sessionStorage.setItem('bg_admin_token', token);
      setUnlocked(true);
    } catch (err) {
      sessionStorage.removeItem('bg_admin_token');
      setUnlocked(false);
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Invalid admin token.',
      });
    } finally {
      setVerifying(false);
    }
  };

  const handleLock = () => {
    sessionStorage.removeItem('bg_admin_token');
    setAdminToken('');
    setUnlocked(false);
    resetForm();
    setFeedback(null);
  };

  const handleAuthFailure = (status: number) => {
    if (status === 401 || status === 403) {
      sessionStorage.removeItem('bg_admin_token');
      setUnlocked(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setUrl('');
    setCategory(
      adminTab === 'apis' ? 'Public API' : adminTab === 'betterlgu' ? 'BetterLGU' : 'Civic Tech'
    );
    setDescription('');
  };

  const projectItems = useMemo(
    () => projects.filter((p) => p.category !== 'Public API' && p.category !== 'BetterLGU'),
    [projects]
  );
  const apiItems = useMemo(
    () => projects.filter((p) => p.category === 'Public API'),
    [projects]
  );
  const lguItems = useMemo(
    () => projects.filter((p) => p.category === 'BetterLGU'),
    [projects]
  );
  const visibleItems =
    adminTab === 'apis' ? apiItems : adminTab === 'betterlgu' ? lguItems : projectItems;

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
        handleAuthFailure(res.status);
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
        handleAuthFailure(res.status);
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
        handleAuthFailure(res.status);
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

            {unlocked && (
              <div className="flex flex-wrap items-center gap-3">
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
                {!isLocalhost && (
                  <Button type="button" variant="ghost" size="md" onClick={handleLock}>
                    <Lock size={15} aria-hidden="true" />
                    <span>Lock</span>
                  </Button>
                )}
              </div>
            )}
          </div>
        </Container>
      </section>

      <section className="mt-12 max-md:mt-8">
        <Container>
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

          {!unlocked ? (
            <div className="mx-auto max-w-lg border border-ed-ink bg-white p-8 max-md:p-6">
              <Eyebrow tone="navy">Restricted Access</Eyebrow>
              <h2 className="mt-2 font-serif-ed text-2xl font-semibold text-ed-ink">
                Unlock Admin Console
              </h2>
              <p className="mt-2 font-sans-ed text-sm leading-relaxed text-ed-ink-2">
                Enter your <code className="font-mono-ed text-xs">ADMIN_SECRET</code> token to
                manage projects and trigger manual health checks.
              </p>

              <form onSubmit={handleUnlock} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="admin-secret-input"
                    className="block font-mono-ed text-[11px] font-medium uppercase tracking-[0.12em] text-ed-ink-3"
                  >
                    Admin Token
                  </label>
                  <input
                    id="admin-secret-input"
                    type="password"
                    required
                    value={adminToken}
                    onChange={(e) => setAdminToken(e.target.value)}
                    placeholder="Paste ADMIN_SECRET"
                    className="mt-1.5 h-11 w-full border border-ed-ink bg-white px-3.5 font-mono-ed text-sm text-ed-ink placeholder:text-ed-ink-4"
                  />
                </div>
                <Button type="submit" variant="solid" size="md" disabled={verifying}>
                  <Lock size={15} aria-hidden="true" />
                  <span>{verifying ? 'Verifying...' : 'Unlock Console'}</span>
                </Button>
              </form>
            </div>
          ) : (
            <>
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

              {/* Manage Existing Projects, APIs & BetterLGU */}
              <SectionHeader
                title={
                  adminTab === 'apis'
                    ? 'Manage Public APIs'
                    : adminTab === 'betterlgu'
                      ? 'Manage BetterLGU Portals'
                      : 'Manage Projects'
                }
                meta={
                  <div
                    className="flex flex-nowrap items-stretch border border-ed-ink max-w-full overflow-x-auto"
                    role="group"
                    aria-label="Admin directory tabs"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setAdminTab('projects');
                        if (!editingId) setCategory('Civic Tech');
                      }}
                      className={cn(
                        'whitespace-nowrap shrink-0 h-9 px-3.5 font-mono-ed text-[11px] uppercase tracking-[0.12em] cursor-pointer transition-colors text-center',
                        adminTab === 'projects'
                          ? 'bg-ed-navy text-white'
                          : 'bg-white text-ed-ink-2 hover:bg-ed-navy-tint hover:text-ed-navy'
                      )}
                    >
                      Projects ({projectItems.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAdminTab('apis');
                        if (!editingId) setCategory('Public API');
                      }}
                      className={cn(
                        'whitespace-nowrap shrink-0 h-9 px-3.5 font-mono-ed text-[11px] uppercase tracking-[0.12em] cursor-pointer transition-colors text-center',
                        adminTab === 'apis'
                          ? 'bg-ed-navy text-white'
                          : 'bg-white text-ed-ink-2 hover:bg-ed-navy-tint hover:text-ed-navy'
                      )}
                    >
                      Public APIs ({apiItems.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAdminTab('betterlgu');
                        if (!editingId) setCategory('BetterLGU');
                      }}
                      className={cn(
                        'whitespace-nowrap shrink-0 h-9 px-3.5 font-mono-ed text-[11px] uppercase tracking-[0.12em] cursor-pointer transition-colors text-center',
                        adminTab === 'betterlgu'
                          ? 'bg-ed-navy text-white'
                          : 'bg-white text-ed-ink-2 hover:bg-ed-navy-tint hover:text-ed-navy'
                      )}
                    >
                      BetterLGU ({lguItems.length})
                    </button>
                  </div>
                }
              />

              {/* Mobile Stacked List */}
              <div className="md:hidden divide-y divide-ed-rule border-y border-ed-ink bg-white">
                {visibleItems.map((project) => (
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
                      <th className="px-4 py-3.5">Category</th>
                      <th className="px-4 py-3.5">URL</th>
                      <th className="px-4 py-3.5 text-center">Status</th>
                      <th className="px-4 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ed-rule bg-white">
                    {visibleItems.map((project) => (
                      <tr key={project.id} className="transition-colors hover:bg-ed-paper-2/60">
                        <td className="px-4 py-3.5 align-middle">
                          <div className="font-serif-ed text-base font-semibold text-ed-ink">
                            {project.name}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 align-middle font-mono-ed text-[11px] uppercase tracking-[0.12em] text-ed-ink-3 whitespace-nowrap">
                          {project.category}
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
            </>
          )}
        </Container>
      </section>
    </>
  );
}
