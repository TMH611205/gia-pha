import { Notification } from "electron";
import { addDays, occasions } from "../core/dates.ts";
import type { Occasion } from "../core/dates.ts";
import { daysUntil } from "../core/ics.ts";
import { today } from "../core/lunar.ts";
import type { Library } from "./library.ts";
import type { SettingsStore } from "./settings.ts";

const when = (days: number) =>
  days === 0 ? "hôm nay" : days === 1 ? "ngày mai" : `còn ${days} ngày`;

/** Giữ lại để bộ dọn rác không xóa trước khi người dùng bấm vào. */
let notice: Notification | undefined;

/** Mỗi ngày nhắc một lần các ngày giỗ và việc họ sắp tới. */
export async function remind(
  library: Library,
  settings: SettingsStore,
  onClick: (treeId: string) => void,
) {
  const { notify, remindDays, notifiedOn } = settings.get();
  const day = new Date().toLocaleDateString("sv");
  if (!notify || notifiedOn === day || !Notification.isSupported()) return;

  const now = today();
  const found: (Occasion & { treeId: string })[] = [];
  for (const { id } of await library.list()) {
    const { tree } = await library.load(id);
    for (const o of occasions(tree, now, addDays(now, remindDays)))
      if (o.kind !== "sinhnhat") found.push({ ...o, treeId: id });
  }
  if (!found.length) return;
  found.sort((a, b) => a.jd - b.jd);

  const lines = found.map(
    (o) =>
      `${o.kind === "gio" ? "Giỗ " : ""}${o.title}: ${o.date.d}/${o.date.m}, ${when(daysUntil(o.date, now))}`,
  );
  notice = new Notification({
    title:
      found.length === 1
        ? "Sắp đến ngày của họ"
        : `${found.length} ngày giỗ, việc họ sắp tới`,
    body:
      lines.slice(0, 3).join("\n") +
      (lines.length > 3 ? `\nvà ${lines.length - 3} ngày nữa` : ""),
  });
  notice.on("click", () => onClick(found[0].treeId));
  notice.show();
  await settings.set({ notifiedOn: day });
}
