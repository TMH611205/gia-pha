import { Download, FolderOpen } from "lucide-react";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { namePoints, PAPERS, sheets, tiles } from "../../core/paper.ts";
import type { Paper, Sheets } from "../../core/paper.ts";
import {
  exportBook,
  exportCalendar,
  exportGedcom,
  exportPng,
  exportSheet,
  exportSvg,
  exportTemplate,
  exportTreePdf,
  pngScale,
  PrintDrawing,
  printBox,
} from "./files.tsx";
import type { TreePlan } from "./files.tsx";
import { exportPack, pickFile, set, useTree } from "./store.ts";
import { useTreePlan } from "./TreeScreen.tsx";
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

function describe(paper: Paper, s: Sheets): string {
  if (paper === "fit")
    return `Một trang ${metres(s.w)} × ${metres(s.h)} m, hợp để đem ra tiệm in khổ lớn hoặc in bạt.`;
  const way = s.w > s.h ? "nằm ngang" : "đứng";
  return s.cols * s.rows === 1
    ? `Một tờ ${paper} ${way}.`
    : `${s.cols * s.rows} tờ ${paper} ${way}, ghép ${s.cols} cột, ${s.rows} hàng. Mép các tờ in chồng lên nhau 8 mm để dán.`;
}
function legibility(points: number): string {
  const size = points.toLocaleString("vi", { maximumFractionDigits: 1 });
  if (points >= 7) return `Tên người cỡ ${size} pt, đọc rõ.`;
  if (points >= 4.5) return `Tên người cỡ ${size} pt, nhỏ nhưng còn đọc được.`;
  return `Tên người chỉ còn cỡ ${size} pt, khó đọc. Hãy chọn khổ lớn hơn hoặc ghép nhiều tờ.`;
}

function TreePrint({ view }: { view: TreePlan }) {
  const [paper, setPaper] = useState<Paper>("fit");
  const [across, setAcross] = useState(1);
  const frame = useMemo(() => printBox(view), [view]);
  const s = sheets(frame, paper, across);
  const points = namePoints(s.scale);
  const parts = tiles(frame, s);
  const scale = pngScale(frame);
  const photos = { get: (file: string) => photoUrl(view.tree.id, file) };
  const { name } = view.tree.people[view.rootId];
  return (
    <section>
      <h2>Phả đồ</h2>
      <div className="print">
        <div className="preview">
          <svg
            viewBox={`${frame.x} ${frame.y} ${frame.w} ${frame.h}`}
            role="img"
            aria-label="Xem trước bản in"
          >
            <PrintDrawing view={view} photos={photos} />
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
        <div>
          <p>
            In đúng phần đang xem ở trang Phả đồ:{" "}
            {view.ancestors ? "tổ tiên" : "con cháu"} của {name},{" "}
            {view.plan.rows.length} đời.{" "}
            <button className="link" onClick={() => set({ tab: "tree" })}>
              Chọn phần khác
            </button>
          </p>
          <div className="row bottom">
            <label className="field">
              <span>Khổ giấy</span>
              <select
                className="input"
                value={paper}
                onChange={(e) => {
                  setPaper(e.target.value as Paper);
                  setAcross(1);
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
                  onChange={(e) => setAcross(Number(e.target.value))}
                >
                  {Array.from({ length: 10 }, (_, i) => (
                    <option key={i} value={i + 1}>
                      {i ? `${i + 1} tờ theo bề ngang` : "Gói gọn một tờ"}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <p>{describe(paper, s)}</p>
          <p className={points < 4.5 ? "error" : ""}>{legibility(points)}</p>
          <div className="row wrap">
            <Save
              primary
              label="Lưu PDF"
              onClick={() => exportTreePdf(view, paper, across)}
            />
            <Save label="Lưu ảnh PNG" onClick={() => exportPng(view)} />
            <Save label="Lưu SVG" onClick={() => exportSvg(view)} />
          </div>
          <p className="muted">
            Ảnh PNG rộng {Math.round(frame.w * scale).toLocaleString("vi")} ×{" "}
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
  return (
    <section>
      <h2>Sách gia phả</h2>
      <Row
        title="Sách khổ A4"
        text="Gồm bìa, phả ký, hồ sơ từng người theo đời, bảng ngày giỗ và bảng tra tên."
      >
        <div className="stack">
          <Check checked={photos} onChange={setPhotos}>
            In ảnh chân dung
          </Check>
          <Check checked={contacts} onChange={setContacts}>
            In nơi ở, điện thoại, email
          </Check>
        </div>
        <Save
          primary
          label="Lưu PDF"
          onClick={() => exportBook(tree, photos, contacts)}
        />
      </Row>
    </section>
  );
}
