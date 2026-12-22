import { BookPlus, Ellipsis, FileDown, FolderOpen, Trash2 } from "lucide-react";
import type { CSSProperties } from "react";
import type { Summary } from "../../shared/api.ts";
import { Board } from "./Drawing.tsx";
import { DISPLAY_FONT, textWidth } from "./fonts.ts";
import {
  exportPack,
  newTree,
  openSample,
  openTree,
  pickFile,
  trashTree,
  useStore,
} from "./store.ts";
import { Menu } from "./ui.tsx";

const COVERS = ["#8e1b14", "#28414f", "#4b3a63", "#4a5426"];
/** Màu bìa theo mã phả, để mỗi cuốn giữ nguyên màu qua các lần mở. */
const coverOf = (id: string) =>
  COVERS[[...id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % COVERS.length];

function Lintel() {
  const text = "Mộc bản thủy nguyên";
  const size = 46;
  const w = textWidth(text, `700 ${size}px "${DISPLAY_FONT}"`) + 110;
  return (
    <svg
      className="lintel"
      viewBox={`0 0 ${w} 92`}
      width={w}
      role="img"
      aria-label={text}
    >
      <Board cx={w / 2} board={{ y: 0, w, h: 92, text, size }} />
    </svg>
  );
}

export function Library() {
  const library = useStore((s) => s.library);
  return (
    <main className="library">
      <Lintel />
      <p className="motto">Cây có gốc, nước có nguồn</p>
      <div className="shelf">
        {library.map((x) => (
          <Book key={x.id} book={x} />
        ))}
        <button className="book blank" onClick={newTree}>
          <span className="cover">
            <BookPlus />
            Lập phả mới
          </span>
        </button>
      </div>
      <div className="row center">
        <button className="btn" onClick={pickFile}>
          <FolderOpen /> Mở tệp .giapha, Excel, GEDCOM
        </button>
        <button className="btn" onClick={openSample}>
          Xem phả mẫu
        </button>
      </div>
    </main>
  );
}

function Book({ book }: { book: Summary }) {
  const words = book.name.split(/\s+/);
  // Vừa cả bề ngang nhãn sách (48px) lẫn chiều cao (180px).
  const widest = Math.max(
    ...words.map((w) => textWidth(w, `700 26px "${DISPLAY_FONT}"`)),
  );
  const size = Math.min(26, (26 * 48) / widest, 180 / words.length / 1.12);
  return (
    <article
      className="book"
      style={{ "--cover": coverOf(book.id) } as CSSProperties}
    >
      <button
        className="cover"
        aria-label={`Mở ${book.name}`}
        onClick={() => void openTree(book.id)}
      >
        <span className="slip" style={{ fontSize: size }} aria-hidden>
          {words.map((w, i) => (
            <span key={i}>{w}</span>
          ))}
        </span>
      </button>
      <div className="about">
        <h2>{book.name}</h2>
        <p>
          {book.people
            ? `${book.people} người, ${book.generations} đời`
            : "Chưa có ai"}
        </p>
        <p>Sửa ngày {new Date(book.updatedAt).toLocaleDateString("vi")}</p>
        <Menu label={`Việc khác với ${book.name}`} button={<Ellipsis />}>
          <button onClick={() => exportPack(book.id, book.name)}>
            <FileDown /> Lưu ra tệp .giapha
          </button>
          <button className="danger" onClick={() => trashTree(book)}>
            <Trash2 /> Xóa
          </button>
        </Menu>
      </div>
    </article>
  );
}
