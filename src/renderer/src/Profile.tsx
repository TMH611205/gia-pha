import {
  ArrowUpToLine,
  Ellipsis,
  GitFork,
  MessagesSquare,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";
import {
  addDays,
  ageText,
  formatDate,
  isDeceased,
  lifeText,
  lunarText,
  memorialDay,
  occasions,
  solarText,
  weekday,
} from "../../core/dates.ts";
import { removePerson } from "../../core/edit.ts";
import { daysUntil } from "../../core/ics.ts";
import { today } from "../../core/lunar.ts";
import { relations } from "../../core/relations.ts";
import { FIELD_LABELS } from "../../core/types.ts";
import type { PDate, Person, TextField, Tree } from "../../core/types.ts";
import {
  commit,
  confirm,
  getState,
  set,
  show,
  useStore,
  useTree,
} from "./store.ts";
import type { Link } from "./store.ts";
import { Avatar, dateHint, Menu, Modal, photoUrl } from "./ui.tsx";

const addRelative = (to: string, as: Link["as"], gender?: "M" | "F") =>
  set({ dialog: { kind: "person", link: { to, as }, gender } });

export const editPerson = (person: Person) =>
  set({ dialog: { kind: "person", person } });

export async function deletePerson(person: Person) {
  const { tree } = getState();
  const kids = relations(tree!).children(person.id).length;
  const sure = await confirm(
    `Xóa ${person.name} khỏi phả?`,
    kids
      ? `${kids} người con vẫn còn trong phả nhưng không còn nối với người này. Có thể hoàn tác bằng Ctrl+Z.`
      : "Có thể hoàn tác bằng Ctrl+Z.",
    "Xóa",
  );
  if (!sure) return;
  commit(removePerson(getState().tree!, person.id));
  set({ selected: null });
}

/** Các người thân có thể thêm cho một người, bỏ vai đã có đủ. */
function relatives(person: Person): [string, Link["as"], ("M" | "F")?][] {
  return [
    ["Con", "child"],
    [person.gender === "M" ? "Vợ" : "Chồng", "spouse"],
    ...(person.father ? [] : ([["Cha", "father"]] as [string, Link["as"]][])),
    ...(person.mother ? [] : ([["Mẹ", "mother"]] as [string, Link["as"]][])),
    ...(person.father || person.mother
      ? ([["Anh, chị, em", "sibling"]] as [string, Link["as"]][])
      : []),
  ];
}

export function PersonActions({ id }: { id: string }) {
  const person = useTree().people[id];
  if (!person) return null;
  return (
    <>
      <button onClick={() => editPerson(person)}>
        <Pencil /> Sửa hồ sơ
      </button>
      {relatives(person).map(([label, as]) => (
        <button key={as} onClick={() => addRelative(id, as)}>
          <Plus /> Thêm {label.toLowerCase()}
        </button>
      ))}
      <hr />
      <button
        onClick={() =>
          set({
            root: id,
            ancestors: false,
            collapsed: new Set(),
            tab: "tree",
          })
        }
      >
        <GitFork /> Xem cây con cháu
      </button>
      <button onClick={() => set({ root: id, ancestors: true, tab: "tree" })}>
        <ArrowUpToLine /> Xem cây tổ tiên
      </button>
      <button onClick={() => set({ kin: { a: id }, tab: "kinship" })}>
        <MessagesSquare /> Xưng hô với người khác
      </button>
      <hr />
      <button className="danger" onClick={() => deletePerson(person)}>
        <Trash2 /> Xóa khỏi phả
      </button>
    </>
  );
}

const DETAILS: TextField[] = [
  "hanNom",
  "taboo",
  "courtesy",
  "pseudonym",
  "posthumous",
  "job",
  "education",
  "titles",
  "birthPlace",
  "hometown",
  "address",
  "phone",
  "email",
];

export function Profile() {
  const tree = useTree();
  const person = useStore((s) => s.tree?.people[s.selected ?? ""]);
  if (!person) return null;
  return <Panel key={person.id} tree={tree} person={person} />;
}

function Panel({ tree, person }: { tree: Tree; person: Person }) {
  const { gen, branch, blood, spouses, children, parents } = relations(tree);
  const [photo, setPhoto] = useState<number | null>(null);
  const { id, photos = [] } = person;
  const g = gen.get(id);
  const gone = isDeceased(person);
  const [portrait] = photos;
  const album =
    gone && person.grave
      ? [...photos, { file: person.grave, caption: "Phần mộ" }]
      : photos;
  const mates = spouses(id);
  const kids = children(id);
  const siblings = [
    ...new Set(parents(id).flatMap((p) => children(p.id))),
  ].filter((p) => p.id !== id);
  const place = [
    g !== undefined && `Đời ${g}`,
    branch.get(id),
    person.order && blood.has(id) && `con thứ ${person.order}`,
    person.adopted && "con nuôi",
  ].filter(Boolean);
  const facts = DETAILS.filter((f) => person[f]);

  return (
    <aside className="panel" aria-label={`Hồ sơ ${person.name}`}>
      <header>
        {portrait ? (
          <button
            className={`portrait ${gone ? "gone" : ""}`}
            aria-label="Xem ảnh lớn"
            onClick={() => setPhoto(0)}
          >
            <img src={photoUrl(tree.id, portrait.file)} alt="" />
          </button>
        ) : (
          <Avatar person={person} size={64} />
        )}
        <div>
          <h2>{person.name}</h2>
          <p>{place.join(", ") || "Chưa nối vào cây"}</p>
          <p>
            {[lifeText(person), ageText(person)].filter(Boolean).join(", ")}
          </p>
        </div>
        <button
          className="icon close"
          aria-label="Đóng hồ sơ"
          onClick={() => set({ selected: null })}
        >
          <X />
        </button>
      </header>
      <div className="row actions">
        <button className="btn" onClick={() => editPerson(person)}>
          <Pencil /> Sửa hồ sơ
        </button>
        <Menu label="Việc khác" className="btn" button={<Ellipsis />}>
          <PersonActions id={id} />
        </Menu>
      </div>

      <section className="add">
        <h3>Thêm người thân</h3>
        <div className="row wrap">
          {relatives(person).map(([label, as]) => (
            <button
              key={as}
              className="btn small"
              onClick={() => addRelative(id, as)}
            >
              <Plus /> {label}
            </button>
          ))}
        </div>
      </section>

      <Dates tree={tree} person={person} gone={gone} />

      <section>
        <h3>Gia đình</h3>
        <Kin label="Cha mẹ" people={parents(id)} />
        <Kin
          label={person.gender === "M" ? "Vợ" : "Chồng"}
          people={mates.map((m) => m.person)}
          note={(p) => {
            const { union } = mates.find((m) => m.person.id === p.id)!;
            const wed = formatDate(union.date);
            return [union.divorced && "đã ly hôn", wed && `cưới ${wed}`]
              .filter(Boolean)
              .join(", ");
          }}
        />
        <Kin label={`Con (${kids.length})`} people={kids} />
        <Kin label="Anh, chị, em" people={siblings} />
        {!parents(id).length && !mates.length && !kids.length && (
          <p className="muted">Chưa có ai. Dùng các nút ở trên để thêm.</p>
        )}
      </section>

      {facts.length > 0 && (
        <section>
          <h3>Thông tin khác</h3>
          <dl>
            {facts.map((f) => (
              <div key={f}>
                <dt>{FIELD_LABELS[f]}</dt>
                <dd>{person[f]}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {person.bio && (
        <section>
          <h3>Tiểu sử</h3>
          <p className="prose">{person.bio}</p>
        </section>
      )}
      {album.length > 0 && (
        <section>
          <h3>Ảnh</h3>
          <div className="photos">
            {album.map((p, i) => (
              <button
                key={p.file}
                aria-label={p.caption ?? `Ảnh ${i + 1}`}
                title={p.caption}
                onClick={() => setPhoto(i)}
              >
                <img src={photoUrl(tree.id, p.file)} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        </section>
      )}
      {photo !== null && album[photo] && (
        <Modal
          title={album[photo].caption ?? person.name}
          className="viewer"
          onClose={() => setPhoto(null)}
          footer={
            album.length > 1 && (
              <>
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    setPhoto((photo + album.length - 1) % album.length)
                  }
                >
                  Ảnh trước
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setPhoto((photo + 1) % album.length)}
                >
                  Ảnh sau
                </button>
              </>
            )
          }
        >
          <img
            src={photoUrl(tree.id, album[photo].file)}
            alt={album[photo].caption ?? person.name}
          />
        </Modal>
      )}
    </aside>
  );
}

function Dates({
  tree,
  person,
  gone,
}: {
  tree: Tree;
  person: Person;
  gone: boolean;
}) {
  const day = gone ? memorialDay(person) : undefined;
  const now = today();
  const [next] = gone
    ? occasions(
        { ...tree, people: { [person.id]: person }, events: [] },
        now,
        addDays(now, 400),
      )
    : [];
  const left = next && daysUntil(next.date, now);
  const line = (label: string, date?: PDate) =>
    date && (
      <div>
        <dt>{label}</dt>
        <dd>
          {formatDate(date)}
          <small>{dateHint(date).text}</small>
        </dd>
      </div>
    );
  if (!person.birth && !gone) return null;
  return (
    <section>
      <h3>Ngày tháng</h3>
      <dl>
        {line("Sinh", person.birth)}
        {line("Mất", person.death)}
        {gone && !person.death && (
          <div>
            <dt>Mất</dt>
            <dd>Chưa rõ ngày</dd>
          </div>
        )}
        {day && (
          <div>
            <dt>Ngày giỗ</dt>
            <dd>
              {lunarText(day)} âm lịch
              {next && (
                <small>
                  Sắp tới: {weekday(next.date)}, {solarText(next.date)}
                  {left === 0 ? ", hôm nay" : `, còn ${left} ngày`}
                </small>
              )}
            </dd>
          </div>
        )}
        {person.burial && (
          <div>
            <dt>An táng</dt>
            <dd>{person.burial}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}

function Kin(props: {
  label: string;
  people: Person[];
  note?: (p: Person) => string;
}) {
  if (!props.people.length) return null;
  return (
    <div className="kin">
      <h4>{props.label}</h4>
      {props.people.map((p) => (
        <button key={p.id} onClick={() => show(p.id)}>
          <Avatar person={p} size={30} />
          <span>
            <b>{p.name}</b>
            <small>
              {[lifeText(p), props.note?.(p)].filter(Boolean).join(", ")}
            </small>
          </span>
        </button>
      ))}
    </div>
  );
}
