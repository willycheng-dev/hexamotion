import { lazy, useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { WorkspaceLoader } from "./workspace-loader";
import { useProduction } from "./film-slot";
import { Clapperboard, BookOpen, Gamepad2, PanelsTopLeft, SlidersHorizontal } from "lucide-react";
import { LightControls, useDisplay } from "./console-elements";
import Studio from "./studio";
import { Glide } from "./v9/glide";
import { MotionRoot } from "./v9/motion-root";
import { settleLaunchPreview } from "./launch-state";
import { isWorld } from "../lib/worlds/types";
import { locale, languageSwitchHref, otherLocale, otherLocaleLabel } from "../lib/locale";
import {
  readWorkspaceRoute,
  workspacePath,
  type LabPanel,
  type ReferenceKind,
  type SceneId,
  type StudioSheet,
  type WorkspaceRoute,
} from "../lib/workspace-route";

const Lab = lazy(() => import("./station-lab"));
const Reference = lazy(() => import("./workspace-reference"));
const currentRoute = () => readWorkspaceRoute(new URL(location.href));
type Overlay = "sheet" | "reference";

function HexLogo() {
  return (
    <img
      data-emblem
      className="station-emblem"
      src={import.meta.env.BASE_URL + "stage/mark.png"}
      alt=""
      draggable={false}
      width={31}
      height={31}
    />
  );
}

export default function Station() {
  const [route, setRoute] = useState(currentRoute);
  const { stage } = useDisplay();
  const [usedLab, setUsedLab] = useState(!!route.panel);
  const [usedStudio, setUsedStudio] = useState(!route.panel);
  const lastPlay = useRef<LabPanel>(
    route.panel && route.panel !== "engineering" && route.panel !== "film" ? route.panel : "free",
  );
  const lastLab = useRef<LabPanel>(route.panel || "free");
  const [announced, announce] = useState("");
  const commit = useCallback(
    (next: WorkspaceRoute, replace = false, overlay: Overlay | null = null) => {
      const path = workspacePath(next);
      if (location.pathname + location.search + location.hash !== path) {
        const state = { ...history.state, stationOverlay: overlay };
        if (replace) history.replaceState(state, "", path);
        else history.pushState(state, "", path);
      }
      setRoute(next);
    },
    [],
  );
  useEffect(() => {
    const restore = () => setRoute(currentRoute());
    if (location.pathname === "/lab.html" || location.hash === "#scenarios")
      history.replaceState(history.state, "", workspacePath(currentRoute()));
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  useEffect(() => {
    if (route.reference) settleLaunchPreview("ready");
    if (route.panel) {
      setUsedLab(true);
      lastLab.current = route.panel;
      if (route.panel !== "engineering" && route.panel !== "film") lastPlay.current = route.panel;
    } else setUsedStudio(true);
    const title =
      route.reference === "manual"
        ? "系統手冊"
        : route.reference === "verification"
          ? "驗證紀錄"
          : route.reference
            ? "素材來源"
            : !route.panel
              ? "場景控制艙"
              : route.panel === "engineering"
                ? "工程工作臺"
                : "物理遊樂場";
    document.title = title + " · HEXAMOTION";
    announce(title);
  }, [route.panel, route.reference]);
  function closeOverlay(kind: Overlay) {
    const r = currentRoute();
    if (history.state?.stationOverlay === kind) {
      history.back();
      return;
    }
    commit({ ...r, [kind]: null }, true);
  }
  const sheet = (value: StudioSheet | null) => {
    const r = currentRoute();
    if (!value) {
      if (r.sheet) closeOverlay("sheet");
      return;
    }
    if (value === r.sheet) return;
    commit({ ...r, sheet: value, reference: null }, !!r.sheet, "sheet");
  };
  function openReference(kind: ReferenceKind) {
    const r = currentRoute();
    if (kind !== r.reference) commit({ ...r, reference: kind }, !!r.reference, "reference");
  }
  const production = useProduction(
    [route.panel, route.scene, route.reference].join("/"),
    route.panel === "film",
    () => {
      const r = currentRoute();
      commit({ ...r, panel: lastPlay.current }, true);
    },
  );
  function enter(panel: LabPanel | null, scene?: SceneId) {
    const r = currentRoute();
    const next = {
      ...r,
      panel,
      scene: scene ?? r.scene,
      sheet: null,
      reference: null,
      maze: panel === "maze" ? r.maze : null,
      challenge: panel === "challenge" ? r.challenge : null,
    };
    commit(next, !!(r.sheet || r.reference));
  }
  function sceneSelected(next: SceneId, repair = false) {
    const r = currentRoute();
    if (next === r.scene && !r.sheet && !repair) return;
    commit({ ...r, scene: next, sheet: null }, repair || !!r.sheet);
  }
  function navigate(raw: string) {
    const url = new URL(raw, location.href);
    if (url.origin !== location.origin) return false;
    const p = url.pathname;
    if (p === "/docs/english.html") {
      openReference("manual");
      return true;
    }
    if (p === "/docs/" || p === "/docs" || p === "/docs/index.html") {
      openReference("manual");
      return true;
    }
    if (p === "/verification.html" || p === "/verification.en.html") {
      openReference("verification");
      return true;
    }
    if (p === import.meta.env.BASE_URL + "stage/credits.txt") {
      openReference("credits:stage");
      return true;
    }
    const credit = p.match(/^\/worlds\/([^/]+)\/credits\.txt$/)?.[1];
    if (credit && isWorld(credit)) {
      openReference(`credits:${credit}`);
      return true;
    }
    if (p !== "/" && p !== "/index.html" && p !== "/lab.html") return false;
    const target = readWorkspaceRoute(url),
      r = currentRoute();
    if (target.reference) {
      openReference(target.reference);
      return true;
    }
    if (target.sheet) {
      if (!r.panel) sheet(target.sheet);
      else commit({ ...r, panel: null, sheet: target.sheet, reference: null }, false, "sheet");
      return true;
    }
    if (!url.searchParams.has("scene")) target.scene = r.scene;
    commit(target, !!(r.reference || r.sheet));
    return true;
  }
  function intercept(event: MouseEvent) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const el = (event.target as Element).closest?.("a[href]");
    if (
      !(el instanceof HTMLAnchorElement) ||
      el.hasAttribute("download") ||
      el.hasAttribute("data-language-switch") ||
      el.getAttribute("href")?.startsWith("#")
    )
      return;
    if (navigate(el.href)) event.preventDefault();
  }
  const mode = route.panel === "engineering" ? "engineering" : route.panel ? "play" : "studio";
  const tabs = [
    {
      key: "studio",
      name: "場景控制",
      short: locale === "en" ? "Scene" : "情境",
      icon: PanelsTopLeft,
      panel: null,
    },
    {
      key: "play",
      name: "遊樂場",
      short: locale === "en" ? "Play" : "遊樂場",
      icon: Gamepad2,
      panel: route.panel && route.panel !== "engineering" ? route.panel : lastPlay.current,
    },
    {
      key: "engineering",
      name: "工程臺",
      short: locale === "en" ? "Lab" : "工程臺",
      icon: SlidersHorizontal,
      panel: "engineering" as const,
    },
  ] as const;
  return (
    <MotionRoot>
      <div
        className="station-app"
        data-stage={stage}
        data-inspection={stage === "inspection"}
        onClick={intercept}
      >
        <header className="station-topbar">
          <div className="station-topbar-inner">
            <a
              href={workspacePath({
                ...route,
                panel: null,
                reference: null,
                sheet: null,
              })}
              className="station-brand"
              aria-label="HEXAMOTION 場景控制"
            >
              <span className="brand-mark">
                <HexLogo />
              </span>
              <b>
                HEXA<span>MOTION</span>
              </b>
            </a>
            <nav className="station-tabs" aria-label="主要工作區">
              {tabs.map(({ key, name, short, icon: Icon, panel }) => (
                <a
                  key={key}
                  aria-label={name}
                  aria-current={mode === key ? "page" : undefined}
                  href={workspacePath({
                    ...route,
                    panel,
                    sheet: null,
                    reference: null,
                  })}
                >
                  <Icon size={17} />
                  <span>{name}</span>
                  <small aria-hidden="true">{short}</small>
                </a>
              ))}
              <Glide />
            </nav>
            <LightControls />
            <button
              type="button"
              className="station-film"
              data-director="open"
              aria-label="導播台"
              title="導播台"
              onClick={() => {
                if (route.sheet) sheet(null);
                production.open();
              }}
            >
              <Clapperboard size={18} />
              <span>導播台</span>
            </button>
            <button
              type="button"
              className="station-doc"
              onClick={() => openReference("manual")}
              aria-label="開啟系統手冊"
            >
              <BookOpen size={18} />
              <span>手冊</span>
            </button>
            {!import.meta.env.DEV && (
              <a
                className="station-language"
                data-language-switch
                aria-label={otherLocaleLabel}
                hrefLang={otherLocale}
                lang={otherLocale}
                href={languageSwitchHref(new URL(location.href))}
              >
                <span>{otherLocaleLabel}</span>
                <b aria-hidden="true">{otherLocale === "en" ? "EN" : "繁"}</b>
              </a>
            )}
          </div>
        </header>
        <div className="station-content">
          {(usedStudio || !route.panel) && (
            <div
              className="station-workspace station-studio"
              hidden={!!route.panel}
              inert={!!route.panel}
            >
              <Studio
                production={production}
                stage={stage}
                running={!route.panel && !route.reference}
                requestedScene={route.scene}
                dialog={!route.panel && !route.reference ? route.sheet : null}
                setDialog={sheet}
                onSceneChange={sceneSelected}
              />
            </div>
          )}
          {(usedLab || !!route.panel) && (
            <div
              className="station-workspace station-lab dark"
              hidden={!route.panel}
              inert={!route.panel}
            >
              <WorkspaceLoader screen="lab" back={() => enter(null)}>
                <Lab
                  production={production}
                  stage={stage}
                  maze={route.maze}
                  challenge={route.challenge}
                  active={!!route.panel && !route.reference}
                  panel={route.panel ?? lastLab.current}
                  onPanelChange={enter}
                  onCourse={(id, kind) => {
                    const r = currentRoute();
                    const panel = kind ?? r.panel;
                    if (panel === "maze" || panel === "challenge") {
                      commit(
                        {
                          ...r,
                          panel,
                          maze: panel === "maze" ? id : null,
                          challenge: panel === "challenge" ? id : null,
                        },
                        r.panel === panel,
                      );
                    }
                  }}
                  onHome={() => enter(null)}
                  onDocument={openReference}
                />
              </WorkspaceLoader>
            </div>
          )}
        </div>
        {route.reference && (
          <WorkspaceLoader screen="reference" back={() => closeOverlay("reference")}>
            <Reference
              kind={route.reference}
              scene={route.scene}
              onSwitch={openReference}
              onClose={() => closeOverlay("reference")}
              onNavigate={navigate}
            />
          </WorkspaceLoader>
        )}
        <span className="station-announcement" role="status">
          {announced}
        </span>
      </div>
    </MotionRoot>
  );
}
