/**
 * Live 3D view. The Three.js chunk is requested after the first paint (never in the initial
 * JavaScript). Without WebGL, or if the chunk cannot be loaded, the schematic SVG of
 * `@e3d/scene3d` is shown instead, as an image: its markup is never injected in the page.
 */
import { canUseWebGL, describeScene, loadScene, renderFallbackSvg, sceneNotice } from '@e3d/scene3d';
import type { SceneHandle, SceneParams, ScenePreset, SceneView } from '@e3d/scene3d';
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ui } from '../strings';

type Status = 'pending' | 'loading' | 'ready' | 'fallback' | 'lost';

export interface ScenePanelProps {
  preset: ScenePreset;
  params: SceneParams;
  /** Gives the live scene to the parent (snapshot for the printable summary), or null. */
  onHandle?: (handle: SceneHandle | null) => void;
  /** Extra content laid over the view (derived quantities). */
  children?: ComponentChildren;
}

const VIEWS: readonly SceneView[] = ['default', 'top', 'front'];

/**
 * Bands of the view covered by the view buttons (top) and the figures (bottom), so that the scene
 * frames the product between them: nothing of it hides under a label.
 */
function coveredBands(view: HTMLElement): { top: number; bottom: number } {
  const buttons = view.querySelector<HTMLElement>('.scene__views');
  const chips = view.querySelector<HTMLElement>('.scene__chips');
  return {
    top: buttons ? buttons.offsetTop + buttons.offsetHeight : 0,
    bottom: chips && chips.offsetHeight > 0 ? view.clientHeight - chips.offsetTop : 0,
  };
}

/** Runs `task` once the browser has painted and is idle, so that the first render is never delayed. */
function afterFirstPaint(task: () => void): () => void {
  let cancelled = false;
  let timer = 0;
  let frame = requestAnimationFrame(() => {
    // The first callback runs before the frame is drawn, the second one after it.
    frame = requestAnimationFrame(() => {
      timer = window.setTimeout(() => {
        if (!cancelled) task();
      }, 0);
    });
  });
  return () => {
    cancelled = true;
    cancelAnimationFrame(frame);
    window.clearTimeout(timer);
  };
}

export function ScenePanel({ preset, params, onHandle, children }: ScenePanelProps): JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null);
  const viewBox = useRef<HTMLDivElement>(null);
  const handle = useRef<SceneHandle | null>(null);
  const latest = useRef({ params, onHandle });
  latest.current = { params, onHandle };
  const [status, setStatus] = useState<Status>('pending');
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<SceneView>('default');

  useEffect(() => {
    let disposed = false;
    const cancel = afterFirstPaint(() => {
      const element = canvas.current;
      if (!element || !canUseWebGL()) {
        setStatus('fallback');
        return;
      }
      setStatus('loading');
      loadScene(element, preset, latest.current.params, {
        // The view sits in a scrolling page: the wheel scrolls the page, pinch and drag move the camera.
        wheelZoom: false,
        onContextLost: () => {
          if (!disposed) setStatus('lost');
        },
        onContextRestored: () => {
          if (!disposed) setStatus('ready');
        },
      })
        .then((scene) => {
          if (disposed) {
            scene.dispose();
            return;
          }
          handle.current = scene;
          // Answers may have changed while the chunk was loading.
          scene.update(latest.current.params);
          setStatus('ready');
          latest.current.onHandle?.(scene);
        })
        .catch(() => {
          // No WebGL after all, or the 3D chunk could not be fetched: the schematic view takes over.
          if (!disposed) setStatus('fallback');
        });
    });
    return () => {
      disposed = true;
      cancel();
      const scene = handle.current;
      handle.current = null;
      if (scene) {
        latest.current.onHandle?.(null);
        scene.dispose();
      }
    };
  }, [preset, attempt]);

  useEffect(() => {
    handle.current?.update(params);
  }, [params]);

  // The covered bands follow the size of the view and of its labels (wrapping figures, narrow screen).
  const hasChips = children !== undefined && children !== null && children !== false;
  useEffect(() => {
    const box = viewBox.current;
    if (status !== 'ready' || !box) return undefined;
    const measure = (): void => handle.current?.setInsets?.(coveredBands(box));
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    for (const element of [box, box.querySelector('.scene__views'), box.querySelector('.scene__chips')]) if (element) observer.observe(element);
    return () => observer.disconnect();
  }, [status, hasChips]);

  const description = useMemo(() => describeScene(preset, params), [preset, params]);
  const notice = useMemo(() => sceneNotice(preset, params), [preset, params]);
  const fallbackSrc = useMemo(
    () => (status === 'fallback' ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(renderFallbackSvg(preset, params))}` : null),
    [status, preset, params],
  );

  return (
    <figure class="scene" data-status={status} aria-label={ui.scene.label} aria-describedby={fallbackSrc ? undefined : 'e3d-scene-description'}>
      {fallbackSrc ? null : (
        <p class="sr-only" id="e3d-scene-description">
          {description}
        </p>
      )}
      <div class="scene__view" ref={viewBox}>
        <canvas key={attempt} ref={canvas} class="scene__canvas" aria-hidden="true" hidden={status === 'fallback'} />
        {fallbackSrc ? <img class="scene__fallback" src={fallbackSrc} alt={description} /> : null}
        {status === 'pending' || status === 'loading' ? (
          <div class="scene__overlay" role="status">
            <span class="spinner" aria-hidden="true" />
            <span>{ui.scene.loading}</span>
          </div>
        ) : null}
        {status === 'lost' ? (
          <div class="scene__overlay scene__overlay--solid" role="status">
            <span>{ui.scene.lost}</span>
            <button
              class="button button--secondary button--small"
              type="button"
              onClick={() => {
                setStatus('pending');
                setAttempt((value) => value + 1);
              }}
            >
              {ui.scene.restart}
            </button>
          </div>
        ) : null}
        {status === 'ready' ? (
          <div class="scene__views" role="group" aria-label={ui.scene.viewsLabel}>
            {VIEWS.map((name) => (
              <button
                key={name}
                class="scene__view-button"
                type="button"
                aria-pressed={view === name}
                aria-label={ui.scene.views[name]}
                onClick={() => {
                  setView(name);
                  handle.current?.setView?.(name);
                }}
              >
                <span class="scene__view-long">{ui.scene.views[name]}</span>
                <span class="scene__view-short">{ui.scene.viewsShort[name]}</span>
              </button>
            ))}
          </div>
        ) : null}
        {children ? <div class="scene__chips">{children}</div> : null}
      </div>
      <figcaption class="scene__caption">
        {status === 'fallback' ? <p class="scene__note">{ui.scene.fallback}</p> : null}
        {notice ? <p class="scene__note">{notice}</p> : null}
        <details class="scene__details">
          <summary>{ui.scene.description}</summary>
          <p>{description}</p>
          <p>{preset.family === 'building' ? ui.scene.indicativeProperty : ui.scene.indicative}</p>
        </details>
      </figcaption>
    </figure>
  );
}
