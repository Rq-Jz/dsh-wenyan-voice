/**
 * dsh-wenyan-voice — 客户端半边
 *
 * 在输入框工具行（conversation.input.left）放一枚口吻胶囊：
 *   · 平时显示“口吻 · 当前风格 ⇄”；
 *   · 点一下 POST /dsh-wenyan-voice/style，宿主在雌小鬼与抽象傲娇之间轮换；
 *   · 按钮立刻更新成新风格并轻轻弹一下，下一轮回复就按新口吻来。
 *
 * 这是给 DSH 模块加载器吃的 bundle：顶层必须是 window.__ModuleLoader__.load，
 * 工厂里只用宿主提供的 react，不直接 import 任何运行时依赖。
 */
window.__ModuleLoader__.load({
  id: "dsh-wenyan-voice",
  factory: function (require) {
    var module = { exports: {} };
    var exports = module.exports;
    var React = require("react");
    var h = React.createElement;

    var PACKAGE_ID = "dsh-wenyan-voice";
    var SLOT_NAME = "conversation.input.left";
    var ENTRY_ID = "wenyan-voice-toggle";
    var ENTRY_ORDER = 60;
    var ENDPOINT = "/dsh-wenyan-voice/style";
    var STYLE_TAG_ID = PACKAGE_ID + "-toggle-css";

    var CSS = [
      ".dsh-wv-toggle{--dsh-wv-accent:#ff7fae;display:inline-flex;align-items:center;gap:5px;box-sizing:border-box;height:28px;padding:0 10px 0 9px;border:1px solid color-mix(in srgb,var(--dsh-wv-accent) 34%,transparent);border-radius:999px;background:color-mix(in srgb,var(--dsh-wv-accent) 10%,transparent);color:inherit;font:inherit;font-size:12.5px;font-weight:500;line-height:1;white-space:nowrap;cursor:pointer;user-select:none;-webkit-tap-highlight-color:transparent;transition:background-color .18s ease,border-color .18s ease,box-shadow .18s ease,transform .14s ease}",
      ".dsh-wv-toggle[data-tone=\"tsundere\"]{--dsh-wv-accent:#ffad66}",
      ".dsh-wv-toggle[data-tone=\"neutral\"]{--dsh-wv-accent:#9aa7ff}",
      ".dsh-wv-toggle:hover:not(:disabled){background:color-mix(in srgb,var(--dsh-wv-accent) 18%,transparent);border-color:color-mix(in srgb,var(--dsh-wv-accent) 58%,transparent);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsh-wv-accent) 10%,transparent)}",
      ".dsh-wv-toggle:active:not(:disabled){transform:scale(.97)}",
      ".dsh-wv-toggle:focus-visible{outline:2px solid var(--dsh-wv-accent);outline-offset:2px}",
      ".dsh-wv-toggle:disabled{cursor:progress;opacity:.68}",
      ".dsh-wv-toggle[data-error=\"true\"]{--dsh-wv-accent:#ff6b6b;border-style:dashed}",
      ".dsh-wv-dot{width:7px;height:7px;flex:none;border-radius:50%;background:var(--dsh-wv-accent);box-shadow:0 0 7px color-mix(in srgb,var(--dsh-wv-accent) 68%,transparent)}",
      ".dsh-wv-prefix{font-size:11.5px;letter-spacing:.02em;opacity:.62}",
      ".dsh-wv-sep{opacity:.35}",
      ".dsh-wv-name{font-weight:600;letter-spacing:.01em}",
      ".dsh-wv-swap{display:inline-block;margin-left:1px;font-size:13px;line-height:1;opacity:.68;transition:transform .2s ease,opacity .18s ease}",
      ".dsh-wv-toggle:hover:not(:disabled) .dsh-wv-swap{transform:translateX(2px) rotate(180deg);opacity:1}",
      "@keyframes dsh-wv-pop{0%{transform:scale(1)}35%{transform:scale(1.07) rotate(-1.5deg)}70%{transform:scale(.985) rotate(.6deg)}100%{transform:scale(1) rotate(0)}}",
      ".dsh-wv-toggle[data-fresh=\"true\"]{animation:dsh-wv-pop .38s cubic-bezier(.22,1.4,.36,1)}",
      "@media (max-width:720px){.dsh-wv-prefix,.dsh-wv-sep{display:none}}",
      "@media (prefers-reduced-motion:reduce){.dsh-wv-toggle,.dsh-wv-swap{transition:none!important}.dsh-wv-toggle[data-fresh=\"true\"]{animation:none!important}}",
    ].join("\n");

    function installStyles() {
      if (typeof document === "undefined" || !document.head) return;
      var existing = document.getElementById(STYLE_TAG_ID);
      if (existing) {
        if (existing.textContent !== CSS) existing.textContent = CSS;
        return;
      }
      var style = document.createElement("style");
      style.id = STYLE_TAG_ID;
      style.textContent = CSS;
      document.head.appendChild(style);
    }

    function toneOf(styleName) {
      if (styleName === "抽象傲娇") return "tsundere";
      if (styleName === "雌小鬼") return "mesugaki";
      return "neutral";
    }

    function pickState(value) {
      if (!value || typeof value !== "object") return null;
      if (typeof value.current !== "string" || typeof value.next !== "string") return null;
      if (!value.current.trim() || !value.next.trim()) return null;
      return { current: value.current, next: value.next };
    }

    function requestState(method) {
      return fetch(ENDPOINT, {
        method: method,
        credentials: "same-origin",
        cache: "no-store",
        headers: { accept: "application/json" },
      }).then(function (response) {
        if (!response.ok) {
          var error = new Error("dsh-wenyan-voice: style request failed with HTTP " + response.status);
          error.status = response.status;
          throw error;
        }
        return response.json();
      }).then(function (value) {
        var picked = pickState(value);
        if (!picked) throw new Error("dsh-wenyan-voice: unexpected style state");
        return picked;
      });
    }

    function VoiceToggle() {
      var stateHook = React.useState(null);
      var state = stateHook[0];
      var setState = stateHook[1];
      var pendingHook = React.useState(false);
      var pending = pendingHook[0];
      var setPending = pendingHook[1];
      var errorHook = React.useState(false);
      var error = errorHook[0];
      var setError = errorHook[1];
      var hiddenHook = React.useState(false);
      var hidden = hiddenHook[0];
      var setHidden = hiddenHook[1];
      var freshHook = React.useState(false);
      var fresh = freshHook[0];
      var setFresh = freshHook[1];
      var aliveRef = React.useRef(true);
      var timerRef = React.useRef(0);

      React.useEffect(function () {
        var live = true;
        aliveRef.current = true;
        requestState("GET").then(function (next) {
          if (!live) return;
          setState(next);
          setError(false);
          setHidden(false);
        }).catch(function (reason) {
          if (!live) return;
          if (reason && (reason.status === 403 || reason.status === 404)) setHidden(true);
          else setError(true);
        });
        return function () {
          live = false;
          aliveRef.current = false;
          if (timerRef.current) window.clearTimeout(timerRef.current);
        };
      }, []);

      if (hidden) return null;

      if (!state) {
        if (!error) return null;
        return h("button", {
          type: "button",
          className: "dsh-wv-toggle",
          "data-tone": "neutral",
          "data-error": "true",
          title: "口吻读取失败，点一下重试。",
          "aria-label": "口吻读取失败，点击重试",
          onClick: function () {
            setError(false);
            setHidden(false);
            requestState("GET").then(function (next) {
              if (aliveRef.current) setState(next);
            }).catch(function (reason) {
              if (aliveRef.current && !(reason && (reason.status === 403 || reason.status === 404))) setError(true);
              if (aliveRef.current && reason && (reason.status === 403 || reason.status === 404)) setHidden(true);
            });
          },
        }, h("span", { className: "dsh-wv-dot", "aria-hidden": "true" }), h("span", { className: "dsh-wv-name" }, "口吻 ?"));
      }

      function switchTone() {
        if (pending) return;
        setPending(true);
        setError(false);
        requestState("POST").then(function (next) {
          if (!aliveRef.current) return;
          setState(next);
          setFresh(true);
          if (timerRef.current) window.clearTimeout(timerRef.current);
          timerRef.current = window.setTimeout(function () {
            if (aliveRef.current) setFresh(false);
          }, 440);
        }).catch(function () {
          if (aliveRef.current) setError(true);
        }).finally(function () {
          if (aliveRef.current) setPending(false);
        });
      }

      var title = error
        ? "刚才没切成，再点一下试试。当前口吻：" + state.current + "。"
        : "当前口吻：" + state.current + "。点一下切到：" + state.next + "。";
      var ariaLabel = error
        ? "口吻切换失败，当前" + state.current + "，点击重试"
        : "切换口吻：当前" + state.current + "，点击换成" + state.next;

      return h("button", {
        type: "button",
        className: "dsh-wv-toggle",
        "data-tone": toneOf(state.current),
        "data-fresh": fresh ? "true" : undefined,
        "data-error": error ? "true" : undefined,
        title: title,
        "aria-label": ariaLabel,
        disabled: pending,
        onClick: switchTone,
      },
        h("span", { className: "dsh-wv-dot", "aria-hidden": "true" }),
        h("span", { className: "dsh-wv-prefix" }, "口吻"),
        h("span", { className: "dsh-wv-sep", "aria-hidden": "true" }, "·"),
        h("span", { className: "dsh-wv-name" }, state.current),
        h("span", { className: "dsh-wv-swap", "aria-hidden": "true" }, pending ? "…" : "⇄")
      );
    }

    function apply(ctx) {
      installStyles();
      try {
        ctx.effect(function () {
          return ctx.slots.inject(SLOT_NAME, function () {
            return ctx.slots.register({
              name: SLOT_NAME,
              id: ENTRY_ID,
              order: ENTRY_ORDER,
              label: function () { return "说话口吻切换"; },
            }, VoiceToggle);
          });
        }, "dsh-wenyan-voice: tone toggle");
      } catch (error) {
        try { console.error("[dsh-wenyan-voice] slot registration failed:", error); } catch (_) { /* ignore */ }
      }
    }

    installStyles();
    exports.apply = apply;
    exports.inject = ["slots"];
    exports.__internals = {
      PACKAGE_ID: PACKAGE_ID,
      SLOT_NAME: SLOT_NAME,
      ENTRY_ID: ENTRY_ID,
      ENTRY_ORDER: ENTRY_ORDER,
      ENDPOINT: ENDPOINT,
      CSS: CSS,
      toneOf: toneOf,
      pickState: pickState,
    };
    return module.exports;
  },
});
