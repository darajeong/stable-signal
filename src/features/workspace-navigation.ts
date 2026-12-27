import type { UserData } from "@/stores/data";
import { COMPANIES } from "@/mocks/companies";
import { JOBS } from "@/mocks/jobs";
import { crumbs } from "@/lib/nav";

export interface WorkspaceLocation { href: string; label: string }

export function workspaceLocation(path: string, query: URLSearchParams, data: UserData): WorkspaceLocation | undefined {
  const savedQuery = new URLSearchParams();
  for (const key of ["job", "company", "id", "doc", "app", "tab", "mode", "stage", "view", "focus", "review", "from", "event", "session"]) {
    const value = query.get(key);
    if (value) savedQuery.set(key, value);
  }
  const app = data.applications.find((item) => path === `/applications/${item.id}` || savedQuery.get("app") === item.id);
  const job = JOBS.find((item) => path === `/jobs/${item.id}` || item.id === (app?.jobId ?? savedQuery.get("job")));
  const company = COMPANIES.find((item) => item.id === (path.match(/^\/companies\/([^/]+)/)?.[1] ?? job?.companyId ?? savedQuery.get("company")));
  const page = crumbs(path).at(-1);
  if (!page || path === "/jobs/analyze" && !job) return undefined;
  if (job && path.startsWith("/jobs/")) savedQuery.set("instant", "1");
  const suffix = savedQuery.toString();
  return { href: path + (suffix ? `?${suffix}` : ""), label: [...new Set([company?.name, job?.title, page].filter(Boolean))].join(" · ") };
}

export function rememberLocation(recent: WorkspaceLocation[], entry: WorkspaceLocation) {
  const identity = (href: string) => {
    const [path, search] = href.split("?");
    const params = new URLSearchParams(search);
    return [path, ...["job", "company", "id", "doc", "app"].map((key) => params.get(key))].join("|");
  };
  return [entry, ...recent.filter((item) => identity(item.href) !== identity(entry.href))].slice(0, 12);
}

export function workspaceFavorites(data: UserData): WorkspaceLocation[] {
  return [
    ...data.favoriteJobs.flatMap((id) => {
      const posting = JOBS.find((job) => job.id === id);
      const company = COMPANIES.find((item) => item.id === posting?.companyId);
      return posting && company ? [{ href: `/jobs/${id}?instant=1`, label: `${company.name} · ${posting.title}` }] : [];
    }),
    ...data.favoriteCompanies.flatMap((id) => {
      const name = COMPANIES.find((item) => item.id === id)?.name ?? data.companyNames?.[id];
      return name ? [{ href: `/companies/${id}`, label: name }] : [];
    }),
    ...data.applications.filter((item) => item.starred).map((app) => {
      const posting = JOBS.find((job) => job.id === app.jobId);
      const company = COMPANIES.find((item) => item.id === app.companyId);
      return { href: `/applications/${app.id}`, label: `지원 건 · ${company?.name ?? ""} · ${posting?.title ?? ""}` };
    }),
  ];
}
