import { ArrowUp, ImagePlus, Star, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  dateError,
  formatDate,
  isDeceased,
  parseDate,
} from "../../core/dates.ts";
import {
  addParent,
  marry,
  nextId,
  savePerson,
  wouldLoop,
} from "../../core/edit.ts";
import { relations } from "../../core/relations.ts";
import { FIELD_LABELS } from "../../core/types.ts";
import type {
  Gender,
  Person,
  TextField,
  Tree,
  Union,
} from "../../core/types.ts";
import {
  api,
  attempt,
  commit,
  confirm,
  getState,
  set,
  show,
  toast,
  useTree,
} from "./store.ts";
import type { Dialog, Link } from "./store.ts";
import {
  Check,
  cleanDate,
  DateField,
  Field,
  Modal,
  PersonPicker,
  photoUrl,
  Seg,
} from "./ui.tsx";

const GROUPS: { title: string; fields: TextField[] }[] = [
  {
    title: "Tên chữ Hán Nôm, tên húy, tên tự, tên hiệu, tên thụy",
    fields: ["hanNom", "taboo", "courtesy", "pseudonym", "posthumous"],
  },
  {
    title: "Nghề nghiệp, học vấn, công đức",
    fields: ["job", "education", "titles"],
  },
  {
    title: "Quê quán, liên hệ",
    fields: ["birthPlace", "hometown", "address", "phone", "email"],
  },
];

const ROLE: Record<Link["as"], (target: Person) => string> = {
  father: () => "Thêm cha cho",
  mother: () => "Thêm mẹ cho",
  spouse: (t) => (t.gender === "M" ? "Thêm vợ cho" : "Thêm chồng cho"),
  child: () => "Thêm con cho",
  sibling: () => "Thêm anh, chị, em cho",
};

/** Họ và chữ lót, để con cháu trong họ khỏi phải gõ lại. */
const familyPart = (name = "") => {
  const words = name.trim().split(/\s+/);
  return words.length > 1 ? `${words.slice(0, -1).join(" ")} ` : "";
};

/** Hồ sơ trống, điền sẵn những gì suy ra được từ người thân. */
function blank(tree: Tree, link?: Link, gender?: Gender): Person {
  const draft: Person = { id: nextId(tree), name: "", gender: gender ?? "M" };
  if (!link) return draft;
  const { spouses, children } = relations(tree);
  const target = tree.people[link.to];
  if (link.as === "spouse") draft.gender = target.gender === "M" ? "F" : "M";
  if (link.as === "father" || link.as === "mother") {
    draft.gender = link.as === "father" ? "M" : "F";
    if (link.as === "father") draft.name = familyPart(target.name);
  }
  if (link.as === "child") {
    const mates = spouses(target.id);
    const other = mates.length === 1 ? mates[0].person.id : undefined;
    const isFather = target.gender === "M";
    draft.father = isFather ? target.id : other;
    draft.mother = isFather ? other : target.id;
  }
  if (link.as === "sibling") {
    draft.father = target.father;
    draft.mother = target.mother;
  }
  if (link.as === "child" || link.as === "sibling") {
    draft.name = familyPart(tree.people[draft.father ?? ""]?.name);
    const up = draft.father ?? draft.mother;
    const orders = up ? children(up).map((c, i) => c.order ?? i + 1) : [];
    draft.order = Math.max(0, ...orders) + 1;
  }
  return draft;
}

/** Thu nhỏ ảnh và đổi sang JPEG ngay trong giao diện. */
async function toJpeg(file: File): Promise<Uint8Array> {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error(
      `Không đọc được ảnh “${file.name}”. Hãy dùng ảnh JPG, PNG hoặc WebP.`,
    );
  });
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round(image.width * scale)),
    Math.max(1, Math.round(image.height * scale)),
  );
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const blob = await canvas.convertToBlob({
    type: "image/jpeg",
    quality: 0.86,
  });
  return new Uint8Array(await blob.arrayBuffer());
}

type Mate = Union & { wed: string };
type Patch = Partial<Person> | ((draft: Person) => Partial<Person>);

