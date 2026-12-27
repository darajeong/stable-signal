/**
 * 내 경험을 계정에 저장할 때 무엇을 보내고, 두 기기에서 고친 것을 어떻게 합칠지 (backend/app/my_career.py).
 * - 보내는 것: 내 프로젝트, 내 프로필, 올린 자료의 이름과 종류, 경력기술서
 * - 보내지 않는 것: 자료의 본문과 원본 파일, 생년월일·성별·연봉·전화번호. 이 기기에만 둔다
 * - 합치기: 마지막으로 맞춘 때의 표시(base)와 견줘 바꾼 쪽을 따른다. 그래서 한쪽에서 지운 것이 되살아나거나, 빈 기기가 덮어쓰지 않는다.
 *   둘 다 바꿨으면 프로젝트는 나중에 고친 것을, 나머지는 지금 쓰는 기기의 것을 따른다
 */
import type { CareerDocument, CareerProfile, Project } from "@/types";
import type { SheetPlan } from "@/features/career-sheet";
import type { FactKey } from "@/features/profile-facts";
import { findDuplicate } from "@/features/ingest";
import { emptyProfile } from "@/lib/my-workspace";
import { hashString } from "@/lib/utils";
import type { UserData } from "@/stores/data";

export interface CareerBox { projects: Project[]; documents: CareerDocument[]; profile: Partial<CareerProfile>; sheets: Record<string, SheetPlan>; filled: FactKey[] }
/** 칸마다 내용의 표시. 내용을 두 벌 두지 않고도 어느 쪽이 바꿨는지 안다 */
export type Marks = Record<string, string>;

/** 프로필의 칸마다 보낼지. 칸을 새로 만들면 여기에 적어야 한다(빠뜨리면 타입 오류) */
const SHARE: Record<keyof CareerProfile, boolean> = {
  userId: false, birthYear: false, birthDate: false, birthTime: false, resumeBirth: false, gender: false, phone: false, desiredSalary: false, currentSalary: false,
  name: true, status: true, segment: true, totalYears: true, currentCompany: true, currentRole: true, desiredRoles: true, industries: true, locations: true,
  companySize: true, workStyle: true, moveTiming: true, moveReason: true, mustHaves: true, interestCompanies: true, skills: true, certificates: true, languages: true,
  awards: true, education: true, learned: true, strengths: true, work: true, activities: true, skillGroups: true, culture: true, values: true, headline: true,
};
const FIELDS = (Object.keys(SHARE) as (keyof CareerProfile)[]).filter((key) => SHARE[key]);
const DOC = ["id", "userId", "name", "kind", "size", "mime", "uploadedAt", "status", "inUse", "simulated", "url", "title", "pages", "more", "readAt", "format", "kindByMe"] as const satisfies (keyof CareerDocument)[];

const blank = (value: unknown) => value === undefined || value === null || value === "" || value === 0 || (Array.isArray(value) && !value.length);
const only = <T extends object>(from: T, keys: readonly (keyof T)[]) => Object.fromEntries(keys.flatMap((key) => (from[key] === undefined ? [] : [[key, from[key]]])));
/** 아직 읽는 중인 자료는 다 읽은 뒤에 보낸다 */
const settled = (doc: CareerDocument) => doc.status !== "분석 중" && !doc.simulated;

export function boxOf(d: Pick<UserData, "projects" | "documents" | "profile" | "careerSheets" | "filledFacts">): CareerBox {
  return {
    projects: d.projects,
    documents: d.documents.filter(settled).map((doc) => only(doc, DOC) as unknown as CareerDocument),
    profile: Object.fromEntries(Object.entries(only(d.profile, FIELDS)).filter(([, value]) => !blank(value))),
    sheets: d.careerSheets ?? {},
    // 생년월일과 성별을 채웠다는 표시도 보내지 않는다. 다른 기기에는 그 값이 없다
    filled: (d.filledFacts ?? []).filter((key) => SHARE[key]).sort(),
  };
}

type Part = Project | CareerDocument | SheetPlan | unknown;
function partsOf(box: CareerBox): Map<string, Part> {
  return new Map<string, Part>([
    ...box.projects.map((x) => [`p:${x.id}`, x] as const), ...box.documents.map((x) => [`d:${x.id}`, x] as const),
    ...Object.entries(box.profile).map(([key, x]) => [`f:${key}`, x] as const), ...Object.entries(box.sheets).map(([key, x]) => [`s:${key}`, x] as const),
  ]);
}
const markOf = (value: unknown) => { const text = JSON.stringify(value); return `${hashString(text).toString(36)}.${text.length}`; };
export const marksOf = (box: CareerBox): Marks => ({ ...Object.fromEntries([...partsOf(box)].map(([key, x]) => [key, markOf(x)])), ...(box.filled.length && { filled: box.filled.join() }) });
export const sameMarks = (a: Marks, b: Marks) => { const keys = Object.keys(a); return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]); };

