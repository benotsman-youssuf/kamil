import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import SideBar from "./layout/Sidebar.tsx";
import { Home } from "./pages/Home";
import Settings from "./pages/Settings";
import { SettingsProvider } from "./lib/settings";
import { SoundProvider } from "./components/SoundProvider";

const PublicArticle = lazy(() => import("./pages/PublicArticle"));

const router = createBrowserRouter([
  { path: "/", element: <Home /> },
  { path: "/pages/:id", element: <SideBar /> },
  { path: "/settings", element: <Settings /> },
  {
    path: "/p/:name/:slug",
    element: (
      <Suspense
        fallback={
          <div
            dir="rtl"
            className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-xs text-[var(--muted)]"
          >
            جارٍ تحميل المقال…
          </div>
        }
      >
        <PublicArticle />
      </Suspense>
    ),
  },
]);

createRoot(document.getElementById("root")!).render(
  <SettingsProvider>
    <SoundProvider>
      <RouterProvider router={router} />
    </SoundProvider>
  </SettingsProvider>
);