export function PersonForm(props: Extract<Dialog, { kind: "person" }>) {
  const { person, link } = props;
  const tree = useTree();
  const target = link && tree.people[link.to];
  const [first] = useState(() => person ?? blank(tree, link, props.gender));
  const [draft, setDraft] = useState(first);
  const [gone, setGone] = useState(isDeceased(first));
  const [mates, setMates] = useState<Mate[]>(() =>
    tree.unions
      .filter((u) => u.a === first.id || u.b === first.id)
      .map((u) => ({ ...u, wed: formatDate(u.date) })),
  );
  const [source, setSource] = useState<"new" | "known">("new");
  const [known, setKnown] = useState<string>();
  const [problem, setProblem] = useState("");
  const dirty = draft !== first || gone !== isDeceased(first) || !!known;
  const saved = useRef(false);
  const name = useRef<HTMLInputElement>(null);
  const put = (patch: Patch) => {
    setDraft((d) => ({
      ...d,
      ...(typeof patch === "function" ? patch(d) : patch),
    }));
    setProblem("");
  };

  useEffect(() => {
    // Con trỏ ở cuối phần họ đã điền sẵn.
    const { length } = name.current?.value ?? "";
    name.current?.focus();
    name.current?.setSelectionRange(length, length);
  }, []);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty && !saved.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const close = async () => {
    if (
      dirty &&
      !(await confirm(
        "Bỏ những gì vừa nhập?",
        "Hồ sơ này chưa được lưu.",
        "Bỏ, không lưu",
      ))
    )
      return;
    set({ dialog: null });
  };

  /** Phả sau khi lưu biểu mẫu, hoặc lý do chưa lưu được. */
  const build = (): { tree: Tree; id: string } | string => {
    if (source === "known") {
      if (!known || !link || !target) return "Hãy chọn một người.";
      return { tree: join(tree, known, link, target), id: known };
    }
    const clean: Person = {
      ...draft,
      name: draft.name.trim().replace(/\s+/g, " "),
      birth: cleanDate(draft.birth),
      death: gone ? cleanDate(draft.death) : undefined,
      deceased: gone || undefined,
      burial: gone ? draft.burial : undefined,
      grave: gone ? draft.grave : undefined,
    };
    if (!clean.name) return "Hãy nhập họ và tên.";
    const wrong = dateError(clean.birth) ?? dateError(clean.death);
    if (wrong) return wrong;
    const unions: Union[] = [];
    for (const { wed, ...u } of mates) {
      const date = parseDate(wed);
      if (wed.trim() && !date) return `Không đọc được ngày cưới “${wed}”.`;
      unions.push({ ...u, date });
    }
    const mine = (u: Union) => u.a === clean.id || u.b === clean.id;
    let next = savePerson(
      { ...tree, unions: [...tree.unions.filter((u) => !mine(u)), ...unions] },
      clean,
    );
    if (link && target) {
      if (link.as === "spouse") next = marry(next, target.id, clean.id);
      if (link.as === "father" || link.as === "mother")
        next = addParent(next, target.id, clean.id);
    }
    return { tree: next, id: clean.id };
  };

  const submit = (again = false) => {
    const result = build();
    if (typeof result === "string") return setProblem(result);
    saved.current = true;
    commit(result.tree);
    show(result.id);
    if (again && link) {
      toast(`Đã thêm ${result.tree.people[result.id].name}.`);
      set({
        dialog: { ...getState().dialog!, ...{ link: { ...link } } } as Dialog,
      });
    } else set({ dialog: null });
  };

  const isParent = link?.as === "father" || link?.as === "mother";
  const title = person
    ? "Sửa hồ sơ"
    : target
      ? `${ROLE[link.as](target)} ${target.name}`
      : "Thêm người";
  return (
    <Modal
      title={title}
      className="person-form"
      onClose={close}
      onSubmit={() => submit()}
      footer={
        <>
          {problem && (
            <p className="error" role="alert">
              {problem}
            </p>
          )}
          <span className="space" />
          <button type="button" className="btn" onClick={close}>
            Hủy
          </button>
          {(link?.as === "child" || link?.as === "sibling") &&
            source === "new" && (
              <button
                type="button"
                className="btn"
                onClick={() => submit(true)}
              >
                Lưu và thêm người nữa
              </button>
            )}
          <button className="btn primary">Lưu</button>
        </>
      }
    >
      {link && target && Object.keys(tree.people).length > 1 && (
        <Seg
          label="Thêm từ đâu"
          value={source}
          options={[
            { value: "new", label: "Người mới" },
            { value: "known", label: "Người đã có trong phả" },
          ]}
          onChange={setSource}
        />
      )}
      {source === "known" && link && target ? (
        <Field
          label={`Chọn người, ${ROLE[link.as](target).toLowerCase()} ${target.name}`}
        >
          <PersonPicker
            label="Chọn người đã có"
            value={known}
            onChange={setKnown}
            accept={(p) => canJoin(tree, p, link, target)}
          />
        </Field>
      ) : (
        <>
          <div className="columns">
            <Photos draft={draft} gone={gone} put={put} />
            <div>
              <div className="row">
                <Field label="Họ và tên" className="grow">
                  <input
                    ref={name}
                    className="input big"
                    value={draft.name}
                    onChange={(e) => put({ name: e.target.value })}
                  />
                </Field>
                <div className="field">
                  <span>Giới tính</span>
                  <Seg
                    label="Giới tính"
                    value={draft.gender}
                    options={[
                      { value: "M", label: "Nam" },
                      { value: "F", label: "Nữ" },
                    ]}
                    onChange={(gender) => !isParent && put({ gender })}
                  />
                </div>
              </div>
              <DateField
                label="Ngày sinh"
                value={draft.birth}
                onChange={(birth) => put({ birth })}
              />
              <div className="field">
                <span>Tình trạng</span>
                <Seg
                  label="Tình trạng"
                  value={gone ? "mat" : "song"}
                  options={[
                    { value: "song", label: "Còn sống" },
                    { value: "mat", label: "Đã mất" },
                  ]}
                  onChange={(v) => {
                    setGone(v === "mat");
                    // Ngày mất thường nhớ theo ngày giỗ, tức âm lịch.
                    if (v === "mat" && !draft.death)
                      put({ death: { lunar: true } });
                  }}
                />
              </div>
              {gone && (
                <>
                  <DateField
                    label="Ngày mất"
                    value={draft.death}
                    onChange={(death) => put({ death })}
                  />
                  <TextInput field="burial" draft={draft} put={put} />
                  <GravePhoto file={draft.grave} put={put} />
                </>
              )}
              {link?.as !== "spouse" &&
                !isParent &&
                Object.keys(tree.people).some((id) => id !== draft.id) && (
                  <Parents draft={draft} put={put} tree={tree} />
                )}
            </div>
          </div>
          {mates.length > 0 && (
            <Marriages
              id={draft.id}
              mates={mates}
              setMates={(m) => {
                setMates(m);
                put({});
              }}
            />
          )}
          {GROUPS.map(({ title, fields }) => (
            <Group
              key={title}
              title={title}
              open={fields.some((f) => first[f])}
            >
              <div className="grid">
                {fields.map((f) => (
                  <TextInput key={f} field={f} draft={draft} put={put} />
                ))}
              </div>
            </Group>
          ))}
          <Group
            title="Tiểu sử, đứng đầu chi"
            open={!!(first.bio || first.branch)}
          >
            <Field label={FIELD_LABELS.bio}>
              <textarea
                className="input"
                rows={5}
                value={draft.bio ?? ""}
                onChange={(e) => put({ bio: e.target.value || undefined })}
              />
            </Field>
            <Field
              label={FIELD_LABELS.branch}
              hint="Ghi tên chi, ví dụ “Chi hai”. Con cháu người này sẽ được tính vào chi đó."
            >
              <input
                className="input"
                value={draft.branch ?? ""}
                onChange={(e) => put({ branch: e.target.value || undefined })}
              />
            </Field>
          </Group>
        </>
      )}
    </Modal>
  );
}

