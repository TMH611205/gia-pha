// Xem cả cuốn sách trước khi in: vẽ lại từng trang của chính tệp PDF.
import { Download, LayoutGrid } from "lucide-react";
import { getDocument, PDFWorker } from "pdfjs-dist";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import PdfThread from "pdfjs-dist/build/pdf.worker.min.mjs?worker";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { attempt } from "./store.ts";
import { Modal } from "./ui.tsx";

let worker: PDFWorker | undefined;
function read(bytes: Uint8Array) {
  worker ??= PDFWorker.create({ port: new PdfThread() });
  // Thư viện lấy luôn vùng nhớ được đưa, nên đưa bản chép.
  return getDocument({ data: bytes.slice(), worker });
}

/** Trang của từng chỗ được trỏ tới trong tệp PDF, trang đầu là 1. */
export async function pageNumbers(bytes: Uint8Array) {
  const task = read(bytes);
  try {
    const doc = await task.promise;
    const pages = new Map<string, number>();
    for (const [id, [page]] of Object.entries(await doc.getDestinations()))
      pages.set(id, (await doc.getPageIndex(page)) + 1);
    return pages;
  } finally {
    await task.destroy();
  }
}

export function BookView(props: {
  name: string;
  bytes: Uint8Array;
  onSave: () => void;
  onClose: () => void;
}) {
  const { name, bytes, onSave, onClose } = props;
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  /** Trang đang phóng to; 0 là bày cả cuốn. */
  const [open, setOpen] = useState(0);
  const last = useRef(0);
  const pages = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const task = read(bytes);
    void attempt(() =>
      task.promise.then(setDoc, (error) => {
        if (!task.destroyed) throw error;
      }),
    );
    return () => void task.destroy();
  }, [bytes]);
  useLayoutEffect(() => {
    const page = pages.current[open || last.current];
    page?.scrollIntoView({ block: open ? "start" : "center" });
    last.current = open;
  }, [open]);

  return (
    <Modal
      title={doc ? `${name}, ${doc.numPages} trang` : name}
      className={`book-view ${open ? "wide" : ""}`}
      onClose={onClose}
      footer={
        <>
          {open ? (
            <button type="button" className="btn" onClick={() => setOpen(0)}>
              <LayoutGrid /> Bày cả cuốn
            </button>
          ) : (
            <p className="muted">Bấm vào một trang để đọc.</p>
          )}
          <span className="space" />
          <button type="button" className="btn primary" onClick={onSave}>
            <Download /> Lưu PDF
          </button>
        </>
      }
    >
      {doc &&
        Array.from({ length: doc.numPages }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            aria-label={`Trang ${n}`}
            ref={(el) => void (pages.current[n] = el)}
            onClick={() => setOpen(open ? 0 : n)}
          >
            <Page doc={doc} n={n} />
          </button>
        ))}
    </Modal>
  );
}

/** Chỉ vẽ trang đang nằm gần khung nhìn, để sách vài trăm trang không tốn bộ nhớ. */
function Page({ doc, n }: { doc: PDFDocumentProxy; n: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  /** Bề ngang đang hiện, đổi thì vẽ lại cho nét. */
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = box.current!;
    const sight = new IntersectionObserver(
      (entries) => setNear(entries.at(-1)!.isIntersecting),
      { root: el.closest(".body"), rootMargin: "600px" },
    );
    const size = new ResizeObserver(() => setWidth(el.clientWidth));
    sight.observe(el);
    size.observe(el);
    return () => {
      sight.disconnect();
      size.disconnect();
    };
  }, []);
  useEffect(() => {
    const el = box.current!;
    if (!near || !width) return el.replaceChildren();
    let task: RenderTask | undefined;
    let left = false;
    void (async () => {
      const page = await doc.getPage(n);
      if (left) return;
      const full = page.getViewport({ scale: 1 });
      const scale = (width * devicePixelRatio) / full.width;
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      task = page.render({ canvas, viewport });
      await task.promise;
      // Vẽ xong mới thay, để trang không chớp.
      el.replaceChildren(canvas);
      // Đóng sách hoặc cuộn qua khi trang chưa vẽ xong thì bỏ dở.
    })().catch(() => {});
    return () => {
      left = true;
      task?.cancel();
    };
  }, [doc, n, near, width]);
  return <div ref={box} />;
}
