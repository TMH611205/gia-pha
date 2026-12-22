import { app } from "electron";
import electronUpdater from "electron-updater";
import type { UpdateState } from "../shared/api.ts";

const HOURS = 3_600_000;

/** Tự tải bản mới từ GitHub Releases; cài khi người dùng bấm nút hoặc khi thoát phần mềm. */
export function startUpdates(send: (state: UpdateState) => void) {
  let state: UpdateState = { status: app.isPackaged ? "idle" : "off" };
  const set = (next: UpdateState) => send((state = next));
  // Bản đã tải xong thì các lượt kiểm tra sau không được che mất nút cài.
  const ready = () => state.status === "ready";

  const { autoUpdater } = electronUpdater;
  const check = async () => {
    if (!app.isPackaged || ready() || state.status === "downloading") return;
    set({ status: "checking" });
    await autoUpdater.checkForUpdates().catch(() => {});
  };

  if (app.isPackaged) {
    autoUpdater.on("update-not-available", () => set({ status: "latest" }));
    autoUpdater.on("update-available", ({ version }) =>
      set({ status: "downloading", version, percent: 0 }),
    );
    autoUpdater.on("download-progress", ({ percent }) =>
      set({ ...state, status: "downloading", percent: Math.round(percent) }),
    );
    autoUpdater.on("update-downloaded", ({ version }) =>
      set({ status: "ready", version }),
    );
    autoUpdater.on("error", (error) => {
      console.error("update:", error.message);
      if (!ready()) set({ status: "error" });
    });
    void check();
    setInterval(check, 3 * HOURS).unref();
  }

  return {
    state: () => state,
    check,
    install: () => ready() && autoUpdater.quitAndInstall(true, true),
  };
}
