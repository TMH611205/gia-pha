import { useState } from "react";
import { dateError } from "../../core/dates.ts";
import type { ClanEvent } from "../../core/types.ts";
import { commit, set, show, useStore, useTree } from "./store.ts";
import type { Dialog, Prompt } from "./store.ts";
import { autoFocus, Field, Modal, Seg, useSearch } from "./ui.tsx";

export function AskDialog(props: Extract<Prompt, { kind: "ask" }>) {
  const { title, text, choices, done } = props;
  return (
    <Modal
      title={title}
      className="ask"
      onClose={() => done(null)}
      footer={
        <>
          <button
            type="button"
            className="btn"
            ref={autoFocus}
            onClick={() => done(null)}
          >
            Hủy
          </button>
          {choices.map((c) => (
            <button
              key={c.value}
              type="button"
              className={`btn ${c.look ?? ""}`}
              onClick={() => done(c.value)}
            >
              {c.label}
            </button>
          ))}
        </>
      }
    >
      <p className="prose">{text}</p>
    </Modal>
  );
}

export function InputDialog(props: Extract<Prompt, { kind: "input" }>) {
  const [value, setValue] = useState(props.value);
  const name = value.trim();
  return (
    <Modal
      title={props.title}
      className="ask"
      onClose={() => props.done(null)}
      onSubmit={() => name && props.done(name)}
      footer={
        <>
          <button
            type="button"
            className="btn"
            onClick={() => props.done(null)}
          >
            Hủy
          </button>
          <button className="btn primary" disabled={!name}>
            {props.action}
          </button>
        </>
      }
    >
      <Field label={props.label}>
        <input
          className="input big"
          ref={autoFocus}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </Field>
    </Modal>
  );
}

export function SearchDialog() {
  const [query, setQuery] = useState("");
  const tab = useStore((s) => s.tab);
  const close = () => set({ dialog: null });
  const { list, onKeyDown, aria } = useSearch(query, undefined, (id) => {
    close();
    // Các trang không có hồ sơ bên phải thì về phả đồ để thấy người vừa tìm.
    show(id, tab === "people" ? "people" : "tree");
  });
  return (
    <Modal title="Tìm người" className="search" onClose={close}>
      <input
        {...aria}
        className="input big"
        ref={autoFocus}
        aria-label="Tên người cần tìm"
        placeholder="Gõ tên, không cần dấu"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={onKeyDown}
      />
      {list}
    </Modal>
  );
}

export function EventForm({ event }: Extract<Dialog, { kind: "event" }>) {
  const tree = useTree();
  const [draft, setDraft] = useState<ClanEvent>(
    () =>
      event ?? { id: crypto.randomUUID(), title: "", d: 0, m: 0, lunar: true },
  );
  const [problem, setProblem] = useState("");
  const put = (patch: Partial<ClanEvent>) => {
    setDraft({ ...draft, ...patch });
    setProblem("");
  };
  const close = () => set({ dialog: null });
  const submit = () => {
    const title = draft.title.trim();
    if (!title) return setProblem("Hãy nhập tên việc họ.");
    if (!draft.d || !draft.m) return setProblem("Hãy nhập ngày và tháng.");
    const wrong = dateError(draft);
    if (wrong) return setProblem(wrong);
    const saved = { ...draft, title };
    commit({
      ...tree,
      events: event
        ? tree.events.map((e) => (e.id === saved.id ? saved : e))
        : [...tree.events, saved],
    });
    close();
  };
  const number = (key: "d" | "m", label: string) => (
    <Field label={label} className="tiny">
      <input
        className="input"
        inputMode="numeric"
        value={draft[key] || ""}
        onChange={(e) =>
          put({ [key]: Number(e.target.value.replace(/\D/g, "").slice(0, 2)) })
        }
      />
    </Field>
  );
  return (
    <Modal
      title={event ? "Sửa việc họ" : "Thêm việc họ"}
      className="ask"
      onClose={close}
      onSubmit={submit}
      footer={
        <>
          {problem && (
            <p className="error" role="alert">
              {problem}
            </p>
          )}
          <span className="space" />
          {event && (
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                commit({
                  ...tree,
                  events: tree.events.filter((e) => e.id !== event.id),
                });
                close();
              }}
            >
              Xóa
            </button>
          )}
          <button type="button" className="btn" onClick={close}>
            Hủy
          </button>
          <button className="btn primary">Lưu</button>
        </>
      }
    >
      <Field label="Tên việc">
        <input
          className="input"
          ref={autoFocus}
          placeholder="Chạp họ, họp mặt đầu xuân, khuyến học…"
          value={draft.title}
          onChange={(e) => put({ title: e.target.value })}
        />
      </Field>
      <div className="row bottom">
        {number("d", "Ngày")}
        {number("m", "Tháng")}
        <Seg
          label="Loại lịch"
          value={draft.lunar ? "am" : "duong"}
          options={[
            { value: "am", label: "Âm lịch" },
            { value: "duong", label: "Dương lịch" },
          ]}
          onChange={(v) => put({ lunar: v === "am" })}
        />
      </div>
      <Field label="Địa điểm">
        <input
          className="input"
          value={draft.place ?? ""}
          onChange={(e) => put({ place: e.target.value || undefined })}
        />
      </Field>
      <Field label="Ghi chú">
        <textarea
          className="input"
          rows={3}
          value={draft.note ?? ""}
          onChange={(e) => put({ note: e.target.value || undefined })}
        />
      </Field>
    </Modal>
  );
}
