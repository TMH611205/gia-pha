import {
  CloudDownload,
  House,
  Redo2,
  Search,
  Settings as Cog,
  Undo2,
} from "lucide-react";
import { lazy, Suspense, useEffect } from "react";
import type { ComponentType } from "react";
import { Calendar } from "./Calendar.tsx";
import { Chronicle } from "./Chronicle.tsx";
import { AskDialog, EventForm, InputDialog, SearchDialog } from "./Dialogs.tsx";
import { Kinship } from "./Kinship.tsx";
import { Library } from "./Library.tsx";
import { People } from "./People.tsx";
import { PersonForm } from "./PersonForm.tsx";
import { Profile } from "./Profile.tsx";
import { SettingsDialog } from "./SettingsDialog.tsx";
import { Stats } from "./Stats.tsx";
import {
  api,
  closeTree,
  getState,
  receive,
  redo,
  set,
  undo,
  useStore,
} from "./store.ts";
import type { Tab } from "./store.ts";
import { TreeScreen } from "./TreeScreen.tsx";
import { Toasts } from "./ui.tsx";

/** Kéo theo bộ đọc, ghi Excel nên chỉ nạp khi mở tới. */
const ExportScreen = lazy(() => import("./ExportScreen.tsx"));

const TABS: [Tab, string, ComponentType][] = [
  ["tree", "Phả đồ", TreeScreen],
  ["people", "Thành viên", People],
  ["calendar", "Ngày giỗ", Calendar],
  ["kinship", "Xưng hô", Kinship],
  ["stats", "Thống kê", Stats],
  ["chronicle", "Phả ký", Chronicle],
  ["export", "In và xuất", ExportScreen],
];

const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

function onShortcut(e: KeyboardEvent) {
  const { tree, dialog, prompt } = getState();
  if (!e.ctrlKey || e.altKey || !tree || dialog || prompt) return;
  const key = e.key.toLowerCase();
  if (key === "f") set({ dialog: { kind: "search" } });
  else if (typing(e.target)) return;
  else if (key === "z" && !e.shiftKey) undo();
  else if (key === "y" || (key === "z" && e.shiftKey)) redo();
  else if (key >= "1" && key <= String(TABS.length))
    set({ tab: TABS[Number(key) - 1][0] });
  else return;
  e.preventDefault();
}

export function App() {
  const open = useStore((s) => !!s.tree);
  useEffect(() => {
    const stop = (e: DragEvent) => e.preventDefault();
    const drop = async (e: DragEvent) => {
      e.preventDefault();
      const file = e.dataTransfer?.files[0];
      if (!file || getState().dialog || getState().prompt) return;
      await receive({
        name: file.name,
        bytes: new Uint8Array(await file.arrayBuffer()),
      });
    };
    window.addEventListener("keydown", onShortcut);
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", drop);
    // Ô chữ đang gõ dở tự lưu khi mất con trỏ; đóng cửa sổ cũng phải lưu.
    const blur = () => (document.activeElement as HTMLElement | null)?.blur();
    window.addEventListener("beforeunload", blur);
    return () => {
      window.removeEventListener("beforeunload", blur);
      window.removeEventListener("keydown", onShortcut);
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", drop);
    };
  }, []);
  return (
    <>
      <Bar />
      {open ? <Workspace /> : <Library />}
      <Dialogs />
      <Toasts />
    </>
  );
}

function Bar() {
  const tree = useStore((s) => s.tree);
  const tab = useStore((s) => s.tab);
  const saving = useStore((s) => s.saving);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const update = useStore((s) => s.update);
  return (
    <header className="bar">
      {tree ? (
        <button
          className="home"
          title="Về tủ sách"
          onClick={() => void closeTree()}
        >
          <House />
          <span>{tree.name}</span>
        </button>
      ) : (
        <span className="home">Gia Phả</span>
      )}
      {tree && (
        <nav aria-label="Các trang">
          {TABS.map(([id, label], i) => (
            <button
              key={id}
              aria-current={tab === id ? "page" : undefined}
              title={`${label} (Ctrl+${i + 1})`}
              onClick={() => set({ tab: id })}
            >
              {label}
            </button>
          ))}
        </nav>
      )}
      <span className="space" />
      {update.status === "ready" && (
        <button
          className="update"
          aria-label={`Cập nhật lên ${update.version}`}
          onClick={() => void api.installUpdate()}
          title="Phần mềm đóng rồi tự mở lại sau vài giây"
        >
          <CloudDownload /> <span>Cập nhật lên</span> {update.version}
        </button>
      )}
      {tree && (
        <>
          <span className="saving" role="status">
            {saving === "saving"
              ? "Đang lưu…"
              : saving === "saved"
                ? "Đã tự lưu"
                : ""}
          </span>
          <button
            className="icon"
            aria-label="Hoàn tác"
            title="Hoàn tác (Ctrl+Z)"
            disabled={!canUndo}
            onClick={undo}
          >
            <Undo2 />
          </button>
          <button
            className="icon"
            aria-label="Làm lại"
            title="Làm lại (Ctrl+Y)"
            disabled={!canRedo}
            onClick={redo}
          >
            <Redo2 />
          </button>
          <button
            className="icon"
            aria-label="Tìm người"
            title="Tìm người (Ctrl+F)"
            onClick={() => set({ dialog: { kind: "search" } })}
          >
            <Search />
          </button>
        </>
      )}
      <button
        className="icon"
        aria-label="Cài đặt"
        title="Cài đặt"
        onClick={() => set({ dialog: { kind: "settings" } })}
      >
        <Cog />
      </button>
    </header>
  );
}

const WITH_PROFILE: Tab[] = ["tree", "people", "calendar", "stats"];

function Workspace() {
  const tab = useStore((s) => s.tab);
  const [, , Screen] = TABS.find(([id]) => id === tab)!;
  return (
    <div className="workspace">
      <main className={`screen ${tab}`}>
        <Suspense>
          <Screen />
        </Suspense>
      </main>
      {WITH_PROFILE.includes(tab) && <Profile />}
    </div>
  );
}

function Dialogs() {
  const dialog = useStore((s) => s.dialog);
  const prompt = useStore((s) => s.prompt);
  const count = useStore((s) => Object.keys(s.tree?.people ?? {}).length);
  return (
    <>
      {/* Số người đổi sau mỗi lần thêm, nên "thêm người nữa" luôn mở biểu mẫu mới. */}
      {dialog?.kind === "person" && (
        <PersonForm key={dialog.person?.id ?? count} {...dialog} />
      )}
      {dialog?.kind === "event" && <EventForm {...dialog} />}
      {dialog?.kind === "search" && <SearchDialog />}
      {dialog?.kind === "settings" && <SettingsDialog />}
      {prompt?.kind === "ask" && <AskDialog {...prompt} />}
      {prompt?.kind === "input" && <InputDialog {...prompt} />}
    </>
  );
}
