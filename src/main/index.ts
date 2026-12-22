import { writeFile, readFile, mkdtemp, rm } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeTheme,
  net,
  protocol,
  screen,
  shell,
} from "electron";
import { BAR_HEIGHT, METHODS } from "../shared/api.ts";
import type { Api, Events, OpenedFile } from "../shared/api.ts";
import { openLibrary, writeSafely } from "./library.ts";
import { remind } from "./reminders.ts";
import { openSettings } from "./settings.ts";
import { startUpdates } from "./updates.ts";

const HOURS = 3_600_000;
const FILE_TYPES = ["giapha", "ged", "xlsx"];

if (!app.commandLine.hasSwitch("user-data-dir"))
  app.setPath("userData", join(app.getPath("appData"), "GiaPha"));
app.setAppUserModelId("com.tmh611205.giapha");
protocol.registerSchemesAsPrivileged([
  {
    scheme: "giapha",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

if (!app.requestSingleInstanceLock()) app.quit();
else void app.whenReady().then(main);

function main() {
  const data = app.getPath("userData");
  const settings = openSettings(join(data, "settings.json"));
  const library = openLibrary(join(data, "library"));
  let win: BrowserWindow | undefined;
  /** Tệp chờ giao diện sẵn sàng để nhận. */
  let waiting: OpenedFile | undefined;
  let calendarOf: string | undefined;
  /** Đã ghi hết xuống đĩa, thoát được ngay. */
  let finished = false;

  const send = <K extends keyof Events>(name: K, value: Events[K]) =>
    win?.webContents.send(`event:${name}`, value);
  const updates = startUpdates((state) => send("update", state));

  const previous = settings.get().version;
  const updatedFrom =
    previous && previous !== app.getVersion() ? previous : undefined;
  void settings.set({ version: app.getVersion() });

  Menu.setApplicationMenu(null);
  nativeTheme.themeSource = themeSource();
  nativeTheme.on("updated", () =>
    win?.setTitleBarOverlay({ color: barColor() }),
  );
  protocol.handle("giapha", servePhoto);

  /** Đường dẫn người dùng đã chọn trong hộp thoại lưu. */
  const granted = new Set<string>();
  const allowed = (path: string) => {
    if (!granted.has(path)) throw new Error("Chưa chọn nơi lưu tệp.");
    return path;
  };

  const api: Api = {
    async start() {
      const file = waiting;
      waiting = undefined;
      return {
        settings: publicSettings(),
        version: app.getVersion(),
        updatedFrom,
        library: await library.list(),
        file,
        update: updates.state(),
      };
    },
    library: library.list,
    load: library.load,
    save: library.save,
    async trash(id) {
      await library.flush();
      await shell.trashItem(library.dir(id));
    },
    copyOut: () =>
      copyOut().catch((error) => {
        console.error("backup:", error);
        throw new Error(
          `Chưa chép được phả sang ${settings.get().backupDir}. Hãy cắm lại ổ đĩa hoặc chọn thư mục khác trong Cài đặt.`,
        );
      }),
    backups: library.backups,
    loadBackup: library.loadBackup,
    importPack: library.importPack,
    exportPack: async (id, path) =>
      writeSafely(allowed(path), await library.readPack(id)),
    addPhoto: library.addPhoto,
    async saveSettings(patch) {
      await settings.set(patch);
      const { zoom, autostart } = settings.get();
      nativeTheme.themeSource = themeSource();
      applyZoom(zoom);
      if (app.isPackaged && patch.autostart !== undefined)
        app.setLoginItemSettings({
          openAtLogin: autostart,
          args: ["--hidden"],
        });
      return publicSettings();
    },
    async pickFile() {
      const { filePaths } = await dialog.showOpenDialog(win!, {
        properties: ["openFile"],
        filters: [{ name: "Gia phả, Excel, GEDCOM", extensions: FILE_TYPES }],
      });
      return filePaths[0] ? openFile(filePaths[0]) : null;
    },
    async pickFolder() {
      const { filePaths } = await dialog.showOpenDialog(win!, {
        properties: ["openDirectory", "createDirectory"],
      });
      return filePaths[0] ?? null;
    },
    async saveAs(name) {
      const extension = extname(name).slice(1);
      const { filePath, canceled } = await dialog.showSaveDialog(win!, {
        defaultPath: join(app.getPath("documents"), basename(name)),
        filters: [{ name: extension.toUpperCase(), extensions: [extension] }],
      });
      if (canceled || !filePath) return null;
      granted.add(filePath);
      return filePath;
    },
    write: (path, content) =>
      writeFile(allowed(path), content).catch((error) => {
        // Excel và phần mềm đọc PDF giữ chặt tệp đang mở.
        if (error.code !== "EBUSY") throw error;
        throw new Error(
          `Tệp ${basename(path)} đang mở ở phần mềm khác. Hãy đóng nó rồi lưu lại.`,
        );
      }),
    pdf: printPdf,
    async open(path) {
      const error = await shell.openPath(allowed(path));
      if (error) throw new Error("Máy chưa có phần mềm mở được tệp này.");
    },
    reveal: async (path) => shell.showItemInFolder(allowed(path)),
    openData: async () => void (await shell.openPath(join(data, "library"))),
    checkUpdate: updates.check,
    async installUpdate() {
      await finish();
      finished = true;
      updates.install();
    },
  };
  for (const method of METHODS)
    ipcMain.handle(method, (event, ...args: unknown[]) => {
      if (event.sender !== win?.webContents) throw new Error("Bị từ chối.");
      return (api[method] as (...args: unknown[]) => unknown)(...args);
    });

  let copying: Promise<unknown> = Promise.resolve();
  /** Chép phả ra thư mục sao lưu, xong lượt trước mới tới lượt sau. */
  const copyOut = () => {
    const job = copying.then(async () => {
      const { backupDir } = settings.get();
      if (backupDir) await library.copyTo(backupDir);
    });
    copying = job.catch(() => {});
    return job;
  };
  /** Ghi nốt mọi thứ trước khi thoát. */
  const finish = async () => {
    await library.flush();
    await copyOut().catch((error) => console.error("backup:", error));
    await settings.flush();
  };

  app.on("before-quit", (event) => {
    if (finished) return;
    event.preventDefault();
    const closing = win;
    void finish().finally(() => {
      // Ổ mạng chậm thì chép lâu, người dùng có thể đã mở lại phần mềm.
      if (win && win !== closing) return;
      finished = true;
      app.quit();
    });
  });
  app.on("window-all-closed", () => app.quit());
  app.on("second-instance", (_, argv) => {
    const path = fileFrom(argv);
    show();
    if (path)
      openFile(path).then(
        (file) => send("file", file),
        () => {},
      );
  });

  const checkReminders = () =>
    remind(library, settings, (treeId) => {
      calendarOf = treeId;
      show();
      send("calendar", treeId);
    }).catch((error) => console.error("remind:", error));
  setInterval(checkReminders, HOURS);
  void checkReminders();

  if (process.argv.includes("--hidden")) {
    // Khởi động cùng Windows chỉ để nhắc giỗ và tải bản mới: xong thì thoát, không chạy ngầm mãi.
    setTimeout(() => !win && app.quit(), HOURS / 6);
  } else {
    const path = fileFrom(process.argv);
    void (path ? openFile(path) : Promise.resolve(undefined))
      .catch(() => undefined)
      .then((file) => {
        waiting = file;
        show();
      });
  }

  function show() {
    if (!win) win = createWindow();
    else if (win.isMinimized()) win.restore();
    win.focus();
  }

  function createWindow() {
    const { window: saved, zoom } = settings.get();
    // Màn hình ngoài có thể đã bị rút: chỉ dùng lại vị trí cũ nếu còn nằm trong màn hình.
    const onScreen = screen.getAllDisplays().some(({ workArea: a }) => {
      const { x, y } = saved;
      return (
        x >= a.x - 20 &&
        y >= a.y - 20 &&
        x < a.x + a.width - 100 &&
        y < a.y + a.height - 100
      );
    });
    const created = new BrowserWindow({
      width: saved.width,
      height: saved.height,
      ...(onScreen ? { x: saved.x, y: saved.y } : {}),
      minWidth: 960,
      minHeight: 600,
      show: false,
      title: "Gia Phả",
      backgroundColor: nativeTheme.shouldUseDarkColors ? "#1e1716" : "#edefeb",
      titleBarStyle: "hidden",
      titleBarOverlay: {
        color: barColor(),
        symbolColor: "#efe9e1",
        height: Math.round(BAR_HEIGHT * zoom),
      },
      webPreferences: {
        preload: join(import.meta.dirname, "../preload/index.cjs"),
        sandbox: true,
        contextIsolation: true,
        spellcheck: false,
      },
    });
    if (saved.maximized) created.maximize();
    created.once("ready-to-show", () => created.show());
    created.on("close", () => {
      void settings.set({
        window: {
          ...created.getNormalBounds(),
          maximized: created.isMaximized(),
        },
      });
    });
    created.on("closed", () => (win = undefined));

    const { webContents } = created;
    webContents.on("did-finish-load", () => {
      webContents.setZoomFactor(settings.get().zoom);
      if (calendarOf) send("calendar", calendarOf);
      calendarOf = undefined;
    });
    webContents.on("will-navigate", (event) => event.preventDefault());
    webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith("https://github.com/TMH611205/gia-pha"))
        void shell.openExternal(url);
      return { action: "deny" };
    });
    webContents.on("will-prevent-unload", (event) => {
      const choice = dialog.showMessageBoxSync(created, {
        type: "question",
        message: "Biểu mẫu đang mở chưa được lưu.",
        detail: "Thoát bây giờ sẽ mất những gì vừa gõ trong biểu mẫu.",
        buttons: ["Quay lại", "Thoát không lưu"],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      });
      if (choice === 1) event.preventDefault();
    });
    webContents.on("context-menu", (_, { isEditable, selectionText }) => {
      if (!isEditable && !selectionText.trim()) return;
      Menu.buildFromTemplate([
        { label: "Cắt", role: "cut", visible: isEditable },
        { label: "Sao chép", role: "copy" },
        { label: "Dán", role: "paste", visible: isEditable },
        { label: "Chọn tất cả", role: "selectAll", visible: isEditable },
      ]).popup({ window: created });
    });

    const devUrl = process.env.ELECTRON_RENDERER_URL;
    if (!app.isPackaged && devUrl) void created.loadURL(devUrl);
    else
      void created.loadFile(
        join(import.meta.dirname, "../renderer/index.html"),
      );
    return created;
  }

  function applyZoom(zoom: number) {
    win?.webContents.setZoomFactor(zoom);
    win?.setTitleBarOverlay({ height: Math.round(BAR_HEIGHT * zoom) });
  }
  function themeSource() {
    const { theme } = settings.get();
    return theme === "auto" ? "system" : theme;
  }
  function publicSettings() {
    const { version: _v, notifiedOn: _n, window: _w, ...rest } = settings.get();
    return rest;
  }

  /** giapha://photo/<mã phả>/<tên ảnh> */
  async function servePhoto(request: Request): Promise<Response> {
    try {
      const [, id, file] = new URL(request.url).pathname.split("/");
      const url = pathToFileURL(library.photoPath(id, file)).href;
      const { body, status } = await net.fetch(url);
      return new Response(body, {
        status,
        headers: {
          "content-type": "image/jpeg",
          "access-control-allow-origin": "*",
          "cache-control": "max-age=31536000, immutable",
        },
      });
    } catch {
      return new Response(null, { status: 404 });
    }
  }
}

