// Mở cửa sổ thật và bấm như người dùng. Cần dựng trước: npm run build && npm run test:app
// Đặt GIAPHA_EXE là đường dẫn GiaPha.exe để thử bản đã đóng gói.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { once } from "node:events";
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import { _electron } from "playwright-core";
import type { Locator } from "playwright-core";
import { formatDate, isDeceased } from "../src/core/dates.ts";
import { createTree } from "../src/core/edit.ts";
import { unpack } from "../src/core/pack.ts";
import type { Tree } from "../src/core/types.ts";
import { parseTree } from "../src/core/validate.ts";

const exe = process.env.GIAPHA_EXE;
const command: string = exe ?? createRequire(import.meta.url)("electron");
const args = (data: string) => [
  ...(exe ? [] : [join(import.meta.dirname, "..")]),
  `--user-data-dir=${data}`,
];

/** Ảnh PNG 1×1. */
const PHOTO = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

const running: ChildProcess[] = [];
const folders: string[] = [];
async function folder() {
  const path = await mkdtemp(join(tmpdir(), "giapha-test-"));
  folders.push(path);
  return path;
}
/** Bài thử hỏng giữa chừng thì cũng không để lại cửa sổ hay thư mục tạm. */
afterEach(async () => {
  for (const child of running.splice(0)) {
    if (child.exitCode !== null) continue;
    child.kill();
    await once(child, "exit");
  }
  for (const path of folders.splice(0))
    await rm(path, { recursive: true, force: true, maxRetries: 5 });
});

async function open(data: string) {
  const app = await _electron.launch({
    executablePath: command,
    args: args(data),
  });
  const child = app.process();
  running.push(child);
  const page = await app.firstWindow();
  page.setDefaultTimeout(30_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  const button = (name: string, nth = 0) =>
    page.getByRole("button", { name, exact: true }).nth(nth);
  return {
    app,
    page,
    button,
    nodes: page.locator(".canvas svg .node"),
    node: (name: string) => page.getByRole("treeitem", { name }).first(),
    toast: (text: string) =>
      page.locator(".toast", { hasText: text }).first().waitFor(),
    tab: (name: string) =>
      page
        .getByRole("navigation")
        .getByRole("button", { name, exact: true })
        .click(),
    /** Chọn sẵn tệp hoặc thư mục cho hộp thoại mở kế tiếp của Windows. */
    choose: (path: string) =>
      app.evaluate(({ dialog }, filePath) => {
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [filePath],
        });
      }, path),
    async saveTo(click: Locator, path: string) {
      await app.evaluate(({ dialog }, filePath) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath });
      }, path);
      await click.click();
      const name = path.split(/[\\/]/).pop()!;
      await page
        .locator(".toast", { hasText: `Đã lưu ${name}` })
        .waitFor({ timeout: 60_000 });
      return readFile(path);
    },
    async quit() {
      const exited = once(child, "exit");
      await app.close();
      await exited;
      assert.deepEqual(errors, []);
    },
  };
}

const ids = (data: string) => readdir(join(data, "library"));
const readTree = async (data: string, id: string): Promise<Tree> =>
  parseTree(
    JSON.parse(await readFile(join(data, "library", id, "tree.json"), "utf8")),
  );
const names = (tree: Tree) =>
  Object.values(tree.people)
    .map((p) => p.name)
    .sort();

