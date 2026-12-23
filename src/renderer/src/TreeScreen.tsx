import { Eye, Maximize, Minus, Plus, RotateCcw, UserPlus } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent, ReactNode } from "react";
import { isDeceased } from "../../core/dates.ts";
import { layout } from "../../core/layout.ts";
import type { Layout, LayoutNode, LayoutOptions } from "../../core/layout.ts";
import { relations } from "../../core/relations.ts";
import { onPage } from "../../core/split.ts";
import type { Page } from "../../core/split.ts";
import type { Tree } from "../../core/types.ts";
import type { ViewOptions } from "../../shared/api.ts";
import { ART } from "./art.ts";
import {
  AltarDrawing,
  altarFor,
  Bands,
  branchNames,
  cardPath,
  cardSize,
  Drawing,
  paletteFor,
  rowStep,
} from "./Drawing.tsx";
import type { Altar, Card, Palette } from "./Drawing.tsx";
import { PersonActions } from "./Profile.tsx";
import {
  getState,
  pickFile,
  set,
  setView,
  useStore,
  useTree,
} from "./store.ts";
import { Check, Menu, PersonPicker, photoUrl, Seg, useDark } from "./ui.tsx";

/** Bản dàn trang của phần cây đang xem, dùng chung cho màn hình và bản in. */
export interface TreePlan {
  tree: Tree;
  plan: Layout;
  card: Card;
  altar: Altar | null;
  box: Layout["box"];
  genOf: (depth: number) => number;
  rootId: string;
  ancestors: boolean;
  antique: boolean;
  horizontal: boolean;
  photos: boolean;
  colorBy: ViewOptions["colorBy"];
  /** Có khi in mỗi nhánh một tờ. */
  page?: Page;
  /** Dàn lại, giãn các đời `gap` lần và giãn anh em `air` lần. */
  respace: (gap: number, air?: number) => TreePlan;
  /** Phần cây nằm trên một tờ. */
  only: (page: Page) => TreePlan;
}

export function useTreePlan(): TreePlan {
  const tree = useTree();
  const { antique, horizontal, spouses, daughters, colorBy, ...view } =
    useStore((s) => s.settings.view);
  const wanted = useStore((s) => s.root);
  const ancestors = useStore((s) => s.ancestors);
  const collapsed = useStore((s) => s.collapsed);
  const rootId =
    wanted && tree.people[wanted] ? wanted : (relations(tree).root?.id ?? "");
  const photos = useMemo(
    () => view.photos && Object.values(tree.people).some((p) => p.photos?.[0]),
    [view.photos, tree],
  );
  return useMemo(() => {
    const card = cardSize(horizontal, photos, antique);
    const whole: LayoutOptions = {
      mode: ancestors ? "ancestors" : "descendants",
      rootId,
      horizontal,
      card,
      spouses,
      daughters,
      maxDepth: view.depth || Infinity,
      collapsed,
    };
    const only = (page?: Page): TreePlan => {
      const options = page ? onPage(whole, page) : whole;
      const first = (relations(tree).gen.get(rootId) ?? 1) + (page?.depth ?? 0);
      const genOf = (depth: number) => first + (ancestors ? -depth : depth);
      const respace = (gap: number, air = 1): TreePlan => {
        const plan = layout(tree, { ...options, gap, air });
        const altar = ancestors
          ? null
          : altarFor(tree, plan, card, horizontal, antique);
        const box = altar?.box ?? plan.box;
        return {
          tree,
          plan,
          card,
          altar,
          box,
          genOf,
          rootId: options.rootId,
          ancestors,
          antique,
          horizontal,
          photos,
          colorBy,
          page,
          respace,
          only,
        };
      };
      return respace(1);
    };
    return only();
  }, [
    tree,
    rootId,
    ancestors,
    antique,
    horizontal,
    spouses,
    daughters,
    photos,
    colorBy,
    view.depth,
    collapsed,
  ]);
}

interface Camera {
  x: number;
  y: number;
  k: number;
}
const MIN = 0.06;
const MAX = 2.5;
/** Mức phóng nhỏ nhất khi mới mở, để tên người vẫn đọc được. */
const readable = (card: Card) => (card.tall ? 0.95 : 0.8);
const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, n));