/** Màu dải nút thu nhỏ, đóng của Windows; phải trùng --lacquer trong styles.css. */
const barColor = () =>
  nativeTheme.shouldUseDarkColors ? "#140e0d" : "#261c19";

const fileFrom = (argv: string[]) =>
  argv.slice(1).find((a) => /\.(giapha|ged|xlsx)$/i.test(a));

async function openFile(path: string): Promise<OpenedFile> {
  return { name: basename(path), bytes: await readFile(path) };
}

/** In một trang HTML tĩnh ra PDF, khổ giấy lấy từ @page trong trang đó. */
async function printPdf(html: string): Promise<Uint8Array> {
  const folder = await mkdtemp(join(app.getPath("temp"), "giapha-"));
  const page = new BrowserWindow({
    show: false,
    webPreferences: { sandbox: true, contextIsolation: true },
  });
  try {
    const file = join(folder, "in.html");
    await writeFile(file, html);
    await page.loadFile(file);
    // Số trang nằm ngoài nội dung nên phông của nó không tự nạp: nạp hết mọi phông.
    await page.webContents.executeJavaScript(
      "Promise.all([...[...document.fonts].map((f) => f.load()), ...[...document.images].map((i) => i.decode().catch(() => {}))]).then(() => 0)",
    );
    return await page.webContents.printToPDF({
      preferCSSPageSize: true,
      printBackground: true,
      // Mục lục bấm được ở cột bên của phần mềm đọc PDF.
      generateTaggedPDF: true,
      generateDocumentOutline: true,
    });
  } finally {
    page.destroy();
    await rm(folder, { recursive: true, force: true });
  }
}
