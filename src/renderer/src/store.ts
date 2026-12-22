import { useSyncExternalStore } from "react";
import { createTree } from "../../core/edit.ts";
import { fileName, decodeGedcom, fromGedcom } from "../../core/gedcom.ts";
import { unpack } from "../../core/pack.ts";
import { sampleTree } from "../../core/sample.ts";
import type { ClanEvent, Person, Tree } from "../../core/types.ts";
import type {
  Bridge,
  OpenedFile,
  Settings,
  Summary,
  UpdateState,
  ViewOptions,
} from "../../shared/api.ts";

declare global {
  interface Window {
    api: Bridge;
  }
}
export const { api } = window;

export type Tab =
  "tree" | "people" | "calendar" | "kinship" | "stats" | "chronicle" | "export";

/** Người mới được gắn với ai trong phả, và là gì của người đó. */
export interface Link {
  to: string;
  as: "father" | "mother" | "spouse" | "child" | "sibling";
}

export type Dialog =
  | { kind: "person"; person?: Person; link?: Link; gender?: "M" | "F" }
  | { kind: "event"; event?: ClanEvent }
  | { kind: "search" }
  | { kind: "settings" };

/** Câu hỏi ngắn, nằm trên hộp thoại đang mở để không làm mất biểu mẫu bên dưới. */
export type Prompt =
  | {
      kind: "ask";
      title: string;
      text?: string;
      choices: { label: string; value: string; look?: "primary" | "danger" }[];
      done: (value: string | null) => void;
    }
  | {
      kind: "input";
      title: string;
      label: string;
      value: string;
      action: string;
      done: (value: string | null) => void;
    };

export interface Toast {
  id: number;
  text: string;
  tone?: "error" | "busy";
  actions?: { label: string; run: () => void }[];
}

export interface State {
  settings: Settings;
  version: string;
  library: Summary[];
  update: UpdateState;
  /** Lý do lần chép ra thư mục sao lưu gần nhất bị hỏng. */
  copyError: string;
  tree: Tree | null;
  past: Tree[];
  future: Tree[];
  saving: "" | "saving" | "saved";
  tab: Tab;
  selected: string | null;
  /** Yêu cầu phả đồ đưa một người vào giữa màn hình; `n` đổi mỗi lần gọi. */
  focus: { id: string; n: number } | null;
  root: string | null;
  ancestors: boolean;
  collapsed: ReadonlySet<string>;
  kin: { a?: string; b?: string };
  peopleFilter: string;
  dialog: Dialog | null;
  prompt: Prompt | null;
  /** Các hộp thoại đang mở, cái sau cùng nằm trên. */
  modals: HTMLElement[];
  toasts: Toast[];
}

let state = {} as State;
const listeners = new Set<() => void>();

export const getState = () => state;
export function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}
export function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => select(state),
  );
}
/** Phả đang mở; chỉ gọi trong các màn hình đã có phả. */
export const useTree = () => useStore((s) => s.tree!);

const NO_TREE = {
  tree: null,
  past: [],
  future: [],
  saving: "",
  tab: "tree",
  selected: null,
  focus: null,
  root: null,
  ancestors: false,
  collapsed: new Set<string>(),
  kin: {},
  peopleFilter: "",
} satisfies Partial<State>;

export async function boot() {
  const { file, updatedFrom, ...start } = await api.start();
  set({
    ...start,
    ...NO_TREE,
    copyError: "",
    dialog: null,
    prompt: null,
    modals: [],
    toasts: [],
  });
  api.on("update", (update) => set({ update }));
  api.on("file", (opened) => void receive(opened));
  api.on("calendar", async (id) => {
    if (state.tree?.id !== id) await openTree(id);
    set({ tab: "calendar", dialog: null });
  });
  void copyOut();
  setInterval(() => void copyOut(), 3_600_000);
  if (updatedFrom) toast(`Đã cập nhật lên bản ${start.version}.`);
  if (file) await receive(file);
  else if (start.library.some((x) => x.id === start.settings.lastTree))
    await openTree(start.settings.lastTree);
}