export function TreeScreen() {
  const view = useTreePlan();
  const { tree, plan, card, altar, box, horizontal, genOf } = view;
  const selected = useStore((s) => s.selected);
  const focus = useStore((s) => s.focus);
  const dark = useDark();
  const palette = paletteFor(view.antique, dark);
  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [cam, setCam] = useState<Camera | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const flight = useRef(0);

  useLayoutEffect(() => {
    const watcher = new ResizeObserver(([entry]) =>
      setSize({ w: entry.contentRect.width, h: entry.contentRect.height }),
    );
    if (svg.current) watcher.observe(svg.current);
    return () => watcher.disconnect();
  }, [plan.nodes.length > 0]);

  const fit = (least = MIN): Camera => {
    const pad = 36;
    // Chừa thêm bên dưới cho bảng chú giải.
    const high = size.h - pad * 2 - 28;
    const all = Math.min((size.w - pad * 2) / box.w, high / box.h, 1.1);
    const k = Math.max(all, least);
    // Phóng lớn hơn mức vừa màn hình thì canh theo người gốc, sát mép trên.
    const [cx, cy] = [altar?.cx ?? 0, 0];
    const wide = box.w * k > size.w - pad * 2;
    const tall = box.h * k > high;
    return {
      k,
      x: wide
        ? horizontal
          ? pad + 24 - box.x * k
          : size.w / 2 - cx * k
        : size.w / 2 - (box.x + box.w / 2) * k,
      y: tall
        ? horizontal
          ? size.h / 2 - cy * k
          : view.ancestors
            ? size.h - pad - (box.y + box.h) * k
            : pad - box.y * k
        : pad + high / 2 - (box.y + box.h / 2) * k,
    };
  };

  /** Dịch khung nhìn vừa đủ để thấy người đang chọn. */
  const reveal = (at: Camera): Camera => {
    const node = plan.nodes.find((n) => n.id === selected);
    if (!node) return at;
    const [x, y] = [node.x * at.k + at.x, node.y * at.k + at.y];
    const [mx, my] = [card.w * 0.6 * at.k + 12, card.h * 0.6 * at.k + 12];
    return {
      k: at.k,
      x: at.x + (clamp(x, mx, size.w - mx) - x),
      y: at.y + (clamp(y, my, size.h - my) - y),
    };
  };

  /** Đưa máy ảnh tới vị trí mới, trượt êm trừ khi máy đặt giảm chuyển động. */
  const fly = (to: Camera) => {
    cancelAnimationFrame(flight.current);
    const from = cam;
    if (!from || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return setCam(to);
    const start = performance.now();
    const tick = (now: number) => {
      const t = clamp((now - start) / 320, 0, 1);
      const e = 1 - (1 - t) ** 3;
      const at = (key: keyof Camera) => from[key] + (to[key] - from[key]) * e;
      setCam({ x: at("x"), y: at("y"), k: at("k") });
      if (t < 1) flight.current = requestAnimationFrame(tick);
    };
    flight.current = requestAnimationFrame(tick);
  };
  useEffect(() => () => cancelAnimationFrame(flight.current), []);

  const zoomAt = (factor: number, x = size.w / 2, y = size.h / 2) =>
    setCam((c) => {
      if (!c) return c;
      const k = clamp(c.k * factor, MIN, MAX);
      return { k, x: x - ((x - c.x) * k) / c.k, y: y - ((y - c.y) * k) / c.k };
    });

  // Đổi gốc hay đổi kiểu cây thì canh lại từ đầu; sửa phả thì giữ yên chỗ đang nhìn.
  const shape = [
    view.rootId,
    view.ancestors,
    view.antique,
    horizontal,
    view.photos,
  ].join();
  const before = useRef<{ plan: Layout; shape: string } | null>(null);
  useLayoutEffect(() => {
    if (!size.w || !plan.nodes.length) return;
    const old = before.current;
    before.current = { plan, shape };
    // Đang trượt dở tới chỗ của bản dàn trang cũ thì thôi.
    cancelAnimationFrame(flight.current);
    if (!cam || old?.shape !== shape)
      return setCam(reveal(fit(readable(card))));
    if (old.plan === plan) return;
    const [mx, my] = [
      (size.w / 2 - cam.x) / cam.k,
      (size.h / 2 - cam.y) / cam.k,
    ];
    const now = new Map(plan.nodes.map((n) => [n.key, n]));
    const distance = (n: LayoutNode) =>
      n.id === selected ? -1 : Math.hypot(n.x - mx, n.y - my);
    const pin = old.plan.nodes
      .filter((n) => now.has(n.key))
      .reduce<LayoutNode | null>(
        (best, n) => (!best || distance(n) < distance(best) ? n : best),
        null,
      );
    if (!pin) return setCam(fit(readable(card)));
    const to = now.get(pin.key)!;
    setCam({
      ...cam,
      x: cam.x + (pin.x - to.x) * cam.k,
      y: cam.y + (pin.y - to.y) * cam.k,
    });
  }, [plan, shape, size.w > 0]);

  // Tìm một người: có trong cây đang xem thì trượt tới, chưa có thì mở cây rộng ra.
  const tried = useRef(0);
  useEffect(() => {
    if (!focus || !size.w || !cam) return;
    const node = plan.nodes.find((n) => n.id === focus.id);
    if (node) {
      set({ focus: null });
      const k = clamp(cam.k, 0.7, 1.3);
      return fly({ k, x: size.w / 2 - node.x * k, y: size.h / 2 - node.y * k });
    }
    const again = tried.current === focus.n;
    tried.current = focus.n;
    setView({ depth: 0 });
    set({
      root: again ? focus.id : null,
      ancestors: false,
      collapsed: new Set(),
    });
  }, [focus, plan, size.w > 0, cam !== null]);

  // Mở hồ sơ làm khung vẽ hẹp lại: kéo người đang chọn vào nếu bị che.
  useEffect(() => {
    if (!cam || focus) return;
    const to = reveal(cam);
    if (to.x !== cam.x || to.y !== cam.y) fly(to);
  }, [selected, size.w, size.h]);

  useEffect(() => {
    const el = svg.current;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      cancelAnimationFrame(flight.current);
      const frame = el!.getBoundingClientRect();
      const trackpad =
        !e.ctrlKey &&
        e.deltaMode === 0 &&
        (e.deltaX !== 0 || Math.abs(e.deltaY) < 50);
      if (trackpad)
        setCam((c) => c && { ...c, x: c.x - e.deltaX, y: c.y - e.deltaY });
      else
        zoomAt(
          Math.exp(
            -e.deltaY * (e.ctrlKey && Math.abs(e.deltaY) < 50 ? 0.01 : 0.0016),
          ),
          e.clientX - frame.left,
          e.clientY - frame.top,
        );
    };
    el?.addEventListener("wheel", onWheel, { passive: false });
    return () => el?.removeEventListener("wheel", onWheel);
  }, [plan.nodes.length > 0]);

  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const onPointerDown = (e: PointerEvent) => {
    if (e.button > 1) return;
    cancelAnimationFrame(flight.current);
    drag.current = { x: e.clientX, y: e.clientY, moved: false };
  };
  const onPointerMove = (e: PointerEvent) => {
    const from = drag.current;
    if (!from) return;
    const [dx, dy] = [e.clientX - from.x, e.clientY - from.y];
    if (!from.moved && Math.hypot(dx, dy) < 5) return;
    if (!from.moved) svg.current!.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, moved: true };
    setCam((c) => c && { ...c, x: c.x + dx, y: c.y + dy });
  };

  const hit = (target: EventTarget) => {
    const el = (target as Element).closest<SVGElement>("[data-id]");
    return el ? { id: el.dataset.id!, key: el.dataset.key! } : null;
  };
  const toggle = ({ id, key }: { id: string; key: string }) => {
    const next = new Set(getState().collapsed);
    if (next.delete(id)) return set({ collapsed: next });
    const node = plan.nodes.find((n) => n.key === key)!;
    // Bị ẩn do giới hạn số đời, hoặc đã vẽ ở chỗ khác: xem riêng nhánh này.
    if (node.hidden) return set({ root: id, collapsed: new Set() });
    set({ collapsed: next.add(id) });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const way = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
    }[e.key];
    const from = plan.nodes.find((n) => n.id === selected) ?? plan.nodes[0];
    if (way && from) {
      e.preventDefault();
      const [ux, uy] = way;
      let best: LayoutNode | undefined;
      let least = Infinity;
      for (const n of plan.nodes) {
        const [dx, dy] = [n.x - from.x, n.y - from.y];
        const ahead = dx * ux + dy * uy;
        const cost = ahead + 2.5 * Math.abs(dx * uy + dy * ux);
        if (ahead > 1 && cost < least) [best, least] = [n, cost];
      }
      if (best || !selected) set({ selected: (best ?? from).id });
    } else if (e.key === "Enter" && selected)
      set({ dialog: { kind: "person", person: tree.people[selected] } });
    else if (e.key === "+" || e.key === "=") zoomAt(1.25);
    else if (e.key === "-") zoomAt(0.8);
    else if (e.key === "0") fly(fit());
    else if (e.key === "Escape") set({ selected: null });
  };

  const chosen = plan.nodes.filter((n) => n.id === selected);
  /** Đường huyết thống từ người đang chọn về gốc. */
  const line = useMemo(() => {
    const ids = new Set<string>();
    if (!selected || view.ancestors) return ids;
    const { blood, parents } = relations(tree);
    let id: string | undefined = selected;
    while (id && !ids.has(id)) {
      ids.add(id);
      id = parents(id).find((p) => blood.has(p.id))?.id;
    }
    return ids;
  }, [tree, selected, view.ancestors]);

  // Chỉ vẽ phần quanh màn hình, theo ô 600 px để kéo nhẹ không phải vẽ lại.
  const cell = 600 / (cam?.k ?? 1);
  const snap = (n: number, up: boolean) =>
    (up ? Math.ceil(n / cell) + 1 : Math.floor(n / cell) - 1) * cell;
  const [x0, y0, x1, y1] = cam
    ? [
        snap(-cam.x / cam.k, false),
        snap(-cam.y / cam.k, false),
        snap((size.w - cam.x) / cam.k, true),
        snap((size.h - cam.y) / cam.k, true),
      ]
    : [0, 0, 0, 0];
  const visible = useMemo(() => ({ x0, y0, x1, y1 }), [x0, y0, x1, y1]);
  const photo = useMemo(
    () => (file: string) => photoUrl(tree.id, file),
    [tree.id],
  );

  if (!plan.nodes.length) return <EmptyTree />;
  const step = rowStep(plan) * (cam?.k ?? 1);
  const every = Math.max(1, Math.ceil((horizontal ? 64 : 22) / (step || 100)));
  return (
    <>
      <TreeToolbar />
      <div
        className={`canvas ${view.antique ? "antique" : ""}`}
        style={
          view.antique && !dark
            ? { backgroundImage: `url(${ART.paper})` }
            : undefined
        }
      >
        <svg
          ref={svg}
          tabIndex={0}
          role="tree"
          aria-label={`Phả đồ ${tree.name}. Dùng phím mũi tên để chuyển người, Enter để sửa.`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={() => {
            // Click đến ngay sau pointerup; xóa cờ sau đó.
            const { current } = drag;
            setTimeout(() => drag.current === current && (drag.current = null));
          }}
          onPointerCancel={() => (drag.current = null)}
          onClick={(e) => {
            if (drag.current?.moved) return;
            const node = hit(e.target);
            if (node && (e.target as Element).closest("[data-fold]"))
              toggle(node);
            else set({ selected: node?.id ?? null });
          }}
          onDoubleClick={(e) => {
            const node = hit(e.target);
            if (node && !(e.target as Element).closest("[data-fold]"))
              set({ dialog: { kind: "person", person: tree.people[node.id] } });
          }}
          onContextMenu={(e) => {
            const node = hit(e.target);
            if (!node) return;
            e.preventDefault();
            set({ selected: node.id });
            setMenu({ x: e.clientX, y: e.clientY });
          }}
          onKeyDown={onKeyDown}
        >
          {cam && (
            <g transform={`translate(${cam.x} ${cam.y}) scale(${cam.k})`}>
              <Bands
                plan={plan}
                horizontal={horizontal}
                palette={palette}
                from={horizontal ? y0 : x0}
                to={horizontal ? y1 : x1}
              />
              {altar && <AltarDrawing altar={altar} palette={palette} />}
              <Drawing
                {...view}
                view={visible}
                palette={palette}
                photoUrl={photo}
              />
              <g className="overlay" fill="none" stroke={palette.son}>
                {plan.edges
                  .filter((e) => line.has(e.id))
                  .map((e) => (
                    <path key={e.key} d={e.d} strokeWidth={2.6} />
                  ))}
                {chosen.map((n) => (
                  <path
                    key={n.key}
                    transform={`translate(${n.x} ${n.y})`}
                    d={cardPath(card, isDeceased(tree.people[n.id]), 3.5)}
                    strokeWidth={2.6}
                  />
                ))}
              </g>
            </g>
          )}
        </svg>
        {cam &&
          plan.rows
            .filter((r) => r.depth % every === 0)
            .map(({ depth, at }) => (
              <span
                key={depth}
                className={`lane ${horizontal ? "across" : ""}`}
                style={
                  horizontal
                    ? { left: at * cam.k + cam.x }
                    : { top: at * cam.k + cam.y }
                }
              >
                Đời {genOf(depth)}
              </span>
            ))}
        {view.ancestors && plan.nodes.length === 1 && (
          <p className="hint">
            Chưa ghi cha mẹ của {tree.people[view.rootId].name}. Chọn người khác
            ở thanh trên để xem tổ tiên.
          </p>
        )}
        <Legend palette={palette} />
        <div className="zoom" role="group" aria-label="Phóng to, thu nhỏ">
          <button
            className="icon"
            aria-label="Thu nhỏ"
            title="Thu nhỏ"
            onClick={() => zoomAt(0.8)}
          >
            <Minus />
          </button>
          <button
            className="percent"
            title="Về cỡ thật"
            onClick={() => zoomAt(1 / (cam?.k ?? 1))}
          >
            {Math.round((cam?.k ?? 1) * 100)}%
          </button>
          <button
            className="icon"
            aria-label="Phóng to"
            title="Phóng to"
            onClick={() => zoomAt(1.25)}
          >
            <Plus />
          </button>
          <button
            className="icon"
            aria-label="Xem trọn cây"
            title="Xem trọn cây"
            onClick={() => fly(fit())}
          >
            <Maximize />
          </button>
        </div>
      </div>
      {menu && selected && (
        <ContextMenu at={menu} onClose={() => setMenu(null)}>
          <PersonActions id={selected} />
        </ContextMenu>
      )}
    </>
  );
}

