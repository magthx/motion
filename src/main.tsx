import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";

// React.StrictMode is intentionally omitted: it double-invokes effects in dev,
// which races with Tauri's __TAURI_INTERNALS__ IPC injection and causes
// spurious "transformCallback" errors. Tauri event listeners are managed
// carefully per-download, so StrictMode's safety net is not needed here.
ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <App />,
);
