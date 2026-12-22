import {
  CalendarArrowDown,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  addDays,
  longevity,
  lunarText,
  occasions,
  solarText,
  weekday,
} from "../../core/dates.ts";
import type { Occasion } from "../../core/dates.ts";
import { daysUntil } from "../../core/ics.ts";
import { canChi, fromJd, solarToLunar, toJd, today } from "../../core/lunar.ts";
import type { Solar } from "../../core/lunar.ts";
import type { ClanEvent, Tree } from "../../core/types.ts";
import { set, useTree } from "./store.ts";
import { Avatar, Check, shortInfo } from "./ui.tsx";

type Kind = Occasion["kind"];
const KINDS: [Kind, string][] = [
  ["gio", "Ngày giỗ"],
  ["viecho", "Việc họ"],
  ["sinhnhat", "Sinh nhật"],
];

export function Calendar() {
  const tree = useTree();
  const now = today();
  const start = toJd(now);
  const [kinds, setKinds] = useState<Kind[]>(["gio", "viecho"]);
  const [month, setMonth] = useState({ m: now.m, y: now.y });
  const [day, setDay] = useState(start);

  /** Mỗi việc một lần, trong vòng một năm âm lịch tới. */
  const months = useMemo(() => {
    const seen = new Set<string>();
    const groups = new Map<string, Occasion[]>();
    for (const o of occasions(tree, now, addDays(now, 390))) {
      const base = o.key.replace(/-\d+$/, "");
      if (!kinds.includes(o.kind) || seen.has(base)) continue;
      seen.add(base);
      const title = `Tháng ${o.date.m}/${o.date.y}`;
      groups.set(title, [...(groups.get(title) ?? []), o]);
    }
    return [...groups];
  }, [tree, kinds, start]);

  return (
    <>
      <div className="toolbar">
        {KINDS.map(([kind, label]) => (
          <Check
            key={kind}
            checked={kinds.includes(kind)}
            onChange={(on) =>
              setKinds(on ? [...kinds, kind] : kinds.filter((k) => k !== kind))
            }
          >
            <i className={`dot ${kind}`} /> {label}
          </Check>
        ))}
        <span className="space" />
        <button
          className="btn"
          title="Tệp .ics cho Google Calendar, Outlook, điện thoại"
          onClick={() => void saveCalendar(tree)}
        >
          <CalendarArrowDown /> Lưu lịch giỗ
        </button>
        <button
          className="btn primary"
          onClick={() => set({ dialog: { kind: "event" } })}
        >
          <Plus /> Thêm việc họ
        </button>
      </div>
      <div className="scroll">
        <div className="page two">
          <section className="coming">
            {months.map(([title, list]) => (
              <div key={title}>
                <h2>{title}</h2>
                <ul>
                  {list.map((o) => (
                    <Row key={o.key} o={o} now={now} />
                  ))}
                </ul>
              </div>
            ))}
            {!months.length && (
              <div className="nothing">
                <p>
                  Chưa có ngày nào. Ngày giỗ tự hiện ra khi hồ sơ người đã mất
                  có ngày và tháng mất.
                </p>
              </div>
            )}
          </section>
          <div className="aside">
            <Month
              month={month}
              onMonth={setMonth}
              day={day}
              onDay={setDay}
              kinds={kinds}
            />
            <Longevity />
          </div>
        </div>
      </div>
    </>
  );
}

async function saveCalendar(tree: Tree) {
  const { exportCalendar } = await import("./files.tsx");
  await exportCalendar(tree);
}

const label = (o: Occasion) => (o.kind === "gio" ? `Giỗ ${o.title}` : o.title);

function openOccasion(o: Occasion, events: ClanEvent[]) {
  if (o.personId) return set({ selected: o.personId });
  const event = events.find((e) => o.key.startsWith(`vh-${e.id}`));
  if (event) set({ dialog: { kind: "event", event } });
}

function Row({ o, now }: { o: Occasion; now: Solar }) {
  const { events } = useTree();
  const left = daysUntil(o.date, now);
  return (
    <li>
      <span className="date">
        <b>{o.date.d}</b>
        <small>{weekday(o.date)}</small>
      </span>
      <button className="grow" onClick={() => openOccasion(o, events)}>
        <b>
          <i className={`dot ${o.kind}`} />
          {label(o)}
        </b>
        <small>
          {o.day.lunar && `${lunarText(o.day)} âm lịch, `}
          {o.detail.replace(/^./, (c) => (o.day.lunar ? c.toLowerCase() : c))}
        </small>
      </button>
      {o.kind === "viecho" && <Pencil aria-hidden />}
      <span className={left <= 7 ? "soon" : "muted"}>
        {left === 0 ? "hôm nay" : left === 1 ? "ngày mai" : `còn ${left} ngày`}
      </span>
    </li>
  );
}

