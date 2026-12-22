import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { loadFonts } from "./fonts.ts";
import { boot } from "./store.ts";
import "./styles.css";

await Promise.all([loadFonts(), boot()]);
createRoot(document.getElementById("root")!).render(<App />);
