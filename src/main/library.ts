// Kho phả trên đĩa: library/<mã phả>/{tree.json, photos/, backups/}.
import { createHash } from "node:crypto";
import {
  copyFile,
  mkdir,
  open,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  utimes,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileName } from "../core/gedcom.ts";
import { pack, photoFiles, unpack } from "../core/pack.ts";
import { relations } from "../core/relations.ts";
import type { Tree } from "../core/types.ts";
import { isId, isPhotoFile, parseTree } from "../core/validate.ts";
import type { Backup, Summary } from "../shared/api.ts";

const KEEP_BACKUPS = 30;
const MAX_PHOTO = 20 * 1024 * 1024;

/** Ghi ra tệp tạm rồi đổi tên, để mất điện giữa chừng cũng không hỏng tệp cũ. */
export async function writeSafely(path: string, data: string | Uint8Array) {
  await mkdir(dirname(path), { recursive: true });
  const temp = `${path}.${process.pid}.tmp`;
  const file = await open(temp, "w");
  try {
    await file.writeFile(data);
    await file.sync();
  } finally {
    await file.close();
  }
  for (let attempt = 1; ; attempt++) {
    try {
      return await rename(temp, path);
    } catch (error) {
      // Trình diệt virus hoặc OneDrive có thể giữ tệp trong chốc lát.
      if (attempt === 8) {
        await rm(temp, { force: true });
        throw error;
      }
      await sleep(attempt * 40);
    }
  }
}

const missing = (error: unknown) =>
  (error as NodeJS.ErrnoException).code === "ENOENT";

export type Library = ReturnType<typeof openLibrary>;