function ContextMenu(props: {
  at: { x: number; y: number };
  onClose: () => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const { at } = props;
  useLayoutEffect(() => {
    const el = box.current!;
    el.showPopover();
    const { width, height } = el.getBoundingClientRect();
    el.style.left = `${Math.min(at.x, innerWidth - width - 8)}px`;
    el.style.top = `${Math.min(at.y, innerHeight - height - 8)}px`;
  }, [at]);
  return (
    <div
      ref={box}
      popover="auto"
      className="menu at-pointer"
      onToggle={(e) => e.newState === "closed" && props.onClose()}
      onClick={props.onClose}
    >
      {props.children}
    </div>
  );
}

function TreeToolbar() {
  const tree = useTree();
  const view = useStore((s) => s.settings.view);
  const root = useStore((s) => s.root);
  const ancestors = useStore((s) => s.ancestors);
  const { gen, root: first } = relations(tree);
  const loose = Object.keys(tree.people).filter((id) => !gen.has(id)).length;
  const generations = Math.max(
    1,
    ...[...gen.values()].map((g) => g - tree.rootGen + 1),
  );
  return (
    <div className="toolbar">
      <Seg
        label="Chiều xem"
        value={ancestors ? "up" : "down"}
        options={[
          { value: "down", label: "Con cháu" },
          { value: "up", label: "Tổ tiên" },
        ]}
        onChange={(v) => set({ ancestors: v === "up" })}
      />
      <span className="of">của</span>
      <PersonPicker
        label="Xem cây từ người"
        required
        value={root ?? first?.id}
        onChange={(id) => set({ root: id ?? null, collapsed: new Set() })}
      />
      {root && root !== first?.id && (
        <button
          className="icon"
          aria-label="Về cụ khởi tổ"
          title="Về cụ khởi tổ"
          onClick={() => set({ root: null, collapsed: new Set() })}
        >
          <RotateCcw />
        </button>
      )}
      <Seg
        label="Hướng cây"
        value={view.horizontal ? "ngang" : "doc"}
        options={[
          { value: "doc", label: "Dọc" },
          { value: "ngang", label: "Ngang" },
        ]}
        onChange={(v) => setView({ horizontal: v === "ngang" })}
      />
      <select
        className="input"
        aria-label="Số đời hiển thị"
        value={view.depth}
        onChange={(e) => setView({ depth: Number(e.target.value) })}
      >
        <option value={0}>Tất cả các đời</option>
        {Array.from(
          { length: Math.max(generations, view.depth) - 1 },
          (_, i) => (
            <option key={i} value={i + 2}>
              {i + 2} đời
            </option>
          ),
        )}
      </select>
      <Menu
        label="Hiển thị"
        className="btn"
        stay
        button={
          <>
            <Eye /> <span className="label">Hiển thị</span>
          </>
        }
      >
        <div className="options">
          <StyleSwitch />
          <Check
            checked={view.spouses}
            onChange={(spouses) => setView({ spouses })}
          >
            Vợ, chồng
          </Check>
          <Check
            checked={view.daughters}
            onChange={(daughters) => setView({ daughters })}
          >
            Con cháu của con gái
          </Check>
          <Check
            checked={view.photos}
            onChange={(photos) => setView({ photos })}
          >
            Ảnh chân dung
          </Check>
          <p>Tô màu theo</p>
          <Seg
            label="Tô màu theo"
            value={view.colorBy}
            options={[
              { value: "gender", label: "Nam, nữ" },
              { value: "branch", label: "Chi" },
            ]}
            onChange={(colorBy) => setView({ colorBy })}
          />
        </div>
      </Menu>
      <span className="space" />
      {loose > 0 && (
        <button
          className="btn quiet"
          title="Những người này chưa có quan hệ với ai trong cây"
          onClick={() => set({ tab: "people", peopleFilter: "loose" })}
        >
          {loose} người<span className="label">chưa nối vào cây</span>
        </button>
      )}
      <button
        className="btn primary"
        title="Thêm người"
        aria-label="Thêm người"
        onClick={() => set({ dialog: { kind: "person" } })}
      >
        <UserPlus /> <span className="label">Thêm người</span>
      </button>
    </div>
  );
}

/** Kiểu vẽ, dùng chung cho màn hình và bản in. */
export function StyleSwitch() {
  const antique = useStore((s) => s.settings.view.antique);
  return (
    <Seg
      label="Kiểu phả đồ"
      value={antique ? "co" : "gian"}
      options={[
        { value: "co", label: "Cổ truyền" },
        { value: "gian", label: "Giản dị" },
      ]}
      onChange={(v) => setView({ antique: v === "co" })}
    />
  );
}

function Legend({ palette }: { palette: Palette }) {
  const tree = useTree();
  const colorBy = useStore((s) => s.settings.view.colorBy);
  const mini = { w: 22, h: 16 };
  const shape = (gone: boolean, filled: boolean, hue = palette.muted) => (
    <svg viewBox="-13 -10 26 20" width={26} height={20} aria-hidden>
      <path
        d={
          gone
            ? "M-10 7V-1C-10 -5 -5 -8 0 -8S10 -5 10 -1V7Z"
            : `M${-mini.w / 2 + 4} -7H7Q11 -7 11 -3V3Q11 7 7 7H-7Q-11 7 -11 3V-3Q-11 -7 -7 -7Z`
        }
        fill={filled ? hue : palette.surface}
        fillOpacity={filled ? 0.35 : 1}
        stroke={hue}
        strokeWidth={1.4}
      />
    </svg>
  );
  const hues: [string, string][] =
    colorBy === "gender"
      ? [
          ["Nam", palette.M],
          ["Nữ", palette.F],
        ]
      : branchNames(tree)
          .slice(0, 6)
          .map((name, i) => [name, palette.branches[i]]);
  return (
    <ul className="legend" aria-label="Chú giải">
      {hues.map(([name, hue]) => (
        <li key={name}>
          <i style={{ background: hue }} />
          {name}
        </li>
      ))}
      <li>{shape(false, true)} Người trong họ</li>
      <li>{shape(false, false)} Dâu, rể</li>
      <li>{shape(true, true)} Đã mất</li>
    </ul>
  );
}

function EmptyTree() {
  const tree = useTree();
  return (
    <div className="canvas start">
      <div>
        <h1>{tree.name}</h1>
        <p>
          Bắt đầu từ cụ cao nhất mà gia đình còn nhớ. Có cụ đầu tiên rồi, bấm
          vào cụ để thêm vợ, chồng, con.
        </p>
        <p className="row">
          <button
            className="btn primary big"
            onClick={() => set({ dialog: { kind: "person" } })}
          >
            <UserPlus /> Thêm người đầu tiên
          </button>
          <button className="btn big" onClick={pickFile}>
            Nhập từ Excel hoặc GEDCOM
          </button>
        </p>
      </div>
    </div>
  );
}
