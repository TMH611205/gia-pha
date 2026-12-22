import { TriangleAlert } from "lucide-react";
import { useMemo } from "react";
import { review } from "../../core/check.ts";
import { isDeceased } from "../../core/dates.ts";
import { relations } from "../../core/relations.ts";
import type { Tree } from "../../core/types.ts";
import { branchNames } from "./Drawing.tsx";
import { set, useTree } from "./store.ts";

interface Group {
  name: string;
  M: number;
  F: number;
  living: number;
  /** Tuổi lúc mất, tính theo năm dương lịch. */
  ages: number[];
}

function summarize(tree: Tree) {
  const { gen, branch, blood } = relations(tree);
  const people = Object.values(tree.people);
  const tally = (name: string, list: typeof people): Group => ({
    name,
    M: list.filter((p) => p.gender === "M").length,
    F: list.filter((p) => p.gender === "F").length,
    living: list.filter((p) => !isDeceased(p)).length,
    ages: list.flatMap((p) =>
      p.birth?.y && p.death?.y && p.death.y >= p.birth.y
        ? p.death.y - p.birth.y
        : [],
    ),
  });
  const gens = [...new Set(gen.values())].sort((a, b) => a - b);
  return {
    all: tally("", people),
    blood: blood.size,
    generations: gens.map((g) =>
      tally(
        `Đời ${g}`,
        people.filter((p) => gen.get(p.id) === g),
      ),
    ),
    branches: branchNames(tree).map((name) =>
      tally(
        name,
        people.filter((p) => branch.get(p.id) === name),
      ),
    ),
  };
}

const mean = (list: number[]) =>
  list.length
    ? Math.round(list.reduce((sum, n) => sum + n, 0) / list.length)
    : undefined;

export function Stats() {
  const tree = useTree();
  const { all, blood, generations, branches } = useMemo(
    () => summarize(tree),
    [tree],
  );
  const { errors, missing } = useMemo(() => review(tree), [tree]);
  const total = all.M + all.F;
  const age = mean(all.ages);
  if (!total) return <p className="nothing">Phả chưa có ai để thống kê.</p>;
  return (
    <div className="scroll">
      <div className="page two">
        <section>
          <p className="summary">
            {tree.name} có <b>{total} người</b> trong{" "}
            <b>{generations.length} đời</b>. Trong đó <b>{blood}</b> người cùng
            huyết thống, <b>{total - blood}</b> người là dâu, rể và thông gia.{" "}
            <b>{all.living}</b> người còn sống, <b>{total - all.living}</b>{" "}
            người đã mất.
            {age !== undefined && (
              <>
                {" "}
                Người đã mất thọ trung bình <b>{age} tuổi</b>, tính trên{" "}
                {all.ages.length} người biết đủ năm sinh và năm mất.
              </>
            )}
          </p>
          <Table title="Theo đời" groups={generations} />
          {branches.length > 0 && <Table title="Theo chi" groups={branches} />}
        </section>
        <section className="aside review">
          <h2>Cần xem lại</h2>
          {errors.map((e, i) => (
            <button key={i} onClick={() => set({ selected: e.id })}>
              <TriangleAlert />
              <span>
                <b>{tree.people[e.id].name}</b>
                <small>{e.text}</small>
              </span>
            </button>
          ))}
          {!errors.length && (
            <p className="muted">Không thấy ngày tháng nào mâu thuẫn.</p>
          )}
          <h2>Còn thiếu</h2>
          {missing.map((m) => (
            <button
              key={m.label}
              onClick={() =>
                set({
                  tab: "people",
                  peopleFilter: m.label === LOOSE ? "loose" : m.label,
                })
              }
            >
              <span>{m.label}</span>
              <strong>{m.ids.length} người</strong>
            </button>
          ))}
          {!missing.length && <p className="muted">Hồ sơ nào cũng đủ.</p>}
        </section>
      </div>
    </div>
  );
}
const LOOSE = "Chưa nối vào cây";

/** Bảng số liệu có vạch vẽ ngay trong ô, nên số nào cũng đọc được mà không cần rê chuột. */
function Table({ title, groups }: { title: string; groups: Group[] }) {
  const most = Math.max(...groups.map((g) => g.M + g.F));
  const ages = groups.map((g) => mean(g.ages));
  const oldest = Math.max(1, ...ages.map((a) => a ?? 0));
  const width = (n: number, max: number) => ({ width: `${(n / max) * 100}%` });
  return (
    <table className="stats">
      <caption>
        <h2>{title}</h2>
        <span className="keys">
          <i style={{ background: "var(--M)" }} /> Nam
          <i style={{ background: "var(--F)" }} /> Nữ
        </span>
      </caption>
      <thead>
        <tr>
          <th />
          <th className="wide">Số người</th>
          <th>Nam</th>
          <th>Nữ</th>
          <th>Còn sống</th>
          <th className="wide">Tuổi thọ trung bình</th>
        </tr>
      </thead>
      <tbody>
        {groups.map((g, i) => {
          const life = ages[i];
          return (
            <tr key={g.name}>
              <th>{g.name}</th>
              <td className="wide">
                <span className="bar-cell">
                  <span className="track">
                    {g.M > 0 && <i className="M" style={width(g.M, most)} />}
                    {g.F > 0 && <i className="F" style={width(g.F, most)} />}
                  </span>
                  {g.M + g.F}
                </span>
              </td>
              <td>{g.M}</td>
              <td>{g.F}</td>
              <td>{g.living}</td>
              <td className="wide">
                {life !== undefined && (
                  <span className="bar-cell" title={`${g.ages.length} người`}>
                    <span className="track">
                      <i className="age" style={width(life, oldest)} />
                    </span>
                    {life}
                  </span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