const nameKey = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
/**
 * 두 기기를 처음 합칠 때, 같은 이력서를 양쪽에 올렸으면 모두 두 개씩 생긴다.
 * 같은 자료는 하나로 묶고, 이름이 같은 프로젝트는 이 기기의 것을 숨긴다(지우지 않는다).
 */
function pairUp(mine: CareerBox, theirs: CareerBox) {
  const ids = new Set([...theirs.projects, ...theirs.documents].map((x) => x.id)), names = new Set(theirs.projects.map((p) => nameKey(p.name)).filter(Boolean));
  const moved = new Map(mine.documents.flatMap((doc) => { const twin = ids.has(doc.id) ? undefined : findDuplicate(theirs.documents, doc.name, doc.size); return twin ? [[doc.id, twin.id] as const] : []; }));
  let hidden = 0;
  const projects = mine.projects.map((p) => {
    if (ids.has(p.id)) return p;
    const evidence = p.evidence.some((id) => moved.has(id)) ? [...new Set(p.evidence.map((id) => moved.get(id) ?? id))] : p.evidence, twin = !p.archived && names.has(nameKey(p.name));
    if (twin) hidden++;
    return twin || evidence !== p.evidence ? { ...p, evidence, archived: twin || p.archived } : p;
  });
  return { box: { ...mine, projects, documents: mine.documents.filter((doc) => !moved.has(doc.id)) }, moved, hidden };
}

export interface Merged { box: CareerBox; /** 이 기기의 자료 id → 계정에 있던 같은 자료의 id */ moved: Map<string, string>; /** 이름이 같아서 숨긴 프로젝트 수 */ hidden: number }
/** base가 없으면 이 기기를 처음 잇는 것이다. 그때는 양쪽 것을 모두 남기고, 같은 칸은 계정에 있던 것을 따른다 */
export function mergeBoxes(local: CareerBox, theirs: CareerBox, base: Marks | null): Merged {
  const { box: mine, moved, hidden } = base ? { box: local, moved: new Map<string, string>(), hidden: 0 } : pairUp(local, theirs);
  const a = partsOf(mine), b = partsOf(theirs);
  const out = new Map<string, Part>();
  for (const key of new Set([...a.keys(), ...b.keys()])) {
    const l = a.get(key), r = b.get(key), lm = a.has(key) ? markOf(l) : undefined, rm = b.has(key) ? markOf(r) : undefined, was = base?.[key];
    const newer = () => (key.startsWith("p:") ? ((r as Project).updatedAt > (l as Project).updatedAt ? r : l) : base ? l : r);
    const kept = lm === rm || rm === was ? l : lm === was ? r : l === undefined ? r : r === undefined ? l : newer(); // 한쪽은 지우고 한쪽은 고쳤으면 고친 것을 남긴다
    if (kept !== undefined) out.set(key, kept);
  }
  const under = <T>(kind: string) => [...out].flatMap(([key, x]) => (key.startsWith(kind) ? [[key.slice(2), x as T] as const] : []));
  return {
    box: {
      projects: under<Project>("p:").map(([, x]) => x), documents: under<CareerDocument>("d:").map(([, x]) => x),
      profile: Object.fromEntries(under("f:")), sheets: Object.fromEntries(under<SheetPlan>("s:")),
      filled: [...new Set([...mine.filled, ...theirs.filled])].sort(),
    }, moved, hidden,
  };
}

/** 합친 것을 이 기기의 자료에 넣는다. 이 기기에만 두는 것(본문, 생년월일 등)은 그대로 둔다 */
export function putBox(d: Pick<UserData, "projects" | "documents" | "profile" | "careerSheets" | "filledFacts" | "userId">, { box, moved }: Pick<Merged, "box" | "moved">): Partial<UserData> {
  const here = new Map(d.documents.map((doc) => [doc.id, doc])), back = new Map([...moved].map(([mine, theirs]) => [theirs, mine]));
  const none = emptyProfile(d.userId);
  const profile = Object.fromEntries(FIELDS.filter((key) => key !== "name" || box.profile.name).map((key) => [key, box.profile[key] ?? none[key]]));
  return {
    projects: box.projects,
    documents: [
      ...d.documents.filter((doc) => !settled(doc)),
      ...box.documents.map((doc) => {
        const twin = here.get(back.get(doc.id) ?? ""), mine = here.get(doc.id) ?? (twin?.url ? undefined : twin); // 링크는 한 기기만 다시 읽는다. 둘이 읽으면 프로젝트가 두 개씩 생긴다
        return mine ? { ...(only(mine, (Object.keys(mine) as (keyof CareerDocument)[]).filter((key) => !(DOC as readonly string[]).includes(key))) as Partial<CareerDocument>), ...doc } : { ...doc, away: true };
      }),
    ],
    profile: { ...d.profile, ...profile },
    careerSheets: box.sheets,
    filledFacts: [...new Set([...(d.filledFacts ?? []), ...box.filled])],
  };
}
