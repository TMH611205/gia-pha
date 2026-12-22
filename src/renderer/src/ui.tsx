import { X } from "lucide-react";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  dateError,
  isDeceased,
  lifeText,
  lunarText,
  parseDate,
  solarText,
  toLunar,
  toSolar,
} from "../../core/dates.ts";
import { canChi } from "../../core/lunar.ts";
import { fold, relations } from "../../core/relations.ts";
import type { PDate, Person, Tree } from "../../core/types.ts";
import { dismiss, getState, set, useStore, useTree } from "./store.ts";

const darkQuery = matchMedia("(prefers-color-scheme: dark)");
export const useDark = () =>
  useSyncExternalStore(
    (listener) => {
      darkQuery.addEventListener("change", listener);
      return () => darkQuery.removeEventListener("change", listener);
    },
    () => darkQuery.matches,
  );

export const photoUrl = (treeId: string, file: string) =>
  `giapha://photo/${treeId}/${file}`;
/** Tên gọi: chữ cuối trong họ tên. */
export const givenName = (name: string) =>
  name.trim().split(/\s+/).at(-1) ?? "";

export function Avatar({ person, size }: { person: Person; size: number }) {
  const treeId = useStore((s) => s.tree?.id ?? "");
  const file = person.photos?.[0]?.file;
  return (
    <span
      className={`avatar ${person.gender} ${isDeceased(person) ? "gone" : ""}`}
      style={{ width: size, height: size, fontSize: size * 0.42 }}
      aria-hidden
    >
      {file ? (
        <img src={photoUrl(treeId, file)} alt="" />
      ) : (
        givenName(person.name).charAt(0)
      )}
    </span>
  );
}

/**
 * Đặt con trỏ vào ô này khi hộp thoại mở. `autoFocus` của React chạy trước
 * `showModal`, lúc ô còn ẩn, nên không có tác dụng.
 */
export const autoFocus = (el: HTMLElement | null) =>
  el?.setAttribute("autofocus", "");

export function Modal(props: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  onSubmit?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    set({ modals: [...getState().modals, el] });
    return () => set({ modals: getState().modals.filter((m) => m !== el) });
  }, []);
  return (
    <dialog
      ref={dialog}
      className={`modal ${props.className ?? ""}`}
      aria-labelledby={title}
      onCancel={(e) => {
        if (e.target !== dialog.current) return;
        e.preventDefault();
        props.onClose();
      }}
      onKeyDown={(e) => {
        // Esc hai lần liền thì trình duyệt tự đóng, bỏ qua câu hỏi lưu; nên tự xử lý.
        if (e.key !== "Escape" || e.defaultPrevented) return;
        e.preventDefault();
        props.onClose();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          props.onSubmit?.();
        }}
      >
        <header>
          <h2 id={title}>{props.title}</h2>
          <button
            type="button"
            className="icon"
            aria-label="Đóng"
            onClick={props.onClose}
          >
            <X />
          </button>
        </header>
        <div className="body">{props.children}</div>
        {props.footer && <footer>{props.footer}</footer>}
      </form>
    </dialog>
  );
}

/** Nút mở bảng chọn nhỏ ngay dưới nút. */
export function Menu(props: {
  label: string;
  button: ReactNode;
  children: ReactNode;
  className?: string;
  /** Giữ bảng mở khi bấm vào bên trong (dùng cho bảng tùy chọn). */
  stay?: boolean;
}) {
  const id = useId();
  return (
    <>
      <button
        type="button"
        className={props.className ?? "icon"}
        popoverTarget={id}
        aria-label={props.label}
        title={props.label}
      >
        {props.button}
      </button>
      <div
        id={id}
        popover="auto"
        className="menu"
        onClick={(e) => !props.stay && e.currentTarget.hidePopover()}
      >
        {props.children}
      </div>
    </>
  );
}

export function Seg<T extends string>(props: {
  label: string;
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <div className="seg" role="radiogroup" aria-label={props.label}>
      {props.options.map((o) => (
        <label key={o.value}>
          <input
            type="radio"
            name={name}
            checked={props.value === o.value}
            onChange={() => props.onChange(o.value)}
          />
          <span>{o.label}</span>
        </label>
      ))}
    </div>
  );
}

export function Check(props: {
  checked: boolean;
  onChange: (value: boolean) => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <label className="check">
      <input
        type="checkbox"
        checked={props.checked}
        disabled={props.disabled}
        onChange={(e) => props.onChange(e.target.checked)}
      />
      <span>{props.children}</span>
    </label>
  );
}

export function Field(props: {
  label: string;
  children: ReactNode;
  hint?: ReactNode;
  className?: string;
}) {
  return (
    <label className={`field ${props.className ?? ""}`}>
      <span>{props.label}</span>
      {props.children}
      {props.hint && <small>{props.hint}</small>}
    </label>
  );
}

// ---------- Ngày tháng ----------