function Group(props: { title: string; open: boolean; children: ReactNode }) {
  return (
    <details open={props.open}>
      <summary>{props.title}</summary>
      {props.children}
    </details>
  );
}

function TextInput(props: {
  field: TextField;
  draft: Person;
  put: (patch: Partial<Person>) => void;
}) {
  const { field, draft, put } = props;
  return (
    <Field label={FIELD_LABELS[field]}>
      <input
        className="input"
        value={draft[field] ?? ""}
        onChange={(e) => put({ [field]: e.target.value || undefined })}
      />
    </Field>
  );
}

function Parents(props: {
  tree: Tree;
  draft: Person;
  put: (patch: Partial<Person>) => void;
}) {
  const { tree, draft, put } = props;
  const { spouses } = relations(tree);
  const pick = (key: "father" | "mother", gender: Gender) => (
    <div className="field">
      <span>{gender === "M" ? "Cha" : "Mẹ"}</span>
      <PersonPicker
        label={gender === "M" ? "Cha" : "Mẹ"}
        value={draft[key]}
        placeholder="Chưa rõ"
        accept={(p) => p.gender === gender && !wouldLoop(tree, draft.id, p.id)}
        onChange={(id) => {
          const other = key === "father" ? "mother" : "father";
          const mates = id ? spouses(id) : [];
          put({
            [key]: id,
            ...(id && !draft[other] && mates.length === 1
              ? { [other]: mates[0].person.id }
              : {}),
          });
        }}
      />
    </div>
  );
  const wives = draft.father ? spouses(draft.father) : [];
  return (
    <>
      <div className="grid">
        {pick("father", "M")}
        {pick("mother", "F")}
      </div>
      {wives.length > 1 && !draft.mother && (
        <p className="row wrap hint">
          Con bà nào?
          {wives.map(({ person }) => (
            <button
              key={person.id}
              type="button"
              className="btn small"
              onClick={() => put({ mother: person.id })}
            >
              {person.name}
            </button>
          ))}
        </p>
      )}
      <div className="row">
        <Field label="Con thứ mấy" className="tiny">
          <input
            className="input"
            inputMode="numeric"
            value={draft.order ?? ""}
            onChange={(e) =>
              put({
                order:
                  Number(e.target.value.replace(/\D/g, "").slice(0, 2)) ||
                  undefined,
              })
            }
          />
        </Field>
        <Check
          checked={!!draft.adopted}
          onChange={(adopted) => put({ adopted: adopted || undefined })}
        >
          Con nuôi
        </Check>
      </div>
    </>
  );
}

