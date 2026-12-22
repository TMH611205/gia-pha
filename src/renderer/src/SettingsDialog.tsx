import { FolderOpen, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import type { Backup, Settings, UpdateState } from "../../shared/api.ts";
import {
  api,
  attempt,
  commit,
  confirm,
  copyOut,
  dateTime,
  saveSettings,
  set,
  toast,
  undo,
  useStore,
} from "./store.ts";
import { Check, Modal, Seg } from "./ui.tsx";

const ZOOMS = [0.9, 1, 1.15, 1.3, 1.5];

export function SettingsDialog() {
  const s = useStore((x) => x.settings);
  const open = useStore((x) => !!x.tree);
  const copyError = useStore((x) => x.copyError);
  const put = (patch: Partial<Settings>) => void saveSettings(patch);
  const copyInto = (backupDir: string) =>
    void saveSettings({ backupDir }).then(copyOut);
  return (
    <Modal
      title="Cài đặt"
      className="settings"
      onClose={() => set({ dialog: null })}
    >
      <Section title="Giao diện">
        <Seg
          label="Màu nền"
          value={s.theme}
          options={[
            { value: "auto", label: "Theo Windows" },
            { value: "light", label: "Sáng" },
            { value: "dark", label: "Tối" },
          ]}
          onChange={(theme) => put({ theme })}
        />
        <Seg
          label="Cỡ chữ"
          value={String(s.zoom)}
          options={ZOOMS.map((z) => ({
            value: String(z),
            label: `${Math.round(z * 100)}%`,
          }))}
          onChange={(z) => put({ zoom: Number(z) })}
        />
      </Section>
      <Section title="Xưng hô">
        <Seg
          label="Cách gọi theo vùng"
          value={s.region}
          options={[
            { value: "bac", label: "Miền Bắc" },
            { value: "nam", label: "Miền Nam" },
          ]}
          onChange={(region) => put({ region })}
        />
      </Section>
      <Section title="Nhắc giỗ">
        <div className="row">
          <Check checked={s.notify} onChange={(notify) => put({ notify })}>
            Hiện thông báo trước
          </Check>
          <select
            className="input"
            aria-label="Nhắc trước bao nhiêu ngày"
            disabled={!s.notify}
            value={s.remindDays}
            onChange={(e) => put({ remindDays: Number(e.target.value) })}
          >
            {[1, 3, 7, 14, 30].map((n) => (
              <option key={n} value={n}>
                {n} ngày
              </option>
            ))}
          </select>
        </div>
        <Check
          checked={s.autostart}
          onChange={(autostart) => put({ autostart })}
        >
          Nhắc cả khi không mở phần mềm
          <small>
            Phần mềm chạy ẩn vài phút mỗi khi bật máy để nhắc giỗ và tải bản
            mới, xong thì tự tắt.
          </small>
        </Check>
      </Section>
      <Section title="Sao lưu">
        <p>
          Mỗi ngày có sửa đổi, phần mềm tự giữ một bản sao trong máy, tối đa 30
          bản.
        </p>
        <div className="row wrap">
          <button
            type="button"
            className="btn"
            onClick={async () => {
              const backupDir = await api.pickFolder();
              if (backupDir) copyInto(backupDir);
            }}
          >
            <FolderOpen /> Chép thêm ra thư mục khác
          </button>
          {s.backupDir && (
            <button
              type="button"
              className="btn"
              onClick={() => copyInto("")}
            >
              Thôi chép
            </button>
          )}
        </div>
        {copyError ? (
          <p className="error" role="alert">
            {copyError}
          </p>
        ) : (
          <p className="muted">
            {s.backupDir
              ? `Đang chép sang ${s.backupDir} mỗi giờ và khi thoát.`
              : "Chọn thư mục Google Drive, OneDrive hoặc USB để hỏng máy vẫn còn phả."}
          </p>
        )}
        {open && <Restore />}
        <button
          type="button"
          className="link"
          onClick={() => void api.openData()}
        >
          Mở thư mục dữ liệu
        </button>
      </Section>
      <Section title="Phiên bản">
        <Updates />
      </Section>
    </Modal>
  );
}

function Section(props: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3>{props.title}</h3>
      <div>{props.children}</div>
    </section>
  );
}

function Restore() {
  const id = useStore((s) => s.tree!.id);
  const [list, setList] = useState<Backup[]>([]);
  const [name, setName] = useState("");
  useEffect(() => {
    void attempt(async () => setList(await api.backups(id)));
  }, [id]);
  if (!list.length) return null;
  const chosen = list.find((b) => b.name === name);
  const restore = async () => {
    const sure = await confirm(
      "Quay về bản sao lưu này?",
      `Phả đang mở được thay bằng bản ngày ${dateTime(chosen!.at)}, có ${chosen!.people} người.`,
      "Quay về",
    );
    if (!sure) return;
    await attempt(async () => {
      commit(await api.loadBackup(id, name));
      set({ dialog: null });
      toast("Đã quay về bản sao lưu.", {
        actions: [{ label: "Hoàn tác", run: undo }],
      });
    });
  };
  return (
    <div className="row">
      <select
        className="input grow"
        aria-label="Bản sao lưu"
        value={name}
        onChange={(e) => setName(e.target.value)}
      >
        <option value="">Quay về bản sao lưu cũ…</option>
        {list.map((b) => (
          <option key={b.name} value={b.name}>
            {dateTime(b.at)}, {b.people} người
          </option>
        ))}
      </select>
      <button
        type="button"
        className="btn"
        disabled={!chosen}
        onClick={() => void restore()}
      >
        Quay về
      </button>
    </div>
  );
}

const STATUS: Record<UpdateState["status"], string> = {
  off: "Bản chạy thử, không tự cập nhật.",
  idle: "",
  checking: "Đang tìm bản mới…",
  latest: "Đang dùng bản mới nhất.",
  downloading: "Đang tải bản mới",
  ready: "Đã tải xong bản mới",
  error: "Chưa kiểm tra được bản mới. Hãy xem lại kết nối mạng.",
};

function Updates() {
  const version = useStore((s) => s.version);
  const update = useStore((s) => s.update);
  const { status, percent } = update;
  const busy = status === "checking" || status === "downloading";
  return (
    <>
      <p>
        Gia Phả {version}. {STATUS[status]}
        {(status === "downloading" || status === "ready") &&
          ` ${update.version}${percent === undefined ? "" : `: ${percent}%`}.`}
      </p>
      <div className="row wrap">
        {status === "ready" ? (
          <button
            type="button"
            className="btn primary"
            onClick={() => void api.installUpdate()}
          >
            <RefreshCw /> Khởi động lại để cập nhật
          </button>
        ) : (
          <button
            type="button"
            className="btn"
            disabled={busy || status === "off"}
            onClick={() => void api.checkUpdate()}
          >
            <RefreshCw /> Tìm bản mới
          </button>
        )}
        <a
          className="link"
          href="https://github.com/TMH611205/gia-pha/releases"
          target="_blank"
          rel="noreferrer"
        >
          Xem các thay đổi
        </a>
      </div>
    </>
  );
}
