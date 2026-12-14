import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { App } from "./app/App";
import "./app/theme.css";
import "./app/styles.css";

const root = document.getElementById("root")!;
const app = <StrictMode><App /></StrictMode>;
if (root.hasChildNodes()) hydrateRoot(root, app);
else createRoot(root).render(app);