export function openLibrary(root: string) {
  const dir = (id: string) => {
    if (!isId(id)) throw new Error("Mã phả không hợp lệ.");
    return join(root, id);
  };
  const treePath = (id: string) => join(dir(id), "tree.json");
  const backupPath = (id: string, name: string) => {
    if (!/^[\d-]+\.json$/.test(name)) throw new Error("Tên bản sao lưu sai.");
    return join(dir(id), "backups", name);
  };
  const photoPath = (id: string, file: string) => {
    if (!isPhotoFile(file)) throw new Error("Tên ảnh không hợp lệ.");
    return join(dir(id), "photos", file);
  };
  const readTree = async (path: string) =>
    parseTree(JSON.parse(await readFile(path, "utf8")));

  let queue: Promise<unknown> = Promise.resolve();
  const inOrder = <T>(job: () => Promise<T>): Promise<T> => {
    const result = queue.then(job);
    queue = result.catch(() => {});
    return result;
  };

  const backupNames = async (id: string) => {
    const names = await readdir(join(dir(id), "backups")).catch(() => []);
    return names
      .filter((n) => /^[\d-]+\.json$/.test(n))
      .sort()
      .reverse();
  };

  /** Chép bản đang có trước khi ghi đè. Mỗi ngày một bản, trừ khi đặt tên riêng. */
  const backup = async (id: string, name: string) => {
    const names = await backupNames(id);
    if (names.includes(name)) return;
    await mkdir(join(dir(id), "backups"), { recursive: true });
    try {
      await copyFile(treePath(id), backupPath(id, name));
    } catch (error) {
      if (missing(error)) return;
      throw error;
    }
    for (const old of names.slice(KEEP_BACKUPS - 1))
      await rm(backupPath(id, old), { force: true });
  };
  const day = () => new Date().toLocaleDateString("sv");
  const moment = () =>
    `${day()}-${new Date().toLocaleTimeString("sv").replaceAll(":", "")}`;

  const load = async (id: string) => {
    try {
      return { tree: await readTree(treePath(id)) };
    } catch (error) {
      for (const name of await backupNames(id)) {
        const tree = await readTree(backupPath(id, name)).catch(() => null);
        if (tree) return { tree, restoredFrom: backupTime(name) };
      }
      throw error;
    }
  };

  const save = (tree: Tree) =>
    inOrder(async () => {
      const clean = parseTree(tree);
      await backup(clean.id, `${day()}.json`);
      await writeSafely(treePath(clean.id), JSON.stringify(clean));
    });

  const addPhoto = async (id: string, bytes: Uint8Array) => {
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes.length > MAX_PHOTO)
      throw new Error("Ảnh không hợp lệ hoặc quá lớn.");
    const file = `${createHash("sha256").update(bytes).digest("hex")}.jpg`;
    await writeSafely(photoPath(id, file), bytes);
    return file;
  };

  const readPack = async (id: string) => {
    const { tree } = await load(id);
    const photos = [];
    for (const file of photoFiles(tree)) {
      const bytes = await readFile(photoPath(id, file)).catch(() => null);
      if (bytes) photos.push({ file, bytes });
    }
    return pack({ tree, photos });
  };

  return {
    dir,
    load,
    save,
    addPhoto,
    photoPath,
    readPack,
    /** Chờ mọi lượt ghi đang dở. */
    flush: () => inOrder(async () => {}),

    async list(): Promise<Summary[]> {
      const ids = await readdir(root).catch(() => []);
      const found = await Promise.all(
        ids.filter(isId).map(async (id): Promise<Summary | null> => {
          const tree = await load(id).then(
            (x) => x.tree,
            () => null,
          );
          if (!tree) return null;
          const gens = [...relations(tree).gen.values()];
          return {
            id,
            name: tree.name,
            people: Object.keys(tree.people).length,
            generations: gens.length
              ? gens.reduce((a, b) => Math.max(a, b)) - tree.rootGen + 1
              : 0,
            updatedAt: tree.updatedAt,
          };
        }),
      );
      return found
        .filter((x) => x !== null)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },

    /**
     * Chép mỗi phả thành một tệp .giapha trong `folder`, trừ phả có bản chép
     * còn mới. Một phả lỗi thì vẫn chép tiếp các phả khác rồi mới báo.
     */
    async copyTo(folder: string) {
      let failure: unknown;
      for (const id of (await readdir(root).catch(() => [])).filter(isId))
        try {
          const source = await stat(treePath(id)).catch(() => null);
          const tree = await readTree(treePath(id)).catch(() => null);
          // Tệp phả hỏng thì không ghi đè, bản chép cũ có thể còn tốt.
          if (!source || !tree) continue;
          const target = join(
            folder,
            `${fileName(tree.name)}-${id.slice(0, 8)}.giapha`,
          );
          const copied = await stat(target).catch(() => null);
          if (copied && copied.mtime >= source.mtime) continue;
          await writeSafely(target, await readPack(id));
          // Lấy giờ của bản gốc, để sửa phả trong lúc đang chép thì lần sau vẫn chép lại.
          await utimes(target, source.mtime, source.mtime).catch(() => {});
        } catch (error) {
          failure ??= error;
        }
      if (failure) throw failure;
    },

    async backups(id: string): Promise<Backup[]> {
      const list = await Promise.all(
        (await backupNames(id)).map(async (name) => {
          const tree = await readTree(backupPath(id, name)).catch(() => null);
          return (
            tree && {
              name,
              at: backupTime(name),
              people: Object.keys(tree.people).length,
            }
          );
        }),
      );
      return list.filter((x) => x !== null);
    },
    loadBackup: (id: string, name: string) => readTree(backupPath(id, name)),

    /** Trả về mã của phả vừa nhập. */
    async importPack(bytes: Uint8Array, replace: boolean): Promise<string> {
      let { tree, photos } = unpack(bytes);
      const exists = await load(tree.id).then(
        () => true,
        () => false,
      );
      if (exists && !replace)
        tree = {
          ...tree,
          id: crypto.randomUUID(),
          name: `${tree.name} (bản sao)`,
        };
      if (exists && replace)
        await inOrder(() => backup(tree.id, `${moment()}.json`));
      const files = new Set<string>();
      for (const p of photos) files.add(await addPhoto(tree.id, p.bytes));
      if (photos.some((p) => !files.has(p.file)))
        throw new Error("Tệp gia phả bị hỏng: ảnh không khớp.");
      await save(tree);
      return tree.id;
    },
  };
}

/** "2026-12-22.json" hoặc "2026-12-22-153045.json" thành thời điểm ISO. */
function backupTime(name: string): string {
  const [y, m, d, time = "000000"] = name.replace(".json", "").split("-");
  return `${y}-${m}-${d}T${time.replace(/(..)(..)(..)/, "$1:$2:$3")}`;
}
