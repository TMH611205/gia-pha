import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  FolderOpen,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { CLEAR, namePoints, PAPERS, tiles } from "../../core/paper.ts";
import type { Paper } from "../../core/paper.ts";
import { BookView } from "./BookView.tsx";
import {
  exportCalendar,
  exportGedcom,
  exportImage,
  exportPhone,
  exportSheet,
  exportSvg,
  exportTemplate,
  exportTreePdf,
  imageType,
  layBranches,
  layPrint,
  imageScale,
  makeBook,
  PrintDrawing,
  saveBook,
} from "./files.tsx";
import type { Print } from "./files.tsx";
import { attempt, exportPack, pickFile, set, useTree } from "./store.ts";
import { StyleSwitch, useTreePlan } from "./TreeScreen.tsx";
import type { TreePlan } from "./TreeScreen.tsx";
import { Check, photoUrl } from "./ui.tsx";

export default function ExportScreen() {
  const tree = useTree();
  const view = useTreePlan();
  const empty = !view.plan.nodes.length;
  return (
    <div className="scroll">
      <div className="page export">
        {!empty && <TreePrint view={view} />}
        {!empty && <Book />}
        <section>
          <h2>Tệp dữ liệu</h2>
          <Row
            title="Cả phả kèm ảnh"
            text="Để chép sang máy khác hoặc gửi cho người trong họ. Bên kia mở bằng phần mềm này."
          >
            <Save
              onClick={() => exportPack(tree.id, tree.name)}
              label="Lưu .giapha"
            />
          </Row>
          <Row
            title="Bảng tính Excel"
            text="Sửa hàng loạt trong Excel rồi nhập lại. Phần mềm nhận ra người cũ nhờ cột Mã."
          >
            <Save onClick={() => exportSheet(tree)} label="Lưu Excel" />
          </Row>
          <Row
            title="GEDCOM"
            text="Định dạng chung, để chuyển sang phần mềm hoặc trang gia phả khác."
          >
            <Save onClick={() => exportGedcom(tree)} label="Lưu GEDCOM" />
          </Row>
          <Row
            title="Lịch giỗ 10 năm tới"
            text="Nhập vào Google Calendar, Outlook hoặc lịch điện thoại để được nhắc."
          >
            <Save onClick={() => exportCalendar(tree)} label="Lưu lịch" />
          </Row>
        </section>
        <section>
          <h2>Nhập dữ liệu có sẵn</h2>
          <Row
            title="Từ Excel, GEDCOM hoặc .giapha"
            text="Với Excel, tải bảng mẫu về, điền theo cột rồi mở lại ở đây."
          >
            <Save onClick={exportTemplate} label="Tải bảng mẫu" />
            <button className="btn" onClick={pickFile}>
              <FolderOpen /> Chọn tệp để nhập
            </button>
          </Row>
        </section>
      </div>
    </div>
  );
}

function Save(props: {
  onClick: () => unknown;
  label: string;
  primary?: boolean;
}) {
  return (
    <button
      className={`btn ${props.primary ? "primary" : ""}`}
      onClick={() => void props.onClick()}
    >
      <Download /> {props.label}
    </button>
  );
}

function Row(props: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="offer">
      <div>
        <h3>{props.title}</h3>
        <p>{props.text}</p>
      </div>
      <div className="row">{props.children}</div>
    </div>
  );
}

const metres = (mm: number) =>
  (mm / 1000).toLocaleString("vi", { maximumFractionDigits: 2 });

