"use client";

import { useEffect, useRef, useState } from "react";
import type { TurnstileSize, TurnstileTheme, TurnstileWidgetProps } from "./types.js";
import { TURNSTILE_SCRIPT_URL } from "./verify.js";

interface TurnstileGlobalApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      action?: string;
      cData?: string;
      theme?: TurnstileTheme;
      size?: TurnstileSize;
      callback: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: (errorCode?: string) => void;
    },
  ) => string;
  reset: (widgetId: string) => void;
  remove?: (widgetId: string) => void;
}

function getTurnstileGlobal(): TurnstileGlobalApi | null {
  if (typeof window === "undefined") {
    return null;
  }
  const win = window as unknown as { turnstile?: TurnstileGlobalApi };
  return win.turnstile ?? null;
}

let scriptLoadPromise: Promise<TurnstileGlobalApi> | null = null;

/**
 * Deduplicated, framework-agnostic loader for Cloudflare Turnstile's explicit-render script.
 * Safe to call from multiple mounted widgets simultaneously across Next.js, Vite, Remix, or Astro.
 */
export function loadTurnstileScript(): Promise<TurnstileGlobalApi> {
  const existing = getTurnstileGlobal();
  if (existing !== null) {
    return Promise.resolve(existing);
  }
  if (typeof document === "undefined") {
    return Promise.reject(new Error("Turnstile script can only load in a browser environment."));
  }
  if (scriptLoadPromise !== null) {
    return scriptLoadPromise;
  }

  scriptLoadPromise = new Promise<TurnstileGlobalApi>((resolve, reject) => {
    const scriptId = "turnstile-edge-kit-script";
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;

    const finish = () => {
      const api = getTurnstileGlobal();
      if (api !== null) {
        resolve(api);
      } else {
        scriptLoadPromise = null;
        reject(new Error("Cloudflare Turnstile script loaded without exposing window.turnstile."));
      }
    };

    const fail = () => {
      scriptLoadPromise = null;
      reject(new Error("Failed to load Cloudflare Turnstile script."));
    };

    if (script === null) {
      script = document.createElement("script");
      script.id = scriptId;
      script.src = TURNSTILE_SCRIPT_URL;
      script.async = true;
      script.defer = true;
      script.addEventListener("load", finish, { once: true });
      script.addEventListener("error", fail, { once: true });
      document.head.appendChild(script);
    } else {
      script.addEventListener("load", finish, { once: true });
      script.addEventListener("error", fail, { once: true });
    }
  });

  return scriptLoadPromise;
}

/**
 * Explicit-render Cloudflare Turnstile React component (React 18/19, framework-agnostic).
 * Automatically loads `api.js?render=explicit` once, cleans up on unmount, and resets via `resetSignal`.
 */
export function TurnstileWidget({
  siteKey,
  action,
  cData,
  theme = "auto",
  size = "normal",
  resetSignal = 0,
  className,
  testId,
  onToken,
  onExpire,
  onError,
}: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  const onExpireRef = useRef(onExpire);
  const onErrorRef = useRef(onError);
  const [api, setApi] = useState<TurnstileGlobalApi | null>(() => getTurnstileGlobal());

  useEffect(() => {
    onTokenRef.current = onToken;
    onExpireRef.current = onExpire;
    onErrorRef.current = onError;
  }, [onToken, onExpire, onError]);

  const cleanSiteKey = siteKey?.trim() ?? "";

  useEffect(() => {
    if (cleanSiteKey.length === 0 || api !== null) {
      return;
    }
    let active = true;
    void loadTurnstileScript()
      .then((loaded) => {
        if (active) {
          setApi(loaded);
        }
      })
      .catch(() => {
        if (active) {
          onTokenRef.current("");
          onErrorRef.current?.("script-load-failed");
        }
      });
    return () => {
      active = false;
    };
  }, [cleanSiteKey, api]);

  useEffect(() => {
    if (cleanSiteKey.length === 0 || api === null) {
      return;
    }
    const container = containerRef.current;
    if (container === null || widgetIdRef.current !== null) {
      return;
    }

    widgetIdRef.current = api.render(container, {
      sitekey: cleanSiteKey,
      ...(action !== undefined ? { action } : {}),
      ...(cData !== undefined ? { cData } : {}),
      theme,
      size,
      callback: (token: string) => {
        onTokenRef.current(token);
      },
      "expired-callback": () => {
        onTokenRef.current("");
        onExpireRef.current?.();
      },
      "error-callback": (errorCode?: string) => {
        onTokenRef.current("");
        onErrorRef.current?.(errorCode);
      },
    });

    return () => {
      const id = widgetIdRef.current;
      widgetIdRef.current = null;
      if (id !== null) {
        api.remove?.(id);
      }
    };
  }, [cleanSiteKey, api, action, cData, theme, size]);

  useEffect(() => {
    if (resetSignal === 0) {
      return;
    }
    const id = widgetIdRef.current;
    if (id !== null) {
      getTurnstileGlobal()?.reset(id);
    }
    onTokenRef.current("");
  }, [resetSignal]);

  if (cleanSiteKey.length === 0) {
    return null;
  }

  return (
    <div
      className={className}
      data-testid={testId ?? (action ? `turnstile-widget-${action}` : "turnstile-widget")}
    >
      <div ref={containerRef} />
    </div>
  );
}

export type { TurnstileSize, TurnstileTheme, TurnstileWidgetProps } from "./types.js";