function Month(props: {
  month: { m: number; y: number };
  onMonth: (month: { m: number; y: number }) => void;
  day: number;
  onDay: (jd: number) => void;
  kinds: Kind[];
}) {
  const tree = useTree();
  const { month, onMonth, day, onDay, kinds } = props;
  const { m, y } = month;
  const move = (step: number) => {
    const index = y * 12 + m - 1 + step;
    onMonth({ m: (index % 12) + 1, y: Math.floor(index / 12) });
  };
  const first = toJd({ d: 1, m, y });
  const next = toJd(
    m === 12 ? { d: 1, m: 1, y: y + 1 } : { d: 1, m: m + 1, y },
  );
  // Ngày Julius chia 7 dư 0 là thứ Hai.
  const lead = first % 7;
  const cells = Array.from(
    { length: Math.ceil((lead + next - first) / 7) * 7 },
    (_, i) => first - lead + i,
  );
  const marks = useMemo(() => {
    const map = new Map<number, Occasion[]>();
    const [from, to] = [fromJd(cells[0]), fromJd(cells.at(-1)!)];
    for (const o of occasions(tree, from, to))
      if (kinds.includes(o.kind)) map.set(o.jd, [...(map.get(o.jd) ?? []), o]);
    return map;
  }, [tree, kinds, first]);
  const now = toJd(today());
  const date = fromJd(day);
  const lunar = solarToLunar(date);
  const events = marks.get(day) ?? [];

  return (
    <section className="month">
      <header>
        <h2>
          Tháng {m}/{y}
        </h2>
        {(day !== now || first > now || next <= now) && (
          <button
            className="btn small"
            onClick={() => {
              const t = today();
              onMonth({ m: t.m, y: t.y });
              onDay(now);
            }}
          >
            Hôm nay
          </button>
        )}
        <button
          className="icon"
          aria-label="Tháng trước"
          onClick={() => move(-1)}
        >
          <ChevronLeft />
        </button>
        <button className="icon" aria-label="Tháng sau" onClick={() => move(1)}>
          <ChevronRight />
        </button>
      </header>
      <div className="grid7">
        {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((name) => (
          <span key={name}>{name}</span>
        ))}
        {cells.map((jd) => {
          const s = fromJd(jd);
          const l = solarToLunar(s);
          const list = marks.get(jd) ?? [];
          return (
            <button
              key={jd}
              className={[
                s.m !== m && "other",
                jd === now && "now",
                jd % 7 === 6 && "sunday",
              ]
                .filter(Boolean)
                .join(" ")}
              aria-pressed={jd === day}
              aria-label={`${solarText(s)}, ${lunarText(l)} âm lịch${list.length ? `, ${list.map(label).join(", ")}` : ""}`}
              onClick={() => {
                onDay(jd);
                if (s.m !== m) onMonth({ m: s.m, y: s.y });
              }}
            >
              <b>{s.d}</b>
              <small className={l.d === 1 || l.d === 15 ? "moon" : ""}>
                {l.d === 1 ? `1/${l.m}${l.leap ? "n" : ""}` : l.d}
              </small>
              <span>
                {[...new Set(list.map((o) => o.kind))].map((kind) => (
                  <i key={kind} className={`dot ${kind}`} />
                ))}
              </span>
            </button>
          );
        })}
      </div>
      <div className="day" aria-live="polite">
        <p>
          <b>
            {weekday(date)}, {solarText(date)}
          </b>
          {lunarText(lunar)}
          {lunar.leap && " nhuận"} năm {canChi(lunar.y)}
        </p>
        {events.map((o) => (
          <button key={o.key} onClick={() => openOccasion(o, tree.events)}>
            <i className={`dot ${o.kind}`} /> {label(o)}
          </button>
        ))}
      </div>
    </section>
  );
}

function Longevity() {
  const tree = useTree();
  const lunar = solarToLunar(today());
  // Cuối năm thì các họ đã lo việc mừng thọ cho Tết sắp tới.
  const [year, setYear] = useState(lunar.m >= 10 ? lunar.y + 1 : lunar.y);
  const list = longevity(tree, year);
  return (
    <section className="longevity">
      <header>
        <h2>Mừng thọ {canChi(year)}</h2>
        <button
          className="icon"
          aria-label="Năm trước"
          onClick={() => setYear(year - 1)}
        >
          <ChevronLeft />
        </button>
        <button
          className="icon"
          aria-label="Năm sau"
          onClick={() => setYear(year + 1)}
        >
          <ChevronRight />
        </button>
      </header>
      {list.map(({ person, age }) => (
        <button key={person.id} onClick={() => set({ selected: person.id })}>
          <Avatar person={person} size={32} />
          <span className="grow">
            <b>{person.name}</b>
            <small>{shortInfo(tree, person)}</small>
          </span>
          <strong>{age} tuổi</strong>
        </button>
      ))}
      {!list.length && (
        <p className="muted">
          Năm {year} không có ai tròn 70, 75, 80 tuổi trở lên (tính tuổi ta).
        </p>
      )}
    </section>
  );
}