test("lập phả, thêm người thân, hoàn tác, xóa, mở lại vẫn còn", async () => {
  const data = await folder();
  const drive = await folder();
  let ui = await open(data);
  await ui.button("Lập phả mới").click();
  await ui.page.keyboard.type("Họ Nguyễn");
  await ui.page.keyboard.press("Enter");

  await ui.button("Thêm người đầu tiên").click();
  await ui.page.keyboard.type("Nguyễn Văn Tổ");
  await ui.page
    .locator("input[type=file]")
    .setInputFiles({ name: "to.png", mimeType: "image/png", buffer: PHOTO });
  await ui.page.locator(".photo-row").waitFor();
  await ui.button("Lưu").click();
  await ui.button("Vợ").click();
  await ui.page.keyboard.type("Trần Thị Mẫu");
  await ui.page.keyboard.press("Enter");
  await ui.node("Trần Thị Mẫu").waitFor();
  await ui.node("Nguyễn Văn Tổ").click();
  await ui.button("Con").click();
  await ui.page.keyboard.type("An");
  await ui.button("Lưu và thêm người nữa").click();
  await ui.page.keyboard.type("Bình");
  await ui.page.keyboard.press("Enter");
  await ui.node("Bình").waitFor();
  assert.equal(await ui.nodes.count(), 4);

  await ui.page.keyboard.press("Control+z");
  await ui.node("Bình").waitFor({ state: "detached" });
  await ui.page.keyboard.press("Control+y");
  await ui.node("Bình").click({ button: "right" });
  await ui.button("Xóa khỏi phả").click();
  await ui.button("Xóa").click();
  await ui.node("Bình").waitFor({ state: "detached" });

  await ui.button("Cài đặt").click();
  await ui.choose(drive);
  await ui.button("Chép thêm ra thư mục khác").click();
  await ui.page.getByText(`Đang chép sang ${drive}`).waitFor();
  await ui.quit();

  const [id] = await ids(data);
  const tree = await readTree(data, id);
  assert.equal(Object.keys(tree.people).length, 3);
  const child = Object.values(tree.people).find((p) => p.name.endsWith("An"))!;
  assert.equal(tree.people[child.father!].name, "Nguyễn Văn Tổ");
  assert.equal(tree.people[child.mother!].name, "Trần Thị Mẫu");

  // Thoát phần mềm thì thư mục sao lưu có đủ phả và ảnh.
  const [copy] = await readdir(drive);
  assert.match(copy, /\.giapha$/);
  const packed = unpack(await readFile(join(drive, copy)));
  assert.deepEqual(packed.tree, tree);
  assert.equal(packed.photos.length, 1);

  ui = await open(data);
  await ui.node("Nguyễn Văn Tổ").waitFor();
  assert.equal(await ui.nodes.count(), 3);
  await ui.quit();
});

test("xuất mọi loại tệp, nhập lại không mất dữ liệu", async () => {
  const data = await folder();
  const out = await folder();
  const ui = await open(data);
  await ui.button("Xem phả mẫu").click();
  await ui.nodes.first().waitFor();
  const [id] = await ids(data);
  const tree = await readTree(data, id);

  await ui.tab("In và xuất");
  const save = (label: string, file: string, nth = 0) =>
    ui.saveTo(ui.button(label, nth), join(out, file));
  const start = (bytes: Buffer, size = 4) => bytes.toString("latin1", 0, size);
  assert.equal(start(await save("Lưu PDF", "do.pdf")), "%PDF");
  assert.equal(start(await save("Lưu PDF", "sach.pdf", 1)), "%PDF");
  assert.equal(start(await save("Lưu ảnh PNG", "do.png")), "\x89PNG");
  const svg = (await save("Lưu SVG", "do.svg")).toString();
  for (const { name } of Object.values(tree.people))
    assert.ok(svg.includes(name.split(" ").pop()!), name);
  const ics = (await save("Lưu lịch", "gio.ics")).toString();
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /SUMMARY:Giỗ Lê Quang Đạo/);
  await save("Lưu Excel", "mau.xlsx");
  await save("Lưu GEDCOM", "mau.ged");
  await save("Lưu .giapha", "mau.giapha");

  /** Nhập một tệp từ tủ sách, trả về phả vừa thêm. */
  const load = async (file: string, answer?: string) => {
    const before = await ids(data);
    await ui.page.getByTitle("Về tủ sách").click();
    await ui.choose(join(out, file));
    await ui.button("Mở tệp .giapha, Excel, GEDCOM").click();
    if (answer) await ui.button(answer).click();
    await ui.nodes.first().waitFor();
    const added = (await ids(data)).filter((x) => !before.includes(x));
    assert.equal(added.length, 1, file);
    return readTree(data, added[0]);
  };
  const sheet = await load("mau.xlsx", "Nhập");
  const settled = (x: Tree) =>
    Object.values(x.people)
      .map((p) => ({ ...p, deceased: isDeceased(p) }))
      .sort((a, b) => a.id.localeCompare(b.id));
  assert.deepEqual(settled(sheet), settled(tree));
  assert.equal(sheet.unions.length, tree.unions.length);
  const twin = await load("mau.giapha", "Giữ cả hai");
  assert.deepEqual({ ...twin, id, name: tree.name }, tree);
  const facts = (x: Tree) =>
    Object.values(x.people)
      .map((p) => {
        const parents = [p.father, p.mother].map((k) => k && x.people[k].name);
        return [p.name, p.gender, ...parents, formatDate(p.birth)].join("|");
      })
      .sort();
  assert.deepEqual(facts(await load("mau.ged")), facts(tree));

  // Bấm đúp tệp .giapha ngoài Windows khi phần mềm đang mở.
  const second = spawn(command, [...args(data), join(out, "mau.giapha")]);
  await once(second, "exit");
  await ui.button("Thay bằng bản trong tệp").click();
  await ui.toast("Đã mở phả từ tệp.");
  assert.equal((await ids(data)).length, 4);

  // Xóa một cuốn khỏi tủ, các cuốn khác còn nguyên.
  await ui.app.evaluate(({ shell }) => {
    shell.trashItem = async (path) => {
      const { rm } = process.getBuiltinModule("node:fs/promises");
      await rm(path, { recursive: true });
    };
  });
  await ui.page.getByTitle("Về tủ sách").click();
  await ui.button(`Việc khác với ${twin.name}`).click();
  await ui.button("Xóa").click();
  await ui.button("Chuyển vào Thùng rác").click();
  await ui.button(`Mở ${twin.name}`).waitFor({ state: "detached" });
  assert.ok(!(await ids(data)).includes(twin.id));
  await ui.quit();
});

