import { contextBridge, ipcRenderer } from "electron";
import { METHODS } from "../shared/api.ts";

const call =
  (method: string) =>
  async (...args: unknown[]) => {
    try {
      return await ipcRenderer.invoke(method, ...args);
    } catch (error) {
      // Electron bọc lỗi trong "Error invoking remote method '...': Error: ..."
      const text = error instanceof Error ? error.message : String(error);
      throw new Error(text.replace(/^Error invoking.*?: (\w*Error: )?/, ""));
    }
  };

contextBridge.exposeInMainWorld("api", {
  ...Object.fromEntries(METHODS.map((m) => [m, call(m)])),
  on(name: string, listener: (value: unknown) => void) {
    const handler = (_: unknown, value: unknown) => listener(value);
    ipcRenderer.on(`event:${name}`, handler);
    return () => ipcRenderer.off(`event:${name}`, handler);
  },
});
