import type { Region } from "../core/kinship.ts";
import type { Tree } from "../core/types.ts";

/** Cách xem phả đồ, nhớ giữa các lần mở. */
export interface ViewOptions {
  /** Kiểu cổ truyền: giấy cổ, hoành phi chạm rồng, thẻ đứng như bài vị. */
  antique: boolean;
  horizontal: boolean;
  spouses: boolean;
  daughters: boolean;
  photos: boolean;
  colorBy: "gender" | "branch";
  /** 0 là tất cả các đời. */
  depth: number;
}

export interface Settings {
  theme: "auto" | "light" | "dark";
  zoom: number;
  region: Region;
  notify: boolean;
  remindDays: number;
  autostart: boolean;
  backupDir: string;
  lastTree: string;
  view: ViewOptions;
}

export interface Summary {
  id: string;
  name: string;
  people: number;
  generations: number;
  updatedAt: string;
}

export interface Backup {
  name: string;
  /** Thời điểm sao lưu, dạng ISO. */
  at: string;
  people: number;
}

export interface OpenedFile {
  name: string;
  bytes: Uint8Array;
}

export interface UpdateState {
  status:
    "off" | "idle" | "checking" | "latest" | "downloading" | "ready" | "error";
  version?: string;
  percent?: number;
}

/** Những gì giao diện được phép nhờ tiến trình chính làm. */
export interface Api {
  start(): Promise<{
    settings: Settings;
    version: string;
    /** Bản cũ, nếu đây là lần mở đầu tiên sau khi cập nhật. */
    updatedFrom?: string;
    library: Summary[];
    file?: OpenedFile;
    update: UpdateState;
  }>;
  library(): Promise<Summary[]>;
  /** `restoredFrom`: tệp chính hỏng, phả được đọc từ bản sao lưu này. */
  load(id: string): Promise<{ tree: Tree; restoredFrom?: string }>;
  save(tree: Tree): Promise<void>;
  trash(id: string): Promise<void>;
  /** Chép các phả mới sửa ra thư mục sao lưu, nếu đã chọn. */
  copyOut(): Promise<void>;
  backups(id: string): Promise<Backup[]>;
  loadBackup(id: string, name: string): Promise<Tree>;
  importPack(bytes: Uint8Array, replace: boolean): Promise<string>;
  exportPack(id: string, path: string): Promise<void>;
  addPhoto(treeId: string, jpeg: Uint8Array): Promise<string>;
  saveSettings(patch: Partial<Settings>): Promise<Settings>;
  pickFile(): Promise<OpenedFile | null>;
  pickFolder(): Promise<string | null>;
  /** Hỏi nơi lưu; chỉ những đường dẫn đã chọn ở đây mới được ghi và mở. */
  saveAs(name: string): Promise<string | null>;
  write(path: string, data: Uint8Array | string): Promise<void>;
  /** In một trang HTML tĩnh ra PDF, trả về nội dung tệp. */
  pdf(html: string): Promise<Uint8Array>;
  open(path: string): Promise<void>;
  reveal(path: string): Promise<void>;
  openData(): Promise<void>;
  checkUpdate(): Promise<void>;
  installUpdate(): Promise<void>;
}

export interface Events {
  update: UpdateState;
  file: OpenedFile;
  /** Bấm vào thông báo nhắc giỗ. */
  calendar: string;
}

export type Bridge = Api & {
  on<K extends keyof Events>(
    name: K,
    listener: (value: Events[K]) => void,
  ): () => void;
};

export const METHODS = [
  "start",
  "library",
  "load",
  "save",
  "trash",
  "copyOut",
  "backups",
  "loadBackup",
  "importPack",
  "exportPack",
  "addPhoto",
  "saveSettings",
  "pickFile",
  "pickFolder",
  "saveAs",
  "write",
  "pdf",
  "open",
  "reveal",
  "openData",
  "checkUpdate",
  "installUpdate",
] as const satisfies (keyof Api)[];

/** Chiều cao thanh tiêu đề, dùng chung cho cửa sổ và giao diện. */
export const BAR_HEIGHT = 48;
