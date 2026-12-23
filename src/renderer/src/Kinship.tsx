import { ArrowLeftRight } from "lucide-react";
import { useMemo } from "react";
import { isDeceased } from "../../core/dates.ts";
import { kinship, selfWord } from "../../core/kinship.ts";
import type { Region, Step } from "../../core/kinship.ts";
import type { Layout } from "../../core/layout.ts";
import type { Person } from "../../core/types.ts";
import { cardPath, cardSize, DARK, Drawing, LIGHT } from "./Drawing.tsx";
import { TEXT_FONT } from "./fonts.ts";
import { getState, saveSettings, set, useStore, useTree } from "./store.ts";
import { photoUrl, PersonPicker, Seg, useDark } from "./ui.tsx";

const REGIONS: { value: Region; label: string }[] = [
  { value: "bac", label: "Miền Bắc" },
  { value: "nam", label: "Miền Nam" },
];

export function Kinship() {
  const tree = useTree();
  const kin = useStore((s) => s.kin);
  const region = useStore((s) => s.settings.region);
  const [a, b] = [tree.people[kin.a ?? ""], tree.people[kin.b ?? ""]];
  const pick = (patch: typeof kin) =>
    set({ kin: { ...getState().kin, ...patch } });
  return (
    <div className="scroll">
      <div className="page kinship">
        <div className="pair">
          <div className="field">
            <span>Người này</span>
            <PersonPicker
              label="Người này"
              value={a?.id}
              onChange={(id) => pick({ a: id })}
              accept={(p) => p.id !== b?.id}
            />
          </div>
          <button
            className="icon"
            aria-label="Đổi chỗ hai người"
            title="Đổi chỗ hai người"
            onClick={() => set({ kin: { a: b?.id, b: a?.id } })}
          >
            <ArrowLeftRight />
          </button>
          <div className="field">
            <span>Gọi người kia là gì?</span>
            <PersonPicker
              label="Người kia"
              value={b?.id}
              onChange={(id) => pick({ b: id })}
              accept={(p) => p.id !== a?.id}
            />
          </div>
          <Seg
            label="Cách gọi theo vùng"
            value={region}
            options={REGIONS}
            onChange={(value) => void saveSettings({ region: value })}
          />
        </div>
        {a && b ? (
          <Answer a={a} b={b} region={region} />
        ) : (
          <p className="nothing">
            Chọn hai người để biết vai vế, cách gọi nhau và đường họ hàng nối
            hai người.
          </p>
        )}
      </div>
    </div>
  );
}

function Answer({ a, b, region }: { a: Person; b: Person; region: Region }) {
  const tree = useTree();
  const there = kinship(tree, a.id, b.id, region);
  const back = kinship(tree, b.id, a.id, region);
  if (!there || !back)
    return (
      <p className="nothing">
        Trong phả chưa có quan hệ nào nối {a.name} với {b.name}.
      </p>
    );
  const say = (from: Person, to: Person, call: string, answer: string) =>
    call && (
      <p>
        {from.name} gọi {to.name} là <b>{call}</b>
        {answer && (
          <>
            , xưng <b>{selfWord(answer, region)}</b>
          </>
        )}
        .
      </p>
    );
  return (
    <>
      <div className="answer" aria-live="polite">
        <h1>
          {b.name} là <strong>{there.term}</strong> của {a.name}
        </h1>
        {say(a, b, there.call, back.call)}
        {say(b, a, back.call, there.call)}
        {!there.call && !back.call && (
          <p>Hai bên không có lệ xưng hô cố định, thường gọi nhau theo tuổi.</p>
        )}
        {there.note && <p className="muted">{there.note}</p>}
      </div>
      <Path path={there.path} />
    </>
  );
}

const CARD = cardSize(false, false);
const GAP = { x: 30, y: 58 };

/** Đường nối hai người: lên một bậc là cha mẹ, xuống một bậc là con, ngang là vợ chồng. */
function route(path: Step[]) {
  let [x, y] = [0, 0];
  const nodes = path.map(({ id, via }, i) => {
    if (i) {
      const rise = via === "con" ? 1 : via === "cha" || via === "mẹ" ? -1 : 0;
      x += (CARD.w + GAP.x) * (rise ? 0.5 : 1);
      y += rise * (CARD.h + GAP.y);
    }
    return {
      key: String(i),
      id,
      x,
      y,
      depth: i,
      spouse: false,
      hidden: 0,
      hasChildren: false,
    };
  });
  const links = nodes.slice(1).map((n, i) => {
    const before = nodes[i];
    const flat = n.y === before.y;
    const [up, down] = n.y < before.y ? [n, before] : [before, n];
    const mid = (up.y + down.y) / 2;
    return {
      key: n.key,
      id: n.id,
      parent: up.id,
      flat,
      d: flat
        ? `M${before.x + CARD.w / 2} ${n.y}H${n.x - CARD.w / 2}`
        : `M${up.x} ${up.y + CARD.h / 2}V${mid}H${down.x}V${down.y - CARD.h / 2}`,
      dashed: false,
      text: { x: (n.x + before.x) / 2, y: (flat ? n.y : mid) - 7 },
      via: path[i + 1].via,
    };
  });
  const ys = nodes.map((n) => n.y);
  const pad = 10;
  const top = Math.min(...ys) - CARD.h / 2 - pad;
  const plan: Layout = {
    nodes,
    edges: links.filter((l) => !l.flat),
    marriages: links.filter((l) => l.flat),
    rows: [],
    box: {
      x: -CARD.w / 2 - pad,
      y: top,
      w: x + CARD.w + pad * 2,
      h: Math.max(...ys) + CARD.h / 2 + pad - top,
    },
  };
  return { plan, links };
}

function Path({ path }: { path: Step[] }) {
  const tree = useTree();
  const palette = useDark() ? DARK : LIGHT;
  const colorBy = useStore((s) => s.settings.view.colorBy);
  const { plan, links } = useMemo(() => route(path), [path]);
  const { box, nodes } = plan;
  const ends = [nodes[0], nodes.at(-1)!];
  return (
    <svg
      className="path"
      viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
      style={{ maxWidth: box.w * 1.15 }}
      role="img"
      aria-label={path
        .map((s, i) =>
          i ? `${s.via} là ${tree.people[s.id].name}` : tree.people[s.id].name,
        )
        .join(", ")}
    >
      <Drawing
        tree={tree}
        plan={plan}
        card={CARD}
        horizontal={false}
        photos={false}
        colorBy={colorBy}
        palette={palette}
        photoUrl={(file) => photoUrl(tree.id, file)}
        still
      />
      <g fill="none" stroke={palette.son} strokeWidth={2.4}>
        {ends.map((n) => (
          <path
            key={n.key}
            transform={`translate(${n.x} ${n.y})`}
            d={cardPath(CARD, isDeceased(tree.people[n.id]), 3.5)}
          />
        ))}
      </g>
      <g
        fontFamily={`"${TEXT_FONT}", sans-serif`}
        fontSize={12}
        fontWeight={500}
        textAnchor="middle"
        fill={palette.muted}
      >
        {links.map((l) => (
          <text key={l.key} {...l.text}>
            {l.via}
          </text>
        ))}
      </g>
    </svg>
  );
}