function describe(paper: Paper, prints: Print[]): string {
  const s = prints[0].sheets;
  if (prints.length > 1)
    return `${prints.length} tờ ${paper}, mỗi nhánh một tờ. Người có con cháu nằm ở tờ khác thì trên thẻ ghi xem tờ mấy.`;
  if (paper === "fit") {
    const small = Math.min(s.w, s.h) <= 297 && Math.max(s.w, s.h) <= 420;
    return `Một trang ${metres(s.w)} × ${metres(s.h)} m, ${small ? "in vừa trên một tờ A3" : "hợp để đem ra tiệm in khổ lớn hoặc in bạt"}.`;
  }
  const way = s.w > s.h ? "nằm ngang" : "đứng";
  return s.cols * s.rows === 1
    ? `Một tờ ${paper} ${way}.`
    : `${s.cols * s.rows} tờ ${paper} ${way}, ghép ${s.cols} cột, ${s.rows} hàng. Mép các tờ in chồng lên nhau 8 mm để dán.`;
}
function legibility(points: number, many: boolean, split: boolean): string {
  const size = points.toLocaleString("vi", { maximumFractionDigits: 1 });
  const who = many ? "Tên người nhỏ nhất" : "Tên người";
  if (points >= CLEAR) return `${who} cỡ ${size} pt, đọc rõ.`;
  if (points >= 4.5) return `${who} cỡ ${size} pt, nhỏ nhưng còn đọc được.`;
  const ways = split
    ? "khổ lớn hơn, ghép nhiều tờ hoặc in mỗi nhánh một tờ"
    : "khổ lớn hơn hoặc ghép nhiều tờ";
  return `${who} chỉ còn cỡ ${size} pt, khó đọc. Hãy chọn ${ways}.`;
}

