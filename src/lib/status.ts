export const APP_STATUSES = [
  'in-development',
  'beta',
  'released',
  'planned',
  'exploring',
] as const;

export type AppStatus = (typeof APP_STATUSES)[number];

interface StatusMeta {
  label: string;
  badge: string;
  dot: string;
}

export const statusMeta: Record<AppStatus, StatusMeta> = {
  'in-development': {
    label: 'In development',
    badge: 'border-cyan-400/30 bg-cyan-400/10 text-cyan-200',
    dot: 'bg-cyan-300 animate-pulse',
  },
  beta: {
    label: 'Beta',
    badge: 'border-violet-400/30 bg-violet-400/10 text-violet-200',
    dot: 'bg-violet-300',
  },
  released: {
    label: 'Released',
    badge: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200',
    dot: 'bg-emerald-300',
  },
  planned: {
    label: 'Planned',
    badge: 'border-slate-400/30 bg-slate-400/10 text-slate-300',
    dot: 'bg-slate-400',
  },
  exploring: {
    label: 'Exploring',
    badge: 'border-fuchsia-400/30 bg-fuchsia-400/10 text-fuchsia-200',
    dot: 'bg-fuchsia-300',
  },
};