// ---------- Thông báo ----------

let toastId = 0;
export function toast(text: string, more: Omit<Toast, "id" | "text"> = {}) {
  const id = ++toastId;
  set({ toasts: [...state.toasts.slice(-2), { id, text, ...more }] });
  const stay = more.tone === "busy" || more.tone === "error";
  if (!stay) setTimeout(() => dismiss(id), more.actions ? 9000 : 4500);
  return id;
}
export const dismiss = (id: number) =>
  set({ toasts: state.toasts.filter((t) => t.id !== id) });

/** Chạy một việc có thể lỗi; lỗi thì báo cho người dùng và trả về undefined. */
export async function attempt<T>(
  job: () => Promise<T>,
  busy?: string,
): Promise<T | undefined> {
  const id = busy ? toast(busy, { tone: "busy" }) : 0;
  try {
    return await job();
  } catch (error) {
    toast(error instanceof Error ? error.message : String(error), {
      tone: "error",
    });
    return undefined;
  } finally {
    if (id) dismiss(id);
  }
}

export function ask(
  title: string,
  text: string,
  choices: Extract<Prompt, { kind: "ask" }>["choices"],
): Promise<string | null> {
  return new Promise((resolve) =>
    set({
      prompt: {
        kind: "ask",
        title,
        text,
        choices,
        done: (value) => {
          set({ prompt: null });
          resolve(value);
        },
      },
    }),
  );
}
export const confirm = async (title: string, text: string, label: string) =>
  (await ask(title, text, [{ label, value: "yes", look: "danger" }])) === "yes";

export function promptText(
  title: string,
  label: string,
  action: string,
  value = "",
): Promise<string | null> {
  return new Promise((resolve) =>
    set({
      prompt: {
        kind: "input",
        title,
        label,
        action,
        value,
        done: (text) => {
          set({ prompt: null });
          resolve(text);
        },
      },
    }),
  );
}

// ---------- Sửa phả ----------

function persist(tree: Tree) {
  set({ saving: "saving" });
  api.save(tree).then(
    () => state.tree === tree && set({ saving: "saved" }),
    (error: Error) => {
      set({ saving: "" });
      toast(`Chưa lưu được xuống máy: ${error.message}`, {
        tone: "error",
        actions: [
          { label: "Thử lại", run: () => state.tree && persist(state.tree) },
        ],
      });
    },
  );
}

export function commit(next: Tree) {
  const { tree, past } = state;
  if (!tree || next === tree) return;
  const saved = { ...next, updatedAt: new Date().toISOString() };
  set({ tree: saved, past: [...past.slice(-99), tree], future: [] });
  persist(saved);
}
export function undo() {
  const { tree, past, future } = state;
  const last = past.at(-1);
  if (!tree || !last) return;
  set({ tree: last, past: past.slice(0, -1), future: [tree, ...future] });
  persist(last);
}
export function redo() {
  const { tree, past, future } = state;
  if (!tree || !future.length) return;
  set({ tree: future[0], past: [...past, tree], future: future.slice(1) });
  persist(future[0]);
}

// ---------- Kho phả ----------

export async function openTree(id: string) {
  const result = await attempt(() => api.load(id));
  if (!result) return;
  set({ ...NO_TREE, tree: result.tree, dialog: null });
  void saveSettings({ lastTree: id });
  if (result.restoredFrom)
    toast(
      `Tệp phả bị hỏng. Đã mở bản sao lưu ngày ${new Date(result.restoredFrom).toLocaleDateString("vi")}.`,
      { tone: "error" },
    );
}

export async function closeTree() {
  void saveSettings({ lastTree: "" });
  set({ ...NO_TREE, library: await api.library() });
}

async function addTree(tree: Tree) {
  await attempt(async () => {
    await api.save(tree);
    await openTree(tree.id);
  });
}

export async function newTree() {
  const name = await promptText("Lập phả mới", "Tên phả", "Lập phả", "Họ ");
  if (name) await addTree(createTree(name));
}
export const openSample = () => addTree(sampleTree());