function TreePrint({ view }: { view: TreePlan }) {
  const [paper, setPaper] = useState<Paper>("fit");
  /** Số tờ ghép theo bề ngang; 0 là mỗi nhánh một tờ. */
  const [across, setAcross] = useState(1);
  const [at, setAt] = useState(0);
  const branches = !across && paper !== "fit" && !view.ancestors;
  const prints = useMemo(
    () =>
      branches ? layBranches(view, paper) : [layPrint(view, paper, across)],
    [view, paper, across, branches],
  );
  const print = prints[Math.min(at, prints.length - 1)];
  const { box: frame, sheets: s } = print;
  const { page } = print.view;
  const points = Math.min(...prints.map((p) => namePoints(p.sheets.scale)));
  const parts = tiles(frame, s);
  const scale = imageScale(frame);
  const photos = { get: (file: string) => photoUrl(view.tree.id, file) };
  const { name } = view.tree.people[view.rootId];
  return (
    <section>
      <h2>Phả đồ</h2>
      <div className="print">
        <div>
          <div className="preview">
            <svg
              viewBox={`${frame.x} ${frame.y} ${frame.w} ${frame.h}`}
              role="img"
              aria-label="Xem trước bản in"
            >
              <PrintDrawing print={print} photos={photos} />
              {parts.length > 1 &&
                parts.map((t) => (
                  <rect
                    key={`${t.row}-${t.col}`}
                    x={t.x}
                    y={t.y}
                    width={t.w}
                    height={t.h}
                    fill="none"
                    stroke="#9c1f17"
                    strokeDasharray="10 6"
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
            </svg>
          </div>
          {page && (
            <div className="row pager">
              <button
                className="icon"
                aria-label="Tờ trước"
                disabled={page.no === 1}
                onClick={() => setAt(page.no - 2)}
              >
                <ChevronLeft />
              </button>
              <span aria-live="polite">
                Tờ {page.no}/{page.of}: nhánh{" "}
                {view.tree.people[page.rootId].name}
              </span>
              <button
                className="icon"
                aria-label="Tờ sau"
                disabled={page.no === page.of}
                onClick={() => setAt(page.no)}
              >
                <ChevronRight />
              </button>
            </div>
          )}
        </div>
        <div>
          <p>
            In đúng phần đang xem ở trang Phả đồ:{" "}
            {view.ancestors ? "tổ tiên" : "con cháu"} của {name},{" "}
            {view.plan.rows.length} đời.{" "}
            <button className="link" onClick={() => set({ tab: "tree" })}>
              Chọn phần khác
            </button>
          </p>
          <div className="field">
            <span>Kiểu</span>
            <StyleSwitch />
          </div>
          <p className="muted">
            {view.antique
              ? "Nền giấy cổ, viền hoa sen, hoành phi câu đối, hợp để treo."
              : "Nền trắng, ít tốn mực, hợp để soát lại hoặc in ở nhà."}
          </p>
          <div className="row bottom">
            <label className="field">
              <span>Khổ giấy</span>
              <select
                className="input"
                value={paper}
                onChange={(e) => {
                  setPaper(e.target.value as Paper);
                  setAcross(Math.min(across, 1));
                  setAt(0);
                }}
              >
                {Object.keys(PAPERS).map((p) => (
                  <option key={p} value={p}>
                    {p === "fit" ? "Vừa khít, một trang lớn" : p}
                  </option>
                ))}
              </select>
            </label>
            {paper !== "fit" && (
              <label className="field">
                <span>Ghép</span>
                <select
                  className="input"
                  value={across}
                  onChange={(e) => {
                    setAcross(Number(e.target.value));
                    setAt(0);
                  }}
                >
                  <option value={1}>Gói gọn một tờ</option>
                  {!view.ancestors && (
                    <option value={0}>Mỗi nhánh một tờ</option>
                  )}
                  {Array.from({ length: 9 }, (_, i) => (
                    <option key={i} value={i + 2}>
                      {i + 2} tờ theo bề ngang
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <p>{describe(paper, prints)}</p>
          <p className={points < 4.5 ? "error" : ""}>
            {legibility(
              points,
              prints.length > 1,
              !branches && !view.ancestors,
            )}
          </p>
          <div className="row wrap">
            <Save
              primary
              label="Lưu PDF"
              onClick={() => exportTreePdf(prints)}
            />
            <Save
              label={`Lưu ảnh ${imageType(print).toUpperCase()}`}
              onClick={() => exportImage(print)}
            />
            <Save label="Lưu SVG" onClick={() => exportSvg(print)} />
          </div>
          <p className="muted">
            {prints.length > 1 && "Ảnh và SVG chỉ có tờ đang xem. "}
            Ảnh rộng {Math.round(frame.w * scale).toLocaleString("vi")} ×{" "}
            {Math.round(frame.h * scale).toLocaleString("vi")} điểm ảnh.
          </p>
        </div>
      </div>
    </section>
  );
}

function Book() {
  const tree = useTree();
  const [photos, setPhotos] = useState(true);
  const [contacts, setContacts] = useState(false);
  const [open, setOpen] = useState<Uint8Array | null>(null);
  const [making, setMaking] = useState(false);
  const make = () => makeBook(tree, { photos, contacts });
  const view = async () => {
    setMaking(true);
    setOpen((await attempt(make, "Đang dàn trang sách…")) ?? null);
    setMaking(false);
  };
  return (
    <section>
      <h2>Sách gia phả</h2>
      <div className="row wrap choices">
        <Check checked={photos} onChange={setPhotos}>
          Có ảnh chân dung, ảnh mộ
        </Check>
        <Check checked={contacts} onChange={setContacts}>
          Có nơi ở, điện thoại, email
        </Check>
      </div>
      <Row
        title="Sách khổ A4"
        text="Gồm bìa, mục lục, phả ký, hồ sơ từng người theo đời, bảng ngày giỗ và bảng tra tên."
      >
        <button
          className="btn primary"
          disabled={making}
          onClick={() => void view()}
        >
          <BookOpen /> Xem cả cuốn
        </button>
        <Save label="Lưu PDF" onClick={() => saveBook(tree, make)} />
      </Row>
      <Row
        title="Bản xem trên điện thoại"
        text="Một tệp để gửi cho con cháu qua Zalo, email. Xem không cần mạng, không phải cài phần mềm."
      >
        <Save
          label="Lưu bản điện thoại"
          onClick={() => exportPhone(tree, { photos, contacts })}
        />
      </Row>
      {open && (
        <BookView
          name={tree.name}
          bytes={open}
          onSave={() => void saveBook(tree, async () => open)}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  );
}