function Marriages(props: {
  id: string;
  mates: Mate[];
  setMates: (mates: Mate[]) => void;
}) {
  const { people } = useTree();
  const { id, mates, setMates } = props;
  const edit = (i: number, patch: Partial<Mate>) =>
    setMates(mates.map((m, j) => (i === j ? { ...m, ...patch } : m)));
  return (
    <Group
      title={people[id]?.gender === "F" ? "Chồng" : "Vợ"}
      open={mates.length > 1}
    >
      {mates.map((m, i) => {
        const other = people[m.a === id ? m.b : m.a];
        return (
          <div className="row mate" key={other.id}>
            <b className="grow">{other.name}</b>
            <input
              className="input"
              aria-label={`Ngày cưới với ${other.name}`}
              placeholder="Ngày cưới, ví dụ 12/3/1975"
              value={m.wed}
              onChange={(e) => edit(i, { wed: e.target.value })}
            />
            <Check
              checked={!!m.divorced}
              onChange={(divorced) =>
                edit(i, { divorced: divorced || undefined })
              }
            >
              Đã ly hôn
            </Check>
            {i > 0 && (
              <button
                type="button"
                className="icon"
                aria-label={`Xếp ${other.name} lên trước`}
                title="Xếp lên trước"
                onClick={() =>
                  setMates(mates.toSpliced(i - 1, 2, mates[i], mates[i - 1]))
                }
              >
                <ArrowUp />
              </button>
            )}
            <button
              type="button"
              className="icon"
              aria-label={`Bỏ quan hệ với ${other.name}`}
              title="Bỏ quan hệ vợ chồng"
              onClick={() => setMates(mates.toSpliced(i, 1))}
            >
              <Trash2 />
            </button>
          </div>
        );
      })}
    </Group>
  );
}