/** Mở tệp .giapha, Excel hoặc GEDCOM từ hộp thoại, kéo thả hoặc bấm đúp ngoài Windows. */
export async function receive({ name, bytes }: OpenedFile) {
  const type = name.split(".").pop()?.toLowerCase();
  const title = name.replace(/\.\w+$/, "");
  if (type === "xlsx") {
    const { importSheet } = await import("./files.tsx");
    return importSheet(bytes, title);
  }
  await attempt(async () => {
    if (type === "ged") return addTree(fromGedcom(decodeGedcom(bytes), title));
    if (type !== "giapha")
      throw new Error("Chỉ mở được tệp .giapha, .xlsx và .ged.");
    const { tree } = unpack(bytes);
    const known = (await api.library()).find((x) => x.id === tree.id);
    const answer = known
      ? await ask(
          `Phả “${known.name}” đã có trong máy`,
          `Bản trong máy có ${known.people} người, sửa lần cuối ${dateTime(known.updatedAt)}. Bản trong tệp có ${Object.keys(tree.people).length} người, sửa lần cuối ${dateTime(tree.updatedAt)}.`,
          [
            {
              label: "Thay bằng bản trong tệp",
              value: "replace",
              look: "danger",
            },
            { label: "Giữ cả hai", value: "both", look: "primary" },
          ],
        )
      : "new";
    if (!answer) return;
    const id = await api.importPack(bytes, answer === "replace");
    await openTree(id);
    toast("Đã mở phả từ tệp.");
  });
}
export const pickFile = async () => {
  const file = await attempt(() => api.pickFile());
  if (file) await receive(file);
};

export async function trashTree({ id, name }: Summary) {
  const sure = await confirm(
    `Xóa phả “${name}”?`,
    "Cả phả, ảnh và các bản sao lưu trong máy được chuyển vào Thùng rác của Windows. Bạn có thể khôi phục từ đó.",
    "Chuyển vào Thùng rác",
  );
  if (!sure) return;
  await attempt(() => api.trash(id));
  set({ library: await api.library() });
}

/** Xuất ra tệp: hỏi nơi lưu, chạy việc, rồi cho nút mở tệp. */
export async function saveFile(
  name: string,
  job: (path: string) => Promise<void>,
) {
  const path = await attempt(() => api.saveAs(name));
  if (!path) return;
  const done = await attempt(async () => {
    await job(path);
    return true;
  }, "Đang xuất tệp…");
  if (done)
    toast(`Đã lưu ${path.split(/[\\/]/).pop()}`, {
      actions: [
        { label: "Mở tệp", run: () => void attempt(() => api.open(path)) },
        {
          label: "Mở thư mục",
          run: () => void attempt(() => api.reveal(path)),
        },
      ],
    });
}
export const exportPack = (id: string, name: string) =>
  saveFile(`${fileName(name)}.giapha`, (path) => api.exportPack(id, path));

export async function saveSettings(patch: Partial<Settings>) {
  set({ settings: { ...state.settings, ...patch } });
  await attempt(() => api.saveSettings(patch));
}
/** Chép ra thư mục sao lưu. Hỏng thì báo một lần, không nhắc lại mỗi giờ. */
export async function copyOut() {
  const before = state.copyError;
  const copyError = await api.copyOut().then(
    () => "",
    (error: Error) => error.message,
  );
  set({ copyError });
  if (copyError && copyError !== before) toast(copyError, { tone: "error" });
}
export const setView = (patch: Partial<ViewOptions>) =>
  saveSettings({ view: { ...state.settings.view, ...patch } });

// ---------- Chọn người ----------

/** Mở hồ sơ và đưa người đó vào giữa phả đồ. */
export function show(id: string, tab?: Tab) {
  set({
    selected: id,
    focus: { id, n: (state.focus?.n ?? 0) + 1 },
    ...(tab ? { tab } : {}),
  });
}

export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("vi", {
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