const PARTS = [
  ["d", "Ngày"],
  ["m", "Tháng"],
  ["y", "Năm"],
] as const;

/** Bỏ ngày rỗng chỉ còn cờ âm lịch, "khoảng". */
export const cleanDate = (p?: PDate) => (p?.d || p?.m || p?.y ? p : undefined);

export function dateHint(value?: PDate): { text: string; error: boolean } {
  const error = dateError(cleanDate(value));
  if (error) return { text: error, error: true };
  const other = value?.lunar ? toSolar(value) : toLunar(value);
  if (!other) return { text: "", error: false };
  return {
    error: false,
    text: value?.lunar
      ? `Dương lịch: ${solarText(other)}`
      : `Âm lịch: ${lunarText(other)} năm ${canChi(other.y)}`,
  };
}

export function DateField(props: {
  label: string;
  value?: PDate;
  onChange: (value: PDate) => void;
}) {
  const { label, value, onChange } = props;
  const box = useRef<HTMLFieldSetElement>(null);
  const hint = dateHint(value);
  const next = (i: number) =>
    box.current!.querySelectorAll<HTMLInputElement>(".part")[i + 1]?.select();
  return (
    <fieldset className="field date" ref={box}>
      <legend>{label}</legend>
      <div className="row">
        {PARTS.map(([key, name], i) => (
          <input
            key={key}
            className={`input part ${key}`}
            inputMode="numeric"
            placeholder={name}
            aria-label={`${label}: ${name.toLowerCase()}`}
            value={value?.[key] ?? ""}
            onPaste={(e) => {
              const pasted = parseDate(e.clipboardData.getData("text"));
              if (!pasted?.y) return;
              e.preventDefault();
              onChange(pasted);
            }}
            onKeyDown={(e) => {
              if (!/^[/\-. ]$/.test(e.key)) return;
              e.preventDefault();
              if (value?.[key]) next(i);
            }}
            onChange={(e) => {
              const size = key === "y" ? 4 : 2;
              const text = e.target.value.replace(/\D/g, "").slice(0, size);
              onChange({ ...value, [key]: Number(text) || undefined });
              if (text.length === size && key !== "y") next(i);
            }}
          />
        ))}
        <Seg
          label={`${label}: loại lịch`}
          value={value?.lunar ? "am" : "duong"}
          options={[
            { value: "duong", label: "Dương lịch" },
            { value: "am", label: "Âm lịch" },
          ]}
          onChange={(v) =>
            onChange({ ...value, lunar: v === "am", leap: false })
          }
        />
      </div>
      <div className="row extras">
        <Check
          checked={!!value?.about}
          onChange={(about) => onChange({ ...value, about })}
        >
          Chỉ nhớ khoảng chừng
        </Check>
        {value?.lunar && (
          <Check
            checked={!!value.leap}
            onChange={(leap) => onChange({ ...value, leap })}
          >
            Tháng nhuận
          </Check>
        )}
        {hint.text && (
          <small
            className={hint.error ? "error" : ""}
            role={hint.error ? "alert" : undefined}
          >
            {hint.text}
          </small>
        )}
      </div>
    </fieldset>
  );
}

// ---------- Tìm và chọn người ----------

export function findPeople(
  tree: Tree,
  query: string,
  accept: (p: Person) => boolean = () => true,
): Person[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const phrase = ` ${words.join(" ")}`;
  const { gen } = relations(tree);
  // Khớp trọn tiếng đứng trước, rồi khớp đầu tiếng: gõ "quan" thì Quân lên trước Quang.
  const rank = new Map<string, number>();
  return Object.values(tree.people)
    .filter(accept)
    .filter((p) => {
      const text = ` ${fold(
        [
          p.name,
          p.hanNom,
          p.taboo,
          p.courtesy,
          p.pseudonym,
          p.posthumous,
        ].join(" "),
      )} `;
      rank.set(
        p.id,
        text.includes(`${phrase} `) ? 0 : text.includes(phrase) ? 1 : 2,
      );
      return words.every((w) => text.includes(w));
    })
    .sort(
      (a, b) =>
        rank.get(a.id)! - rank.get(b.id)! ||
        (gen.get(a.id) ?? 999) - (gen.get(b.id) ?? 999) ||
        (a.birth?.y ?? 9999) - (b.birth?.y ?? 9999),
    );
}

/** "Đời 3, chi trưởng, 1889 – 1945" */
export function shortInfo(tree: Tree, person: Person): string {
  const { gen, branch, blood, spouses } = relations(tree);
  const g = gen.get(person.id);
  const mate = blood.has(person.id)
    ? undefined
    : spouses(person.id).find((s) => blood.has(s.person.id))?.person;
  return [
    mate &&
      `${person.gender === "F" ? "vợ" : "chồng"} ${mate.gender === "M" ? "ông" : "bà"} ${mate.name}`,
    g !== undefined && `đời ${g}`,
    branch.get(person.id),
    lifeText(person),
  ]
    .filter(Boolean)
    .join(", ")
    .replace(/^./, (c) => c.toUpperCase());
}