function Photos(props: {
  draft: Person;
  gone: boolean;
  put: (patch: Patch) => void;
}) {
  const { draft, put } = props;
  const tree = useTree();
  const photos = draft.photos ?? [];
  const input = useRef<HTMLInputElement>(null);
  const add = async (files: File[]) => {
    for (const file of files)
      await attempt(async () => {
        const saved = await api.addPhoto(tree.id, await toJpeg(file));
        put(({ photos = [] }) =>
          photos.some((p) => p.file === saved)
            ? {}
            : { photos: [...photos, { file: saved }] },
        );
      });
  };
  return (
    <div
      className="photo-box"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        void add([...e.dataTransfer.files]);
      }}
    >
      <button
        type="button"
        className={`portrait ${props.gone ? "gone" : ""}`}
        onClick={() => input.current?.click()}
      >
        {photos[0] ? (
          <img src={photoUrl(tree.id, photos[0].file)} alt="Ảnh chân dung" />
        ) : (
          <>
            <ImagePlus />
            Thêm ảnh
          </>
        )}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          void add([...(e.target.files ?? [])]);
          e.target.value = "";
        }}
      />
      {photos.map((p, i) => (
        <div className="photo-row" key={p.file}>
          <img src={photoUrl(tree.id, p.file)} alt="" />
          <input
            className="input"
            aria-label={`Chú thích ảnh ${i + 1}`}
            placeholder="Chú thích"
            value={p.caption ?? ""}
            onChange={(e) =>
              put({
                photos: photos.with(i, {
                  ...p,
                  caption: e.target.value || undefined,
                }),
              })
            }
          />
          {i > 0 && (
            <button
              type="button"
              className="icon"
              aria-label="Dùng làm ảnh chân dung"
              title="Dùng làm ảnh chân dung"
              onClick={() =>
                put({ photos: [p, ...photos.filter((x) => x !== p)] })
              }
            >
              <Star />
            </button>
          )}
          <button
            type="button"
            className="icon"
            aria-label="Bỏ ảnh"
            title="Bỏ ảnh"
            onClick={() => {
              const rest = photos.filter((x) => x !== p);
              put({ photos: rest.length ? rest : undefined });
            }}
          >
            <Trash2 />
          </button>
        </div>
      ))}
    </div>
  );
}

function GravePhoto(props: {
  file?: string;
  put: (patch: Partial<Person>) => void;
}) {
  const { file, put } = props;
  const tree = useTree();
  const input = useRef<HTMLInputElement>(null);
  const pick = (picked?: File) =>
    picked &&
    attempt(async () =>
      put({ grave: await api.addPhoto(tree.id, await toJpeg(picked)) }),
    );
  return (
    <div className="field">
      <span>Ảnh phần mộ</span>
      <div className="row grave">
        {file && <img src={photoUrl(tree.id, file)} alt="Ảnh phần mộ" />}
        <button
          type="button"
          className="btn small"
          onClick={() => input.current?.click()}
        >
          <ImagePlus /> {file ? "Đổi ảnh mộ" : "Thêm ảnh mộ"}
        </button>
        {file && (
          <button
            type="button"
            className="icon"
            aria-label="Bỏ ảnh mộ"
            title="Bỏ ảnh mộ"
            onClick={() => put({ grave: undefined })}
          >
            <Trash2 />
          </button>
        )}
        <input
          ref={input}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            void pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
    </div>
  );
}

// ---------- Nối với người đã có ----------

function canJoin(tree: Tree, p: Person, link: Link, target: Person): boolean {
  if (p.id === target.id) return false;
  const { spouses } = relations(tree);
  switch (link.as) {
    case "spouse":
      return !spouses(target.id).some((s) => s.person.id === p.id);
    case "father":
    case "mother":
      return (
        p.gender === (link.as === "father" ? "M" : "F") &&
        !wouldLoop(tree, target.id, p.id)
      );
    case "child":
      return (
        !p[target.gender === "M" ? "father" : "mother"] &&
        !wouldLoop(tree, p.id, target.id)
      );
    case "sibling":
      return (
        !p.father &&
        !p.mother &&
        ![target.father, target.mother].some(
          (up) => up && wouldLoop(tree, p.id, up),
        )
      );
  }
}

function join(tree: Tree, id: string, link: Link, target: Person): Tree {
  const person = tree.people[id];
  switch (link.as) {
    case "spouse":
      return marry(tree, target.id, id);
    case "father":
    case "mother":
      return addParent(tree, target.id, id);
    case "child":
      return addParent(tree, id, target.id);
    case "sibling":
      return savePerson(tree, {
        ...person,
        father: target.father,
        mother: target.mother,
      });
  }
}