test("tệp phả hỏng thì mở bản sao lưu gần nhất", async () => {
  const data = await folder();
  let ui = await open(data);
  await ui.button("Xem phả mẫu").click();
  await ui.node("Lê Quang Đạo").click();
  await ui.button("Sửa hồ sơ").click();
  await ui.page.keyboard.type("Lê Quang Đạo Tổ");
  await ui.button("Lưu").click();
  await ui.node("Lê Quang Đạo Tổ").waitFor();
  await ui.quit();

  const [id] = await ids(data);
  await writeFile(join(data, "library", id, "tree.json"), '{"format":1,');
  ui = await open(data);
  await ui.toast("Đã mở bản sao lưu ngày");
  await ui.nodes.first().waitFor();
  await ui.quit();
});

test("xuất và nhập Excel hàng nghìn người", async () => {
  const data = await folder();
  const out = await folder();
  const tree = createTree("Họ lớn");
  for (let i = 1; i <= 3000; i++)
    tree.people[`P${i}`] = { id: `P${i}`, name: `Người ${i}`, gender: "M" };
  await mkdir(join(data, "library", tree.id), { recursive: true });
  await writeFile(
    join(data, "library", tree.id, "tree.json"),
    JSON.stringify(tree),
  );
  const ui = await open(data);
  await ui.button("Mở Họ lớn").click();
  await ui.tab("In và xuất");
  await ui.saveTo(ui.button("Lưu Excel"), join(out, "lon.xlsx"));
  await ui.page.getByTitle("Về tủ sách").click();
  await ui.choose(join(out, "lon.xlsx"));
  await ui.button("Mở tệp .giapha, Excel, GEDCOM").click();
  await ui.page.getByText("Nhập bảng: thêm 3000 người").waitFor();
  await ui.quit();
});

test("tìm người; nhập bảng Excel không đổi, bảng mẫu", async () => {
  const data = await folder();
  const out = await folder();
  const ui = await open(data);
  await ui.button("Xem phả mẫu").click();
  await ui.nodes.first().waitFor();
  await ui.page.keyboard.press("Control+f");
  await ui.page.keyboard.type("quan");
  const first = ui.page.locator(".people-list [role=option]").first();
  await first.getByText("Lê Quang Quân").waitFor();
  await ui.page.keyboard.press("Escape");

  await ui.tab("In và xuất");
  await ui.saveTo(ui.button("Lưu Excel"), join(out, "cu.xlsx"));
  await ui.choose(join(out, "cu.xlsx"));
  await ui.button("Chọn tệp để nhập").click();
  await ui.page.getByRole("button", { name: "Vào “" }).click();
  await ui.toast("Bảng này không có gì khác với phả đang mở.");

  await ui.saveTo(ui.button("Tải bảng mẫu"), join(out, "bang.xlsx"));
  await ui.page.getByTitle("Về tủ sách").click();
  await ui.choose(join(out, "bang.xlsx"));
  await ui.button("Mở tệp .giapha, Excel, GEDCOM").click();
  await ui.page.getByText("Nhập bảng: thêm 3 người").waitFor();
  await ui.button("Nhập").click();
  await ui.node("Nguyễn Văn Trưởng").waitFor();
  const all = await Promise.all(
    (await ids(data)).map((x) => readTree(data, x)),
  );
  const made = all.find((x) => Object.keys(x.people).length === 3)!;
  assert.deepEqual(names(made), [
    "Nguyễn Văn Trưởng",
    "Nguyễn Văn Tổ",
    "Trần Thị Lành",
  ]);
  await ui.quit();
});