/** Danh sách kết quả tìm, dùng cho ô chọn người và ô tìm nhanh. */
export function useSearch(
  query: string | null,
  accept: ((p: Person) => boolean) | undefined,
  pick: (id: string) => void,
) {
  const tree = useTree();
  const [index, setIndex] = useState(0);
  const listId = useId();
  const found = useMemo(
    () => (query === null ? [] : findPeople(tree, query, accept).slice(0, 50)),
    // `accept` thường là hàm viết tại chỗ, chỉ cần tính lại khi câu tìm hoặc phả đổi.
    [tree, query],
  );
  useEffect(() => setIndex(0), [query]);
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step && found.length) {
      e.preventDefault();
      const next = (index + step + found.length) % found.length;
      setIndex(next);
      document
        .getElementById(`${listId}-${next}`)
        ?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && query !== null && found[index]) {
      e.preventDefault();
      pick(found[index].id);
    }
  };
  const list = (
    <div className="people-list" role="listbox" id={listId}>
      {found.map((p, i) => (
        <div
          key={p.id}
          id={`${listId}-${i}`}
          role="option"
          aria-selected={i === index}
          onMouseMove={() => setIndex(i)}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => pick(p.id)}
        >
          <Avatar person={p} size={32} />
          <span>
            <b>{p.name}</b>
            <small>{shortInfo(tree, p)}</small>
          </span>
        </div>
      ))}
      {!found.length && <p className="empty">Không tìm thấy ai.</p>}
    </div>
  );
  return {
    list,
    onKeyDown,
    aria: {
      role: "combobox",
      "aria-controls": listId,
      "aria-expanded": query !== null,
      "aria-activedescendant": found[index] ? `${listId}-${index}` : undefined,
    } as const,
  };
}

export function PersonPicker(props: {
  label: string;
  value?: string;
  onChange: (id?: string) => void;
  accept?: (p: Person) => boolean;
  placeholder?: string;
  /** Không cho bỏ trống. */
  required?: boolean;
}) {
  const tree = useTree();
  const [query, setQuery] = useState<string | null>(null);
  const popover = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const anchor = `--p${useId().replace(/\W/g, "")}`;
  const person = props.value ? tree.people[props.value] : undefined;
  const { list, onKeyDown, aria } = useSearch(query, props.accept, (id) => {
    props.onChange(id);
    setQuery(null);
    input.current?.blur();
  });
  const open = query !== null;
  useEffect(() => {
    if (open) popover.current?.showPopover();
    else popover.current?.hidePopover();
  }, [open]);
  return (
    <div className="picker" style={{ anchorName: anchor }}>
      {person && <Avatar person={person} size={26} />}
      <input
        {...aria}
        ref={input}
        aria-label={props.label}
        value={query ?? person?.name ?? ""}
        placeholder={person?.name ?? props.placeholder ?? "Gõ tên để tìm"}
        onFocus={() => setQuery("")}
        onBlur={() => setQuery(null)}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && open) {
            e.preventDefault();
            input.current?.blur();
          } else onKeyDown(e);
        }}
      />
      {person && !props.required && (
        <button
          type="button"
          className="icon"
          aria-label={`Bỏ chọn ${person.name}`}
          onClick={() => props.onChange(undefined)}
        >
          <X />
        </button>
      )}
      <div
        ref={popover}
        popover="manual"
        className="menu picker-list"
        style={{ positionAnchor: anchor }}
      >
        {list}
      </div>
    </div>
  );
}

export function Toasts() {
  const toasts = useStore((s) => s.toasts);
  // Hộp thoại đang mở thì mọi thứ ngoài nó đều trơ, dòng báo nằm trong đó mới bấm được.
  const host = useStore((s) => s.modals.at(-1)) ?? document.body;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Hiện lại để luôn nằm trên hộp thoại vừa mở.
    box.current?.hidePopover();
    // Hộp thoại chứa nó vừa bị gỡ thì thôi, `host` sẽ đổi ngay sau đó.
    if (toasts.length && box.current?.isConnected) box.current.showPopover();
  }, [toasts, host]);
  return createPortal(
    <div className="toasts" popover="manual" ref={box} role="status">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.tone ?? ""}`}>
          <span>{t.text}</span>
          {t.actions?.map((a) => (
            <button
              key={a.label}
              onClick={() => {
                dismiss(t.id);
                a.run();
              }}
            >
              {a.label}
            </button>
          ))}
          {t.tone !== "busy" && (
            <button
              className="icon"
              aria-label="Đóng thông báo"
              onClick={() => dismiss(t.id)}
            >
              <X />
            </button>
          )}
        </div>
      ))}
    </div>,
    host,
  );
}
