export interface Account {
  id: string;
  email: string;
  name: string;
  plan: string;
}

export interface StoredFile {
  id: string;
  name: string;
  bytes: number;
  size: string;
  mime: string;
  folder: string;
  createdAt: string;
}

export interface FileList {
  files: StoredFile[];
  storage: { used: number; total: number; usedLabel: string; totalLabel: string };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    credentials: "include",
    headers: init?.body instanceof FormData ? undefined : { "Content-Type": "application/json" },
    ...init,
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? "İşlem tamamlanamadı. Tekrar deneyin.");
  return data;
}

export const api = {
  me: () => request<{ user: Account | null }>("/me"),
  register: (body: { name: string; email: string; password: string }) =>
    request<Account>("/auth/register", { method: "POST", body: JSON.stringify(body) }),
  login: (body: { email: string; password: string }) =>
    request<Account>("/auth/login", { method: "POST", body: JSON.stringify(body) }),
  logout: () => request<{ ok: boolean }>("/auth/logout", { method: "POST" }),
  files: () => request<FileList>("/files"),
  upload: async (file: File): Promise<StoredFile> => {
    if (window.ospdf) {
      const response = await fetch('/api/import', {method:'POST',headers:{'x-file-name':encodeURIComponent(file.name)},body:file});
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Dosya eklenemedi.');
      return result as StoredFile;
    }
    const form = new FormData();
    form.append("file", file);
    return request<StoredFile>("/files", { method: "POST", body: form });
  },
  remove: (id: string) => request<{ ok: boolean }>(`/files/${id}`, { method: "DELETE" }),
  createJob: (tool: string, fileIds: string[], options: Record<string, unknown>) =>
    request<{ id: string; status: string }>("/jobs", { method: "POST", body: JSON.stringify({ tool, fileIds, options }) }),
  job: (id: string) =>
    request<{ id: string; status: string; error: string | null; output: StoredFile | null }>(`/jobs/${id}`),
  move: (id: string, folder: string) =>
    request<{ ok: boolean }>(`/files/${id}`, { method: "PATCH", body: JSON.stringify({ folder }) }),
  activity: () => request<{ recent: { tool: string; at: string }[]; folders: { name: string; bytes: number }[] }>("/activity"),
  track: (tool: string) => request<{ ok: boolean }>("/activity", { method: "POST", body: JSON.stringify({ tool }) }),
  plans: () =>
    request<{ current: string; plans: { id: string; label: string; storage: number; maxFile: number; retentionHours: number }[] }>("/plans"),
  choosePlan: (plan: string) => request<{ plan: string }>("/plan", { method: "POST", body: JSON.stringify({ plan }) }),
  info: (id:string, password='') => request<DocumentInfo>(`/files/${id}/info`,{method:'POST',body:JSON.stringify({password})}),
  capabilities: () => request<{office:boolean;ocr:boolean;engine:string;dataDir:string}>('/capabilities'),
  jobs: () => request<{jobs:DesktopJob[]}>('/jobs'),
  desktopJob: (id:string) => request<DesktopJob>(`/jobs/${id}`),
  maintenance: () => request<MaintenanceReport>('/maintenance'),
  clean: (options: CleanupOptions) =>
    request<{ freedBytes: number; report: MaintenanceReport }>('/maintenance/clean', {
      method: 'POST',
      body: JSON.stringify(options),
    }),
  updates: (install: boolean) =>
    request<UpdateResult>('/updates', { method: 'POST', body: JSON.stringify({ install }) }),
};

export interface MaintenanceReport {
  tempBytes: number;
  cacheBytes: number;
  libraryBytes: number;
  filesCount: number;
  historyCount: number;
  recentCount: number;
  dataDir: string;
}
export interface CleanupOptions {
  temp?: boolean;
  cache?: boolean;
  history?: boolean;
  recent?: boolean;
  files?: boolean;
}
export interface UpdateStatus {
  engine: { current: string; latest: string | null; available: boolean; error: string | null };
  ocr: Record<string, { local: string | null; remote: string | null; available: boolean }>;
  ocrError: string | null;
  activeEngine: string | null;
}
export interface UpdateResult {
  installedEngine: string | null;
  installedOcr: string[];
  errors: string[];
  status: UpdateStatus;
}

export interface DocumentInfo {pages:number;sizes:number[][];metadata:Record<string,string>;fields:{name:string;value:string;page:number;type:string;choices?:string[];onValue?:string}[]}
export interface DesktopJob {id:string;tool:string;status:string;error:string|null;createdAt:string;outputs:StoredFile[];output?:StoredFile|null}
