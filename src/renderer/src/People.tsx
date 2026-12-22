import { ArrowDown, ArrowUp, Search, UserPlus, X } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  formatDate,
  isDeceased,
  lunarText,
  memorialDay,
} from "../../core/dates.ts";
import { review } from "../../core/check.ts";
import { relations } from "../../core/relations.ts";
import type { Person } from "../../core/types.ts";
import { branchNames } from "./Drawing.tsx";
import { set, useStore, useTree } from "./store.ts";
import { Avatar, findPeople } from "./ui.tsx";

type Column = "name" | "gen" | "branch" | "birth" | "death" | "gio";
const PAGE = 150;

const dateKey = (p: Person, key: "birth" | "death") => {
  const date = p[key];
  return date?.y ? date.y * 400 + (date.m ?? 0) * 31 + (date.d ?? 0) : Infinity;
};

export function People() {
  const tree = useTree();
  const selected = useStore((s) => s.selected);
  const special = useStore((s) => s.peopleFilter);
  const [query, setQuery] = useState("");
  const [gen, setGen] = useState("");
  const [branch, setBranch] = useState("");
  const [state, setState] = useState("");
  const [sort, setSort] = useState<[Column, 1 | -1]>(["gen", 1]);
  const [limit, setLimit] = useState(PAGE);
  const text = useDeferredValue(query);
  const rel = relations(tree);

  const missing = useMemo(() => review(tree).missing, [tree]);
  const only = useMemo(() => {
    if (!special) return null;
    if (special === "loose")
      return {
        label: "Chưa nối vào cây",
        ids: Object.keys(tree.people).filter((id) => !rel.gen.has(id)),
      };
    return missing.find((m) => m.label === special) ?? null;
  }, [special, missing, tree, rel]);

  const rows = useMemo(() => {
    const ids = only && new Set(only.ids);
    const list = findPeople(
      tree,
      text,
      (p) =>
        (!ids || ids.has(p.id)) &&
        (!gen || String(rel.gen.get(p.id)) === gen) &&
        (!branch || rel.branch.get(p.id) === branch) &&
        (!state ||
          (state === "M" || state === "F"
            ? p.gender === state
            : isDeceased(p) === (state === "mat"))),
    );
    const [column, way] = sort;
    const given = (p: Person) => p.name.trim().split(/\s+/).reverse().join(" ");
    const keys: Record<Column, (p: Person) => string | number> = {
      name: given,
      gen: (p) => rel.gen.get(p.id) ?? Infinity,
      branch: (p) => rel.branch.get(p.id) ?? "\uffff",
      birth: (p) => dateKey(p, "birth"),
      death: (p) => dateKey(p, "death"),
      gio: (p) => {
        const day = isDeceased(p) && memorialDay(p);
        return day ? day.m * 31 + day.d : Infinity;
      },
    };
    const key = keys[column];
    return list
      .map((p) => ({ p, k: key(p) }))
      .sort((a, b) =>
        a.k === b.k
          ? 0
          : way *
            (typeof a.k === "string"
              ? a.k.localeCompare(String(b.k), "vi")
              : a.k < (b.k as number)
                ? -1
                : 1),
      )
      .map((x) => x.p);
  }, [tree, rel, only, text, gen, branch, state, sort]);

  useEffect(() => setLimit(PAGE), [rows]);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const watcher = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && setLimit((n) => n + PAGE),
      { rootMargin: "600px" },
    );
    if (end.current) watcher.observe(end.current);
    return () => watcher.disconnect();
  }, [limit, rows]);

  const gens = [...new Set(rel.gen.values())].sort((a, b) => a - b);
  const filtered = !!(query || gen || branch || state || only);
  const clear = () => {
    setQuery("");
    setGen("");
    setBranch("");
    setState("");
    set({ peopleFilter: "" });
  };
  const head = (column: Column, label: string) => {
    const [now, way] = sort;
    return (
      <th
        aria-sort={
          now === column ? (way === 1 ? "ascending" : "descending") : undefined
        }
      >
        <button
          onClick={() =>
            setSort([column, now === column && way === 1 ? -1 : 1])
          }
        >
          {label}
          {now === column && (way === 1 ? <ArrowUp /> : <ArrowDown />)}
        </button>
      </th>
    );
  };
  const nameOf = (id?: string) => (id ? tree.people[id].name : "");

  return (
    <>
      <div className="toolbar">
        <div className="search-box">
          <Search />
          <input
            aria-label="Tìm trong danh sách"
            placeholder="Tìm tên, không cần dấu"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          className="input"
          aria-label="Lọc theo đời"
          value={gen}
          onChange={(e) => setGen(e.target.value)}
        >
          <option value="">Mọi đời</option>
          {gens.map((g) => (
            <option key={g} value={g}>
              Đời {g}
            </option>
          ))}
        </select>
        {branchNames(tree).length > 0 && (
          <select
            className="input"
            aria-label="Lọc theo chi"
            value={branch}
            onChange={(e) => setBranch(e.target.value)}
          >
            <option value="">Mọi chi</option>
            {branchNames(tree).map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
        )}
        <select
          className="input"
          aria-label="Lọc theo tình trạng"
          value={state}
          onChange={(e) => setState(e.target.value)}
        >
          <option value="">Tất cả</option>
          <option value="song">Còn sống</option>
          <option value="mat">Đã mất</option>
          <option value="M">Nam</option>
          <option value="F">Nữ</option>
        </select>
        {only && (
          <button
            className="btn chosen"
            onClick={() => set({ peopleFilter: "" })}
            title="Bỏ lọc này"
          >
            {only.label} <X />
          </button>
        )}
        <span className="muted" role="status">
          {rows.length} người
        </span>
        <span className="space" />
        <button
          className="btn primary"
          onClick={() => set({ dialog: { kind: "person" } })}
        >
          <UserPlus /> Thêm người
        </button>
      </div>
      <div className="scroll">
        <table className="people">
          <thead>
            <tr>
              {head("name", "Họ và tên")}
              {head("gen", "Đời")}
              {head("branch", "Chi")}
              {head("birth", "Sinh")}
              {head("death", "Mất")}
              {head("gio", "Ngày giỗ")}
              <th>Cha, mẹ</th>
              <th>Vợ, chồng</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, limit).map((p) => {
              const day = isDeceased(p) ? memorialDay(p) : undefined;
              return (
                <tr
                  key={p.id}
                  aria-selected={p.id === selected}
                  onClick={() => set({ selected: p.id })}
                  onDoubleClick={() =>
                    set({ dialog: { kind: "person", person: p } })
                  }
                >
                  <td>
                    <button className="name">
                      <Avatar person={p} size={30} />
                      {p.name}
                    </button>
                  </td>
                  <td>{rel.gen.get(p.id)}</td>
                  <td>{rel.branch.get(p.id)}</td>
                  <td>{formatDate(p.birth)}</td>
                  <td>{formatDate(p.death) || (isDeceased(p) && "chưa rõ")}</td>
                  <td>{day && lunarText(day)}</td>
                  <td>
                    {[nameOf(p.father), nameOf(p.mother)]
                      .filter(Boolean)
                      .join(", ")}
                  </td>
                  <td>
                    {rel
                      .spouses(p.id)
                      .map((s) => s.person.name)
                      .join(", ")}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!rows.length && (
          <div className="nothing">
            <p>
              {filtered
                ? "Không có ai khớp với điều kiện lọc."
                : "Phả chưa có ai."}
            </p>
            {filtered && (
              <button className="btn" onClick={clear}>
                Bỏ mọi điều kiện lọc
              </button>
            )}
          </div>
        )}
        {rows.length > limit && <div ref={end} />}
      </div>
    </>
  );
}
