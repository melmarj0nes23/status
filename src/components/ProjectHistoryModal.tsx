import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Button, Eyebrow, Flag } from './ui';

export interface ModalProjectTarget {
  id: number;
  name: string;
  url: string;
  category: string;
  total_checks?: number;
  alive_checks?: number | null;
  dead_checks?: number | null;
  avg_latency_ms?: number | null;
}

interface ProjectCheckLog {
  id: number;
  is_alive: number;
  status_code: number | null;
  latency_ms: number | null;
  error_message: string | null;
  checked_at: string;
}

interface ProjectLogStats {
  total_checks: number;
  alive_checks: number | null;
  dead_checks: number | null;
  avg_latency_ms: number | null;
}

function stripProtocol(url: string): string {
  return url.replace(/^https?:\/\//, '');
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function ProjectHistoryModal({
  project,
  onClose,
}: {
  project: ModalProjectTarget | null;
  onClose: () => void;
}) {
  const [logs, setLogs] = useState<ProjectCheckLog[]>([]);
  const [stats, setStats] = useState<ProjectLogStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!project) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    let cancelled = false;
    async function loadProjectLogs() {
      try {
        setLoading(true);
        setError(null);
        const res = await fetch(`/api/projects/${project!.id}/history`);
        if (!res.ok) throw new Error(`Failed to load project logs (${res.status})`);
        const data = (await res.json()) as {
          logs: ProjectCheckLog[];
          stats?: ProjectLogStats | null;
        };
        if (!cancelled) {
          setLogs(data.logs ?? []);
          setStats(data.stats ?? null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not load check logs.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadProjectLogs();

    return () => {
      cancelled = true;
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [project, onClose]);

  if (!project) return null;

  const totalChecks = stats?.total_checks ?? project.total_checks ?? logs.length;
  const aliveChecks = stats?.alive_checks ?? project.alive_checks ?? 0;
  const deadChecks = stats?.dead_checks ?? project.dead_checks ?? 0;
  const avgLatencyMs = stats?.avg_latency_ms ?? project.avg_latency_ms ?? null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-history-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ed-ink/65 p-4 max-md:p-2"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col border-2 border-ed-ink bg-white">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-ed-ink bg-ed-paper-2 p-6 max-md:p-4">
          <div className="min-w-0">
            <Eyebrow tone="navy">{project.category}</Eyebrow>
            <h2
              id="project-history-modal-title"
              className="mt-1 font-serif-ed text-2xl font-bold text-ed-ink max-md:text-xl"
            >
              {project.name}
            </h2>
            <a
              href={project.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-block font-mono-ed text-xs text-ed-navy underline underline-offset-2 hover:text-ed-red break-all"
            >
              {stripProtocol(project.url)}
            </a>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label="Close historical checks popup"
          >
            <X size={16} aria-hidden="true" />
            <span className="max-sm:sr-only">Close</span>
          </Button>
        </div>

        {/* Summary Bar */}
        <dl className="grid grid-cols-4 divide-x divide-ed-rule border-b border-ed-rule bg-white px-6 py-3 max-md:grid-cols-2 max-md:divide-x-0 max-md:gap-2 max-md:px-4">
          <div className="pr-4">
            <dt className="font-mono-ed text-[10px] uppercase tracking-[0.12em] text-ed-ink-3">
              Total Checks
            </dt>
            <dd className="font-mono-ed text-base font-bold tabular-nums text-ed-ink">
              {totalChecks}
            </dd>
          </div>
          <div className="px-4 max-md:px-0">
            <dt className="font-mono-ed text-[10px] uppercase tracking-[0.12em] text-ed-ink-3">
              Uptime
            </dt>
            <dd className="font-mono-ed text-base font-bold tabular-nums text-ed-ink">
              {totalChecks > 0 ? `${((aliveChecks / totalChecks) * 100).toFixed(2)}%` : '—'}
            </dd>
          </div>
          <div className="px-4 max-md:px-0">
            <dt className="font-mono-ed text-[10px] uppercase tracking-[0.12em] text-ed-ink-3">
              Failed
            </dt>
            <dd className="font-mono-ed text-base font-bold tabular-nums text-ed-ink">
              {deadChecks}
            </dd>
          </div>
          <div className="pl-4 max-md:pl-0">
            <dt className="font-mono-ed text-[10px] uppercase tracking-[0.12em] text-ed-ink-3">
              Avg Latency
            </dt>
            <dd className="font-mono-ed text-base font-bold tabular-nums text-ed-ink">
              {avgLatencyMs != null ? `${avgLatencyMs} ms` : '—'}
            </dd>
          </div>
        </dl>

        {/* Modal Body: Historical Checks */}
        <div className="flex-1 overflow-y-auto p-6 max-md:p-4">
          {loading ? (
            <div className="py-12 text-center font-mono-ed text-xs uppercase tracking-[0.14em] text-ed-ink-3">
              Loading check history...
            </div>
          ) : error ? (
            <div className="border-l-4 border-ed-red bg-ed-paper-2 p-4 text-sm text-ed-red-ink">
              {error}
            </div>
          ) : logs.length === 0 ? (
            <div className="border border-dashed border-ed-rule py-12 text-center font-sans-ed text-sm text-ed-ink-3">
              No individual check logs recorded for this project yet.
            </div>
          ) : (
            <div className="overflow-x-auto border-y border-ed-ink">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-ed-ink bg-ed-paper-2 font-mono-ed text-[11px] font-medium uppercase tracking-[0.14em] text-ed-ink-3">
                    <th className="px-3 py-2.5">Checked At</th>
                    <th className="px-3 py-2.5 text-center">Status</th>
                    <th className="px-3 py-2.5 text-right">HTTP</th>
                    <th className="px-3 py-2.5 text-right">Latency</th>
                    <th className="px-3 py-2.5 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ed-rule bg-white">
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td className="px-3 py-2.5 font-mono-ed text-xs tabular-nums text-ed-ink-3 whitespace-nowrap">
                        {formatTimestamp(log.checked_at)}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <Flag tone={log.is_alive === 1 ? 'success' : 'red'}>
                          {log.is_alive === 1 ? 'Alive' : 'Dead'}
                        </Flag>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-ed text-xs tabular-nums text-ed-ink-2">
                        {log.status_code ?? '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-ed text-xs tabular-nums text-ed-ink-2 whitespace-nowrap">
                        {log.latency_ms != null ? `${log.latency_ms} ms` : '—'}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono-ed text-xs ${
                          log.error_message ? 'text-ed-red-ink' : 'text-ed-ink-3'
                        }`}
                      >
                        {log.error_message ?? 'OK'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
