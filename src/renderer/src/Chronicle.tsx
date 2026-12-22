import { BookOpen } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { layout } from "../../core/layout.ts";
import { relations } from "../../core/relations.ts";
import type { Tree } from "../../core/types.ts";
import { AltarDrawing, altarFor, cardSize, paletteFor } from "./Drawing.tsx";
import { commit, getState, useStore, useTree } from "./store.ts";
import { Field, Menu, PersonPicker, useDark } from "./ui.tsx";

const MOTTOES = [
  "Đức Lưu Quang",
  "Ẩm Hà Tư Nguyên",
  "Mộc Bản Thủy Nguyên",
  "Kính Như Tại",
  "Tổ Đức Lưu Phương",
  "Vạn Cổ Anh Linh",
];
const COUPLETS = [
  ["Mộc xuất thiên chi do hữu bản", "Thủy lưu vạn phái tố tòng nguyên"],
  ["Tổ công tông đức thiên niên thịnh", "Tử hiếu tôn hiền vạn đại xương"],
  ["Công đức tổ tông ngàn năm thịnh", "Hiếu hiền con cháu vạn đời vinh"],
  ["Cây có gốc mới nở ngành xanh ngọn", "Nước có nguồn mới bể rộng sông sâu"],
];

const save = (patch: Partial<Tree>) =>
  commit({ ...getState().tree!, ...patch });

type Key =
  | "name"
  | "motto"
  | "coupletRight"
  | "coupletLeft"
  | "hometown"
  | "hall"
  | "history"
  | "rules";

/** Ô chữ tự lưu khi ngừng gõ hoặc rời ô, để mỗi lần sửa là một bước hoàn tác. */
function Text(props: {
  field: Key;
  label: string;
  hint?: string;
  rows?: number;
  list?: string[];
}) {
  const { field, rows, list } = props;
  const saved = useTree()[field] ?? "";
  const [text, setText] = useState(saved);
  const id = useId();
  useEffect(() => setText(saved), [saved]);
  const store = () => {
    const value = text.trim();
    if (value === saved) return;
    // Phả nào cũng phải có tên.
    if (field === "name" && !value) return setText(saved);
    save({ [field]: value || undefined });
  };
  useEffect(() => {
    if (field === "name" && !text.trim()) return;
    const timer = setTimeout(() => text.trim() !== saved && store(), 1500);
    return () => clearTimeout(timer);
  }, [text]);
  const common = {
    className: "input",
    value: text,
    onBlur: store,
    onChange: (e: { target: { value: string } }) => setText(e.target.value),
  };
  return (
    <Field label={props.label} hint={props.hint}>
      {rows ? (
        <textarea {...common} rows={rows} />
      ) : (
        <input {...common} list={list && id} />
      )}
      {list && (
        <datalist id={id}>
          {list.map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
      )}
    </Field>
  );
}

export function Chronicle() {
  const tree = useTree();
  const { root } = relations(tree);
  return (
    <div className="scroll">
      <div className="page chronicle">
        <Preview />
        <section>
          <h2>Hoành phi, câu đối</h2>
          <div className="grid">
            <Text field="name" label="Tên phả" />
            <Text
              field="motto"
              label="Chữ trên hoành phi"
              hint="Bỏ trống thì hoành phi ghi tên phả."
              list={MOTTOES}
            />
            <Text field="coupletRight" label="Câu đối, vế phải" />
            <Text field="coupletLeft" label="Câu đối, vế trái" />
          </div>
          <Menu
            label="Chọn câu đối có sẵn"
            className="btn small"
            button={
              <>
                <BookOpen /> Chọn câu đối có sẵn
              </>
            }
          >
            {COUPLETS.map(([right, left]) => (
              <button
                key={right}
                onClick={() => save({ coupletRight: right, coupletLeft: left })}
              >
                <span>
                  {right}
                  <br />
                  {left}
                </span>
              </button>
            ))}
          </Menu>
        </section>
        <section>
          <h2>Gốc tích</h2>
          <div className="grid">
            <Text field="hometown" label="Quê gốc" />
            <Text field="hall" label="Nhà thờ họ" />
            <div className="field">
              <span>Cụ khởi tổ</span>
              <PersonPicker
                label="Cụ khởi tổ"
                value={root?.id}
                required
                onChange={(id) => save({ rootId: id })}
              />
              <small>Đời và chi của mọi người tính từ cụ này.</small>
            </div>
            <Field
              label="Cụ khởi tổ là đời thứ mấy"
              hint="Lớn hơn 1 nếu phả này chép tiếp từ một phả cũ."
            >
              <input
                className="input"
                type="number"
                min={1}
                max={99}
                value={tree.rootGen}
                onChange={(e) => {
                  const rootGen = Math.trunc(Number(e.target.value));
                  if (rootGen >= 1 && rootGen <= 99) save({ rootGen });
                }}
              />
            </Field>
          </div>
        </section>
        <section>
          <h2>Phả ký</h2>
          <Text field="history" label="Lịch sử dòng họ" rows={12} />
          <Text field="rules" label="Tộc ước, gia huấn" rows={8} />
        </section>
      </div>
    </div>
  );
}

/** Hoành phi và câu đối như sẽ treo trên phả đồ. */
function Preview() {
  const tree = useTree();
  const antique = useStore((s) => s.settings.view.antique);
  const palette = paletteFor(antique, useDark());
  const { root } = relations(tree);
  if (!root) return null;
  const card = cardSize(false, false, antique);
  const plan = layout(tree, {
    mode: "descendants",
    rootId: root.id,
    horizontal: false,
    card,
    spouses: false,
    daughters: false,
    maxDepth: 1,
    collapsed: new Set(),
  });
  const altar = altarFor(tree, plan, card, false, antique)!;
  const { x, y, w, h } = altar.box;
  return (
    <svg
      className="altar"
      viewBox={`${x} ${y} ${w} ${h}`}
      width={w}
      role="img"
      aria-label="Hoành phi và câu đối trên phả đồ"
    >
      <AltarDrawing altar={altar} palette={palette} />
    </svg>
  );
}
