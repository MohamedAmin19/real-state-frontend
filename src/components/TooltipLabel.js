import React, {
  createContext,
  useContext,
  useState,
  forwardRef,
  useRef,
  useImperativeHandle,
} from "react";

const TooltipCtx = createContext({ visible: true, toggle: () => {} });

/**
 * TooltipLayer
 * Wrap your <TooltipLabel/>s with this. It renders a center-top eye button
 * and exposes visibility to all tooltip children via context.
 */
export function TooltipLayer({ children }) {
  const [visible, setVisible] = useState(true);
  const toggle = () => setVisible((v) => !v);

  return (
    <TooltipCtx.Provider value={{ visible, toggle }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none", // labels are click-through
          zIndex: 5,
        }}
      >
        {/* 👁️ Center-top toggle (re-enable pointer events just for this button) */}
        <button
          onClick={toggle}
          title={visible ? "Hide labels" : "Show labels"}
          style={{
            pointerEvents: "auto",
            position: "absolute",
            top: 16,
            left: "50%",
            transform: "translateX(-50%)",
            border: "none",
            background: "rgba(255,255,255,0.95)",
            borderRadius: "9999px",
            width: 44,
            height: 44,
            fontSize: 20,
            cursor: "pointer",
            boxShadow: "0 4px 10px rgba(0,0,0,0.15)",
          }}
        >
          {visible ? "👁️" : "🙈"}
        </button>

        {children}
      </div>
    </TooltipCtx.Provider>
  );
}

/**
 * TooltipLabel
 * Parent calls ref.setScreenPosition(x, y, sceneVisible).
 * The label is shown iff (sceneVisible && layerVisible).
 */
const TooltipLabel = forwardRef(function TooltipLabel({ text, subtext }, ref) {
  const { visible: layerVisible } = useContext(TooltipCtx);
  const elRef = useRef(null);
  const lastSceneVisible = useRef(true);

  useImperativeHandle(ref, () => ({
    setScreenPosition: (x, y, sceneVisible = true) => {
      lastSceneVisible.current = sceneVisible;
      const el = elRef.current;
      if (!el) return;
      el.style.transform = `translate(-50%, -100%) translate(${x}px, ${y}px)`;
      el.style.display = layerVisible && sceneVisible ? "block" : "none";
    },
  }));

  // If the eye toggles when parent isn't updating positions, reflect it.
  const display = layerVisible && lastSceneVisible.current ? "block" : "none";

  return (
    <div
      ref={elRef}
      style={{
        position: "absolute",
        pointerEvents: "none",
        transform: "translate(-50%, -100%)",
        display,
      }}
    >
      {/* Badge */}
      <div
        style={{
          background: "#F4EEDC",
          color: "#1F3A1F",
          border: "1px solid #D6D2C8",
          borderRadius: 8,
          padding: "6px 10px",
          boxShadow: "0 6px 20px rgba(0,0,0,0.2)",
          textAlign: "center",
          minWidth: 90,
          fontFamily:
            "ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen",
        }}
      >
        <div style={{ fontWeight: 700, fontSize: 13, lineHeight: "16px" }}>
          {text}
        </div>
        {subtext ? (
          <div style={{ fontWeight: 500, fontSize: 12, opacity: 0.8 }}>
            {subtext}
          </div>
        ) : null}
      </div>

      {/* Tail */}
      <div
        style={{
          width: 0,
          height: 0,
          borderLeft: "8px solid transparent",
          borderRight: "8px solid transparent",
          borderTop: "10px solid #F4EEDC",
          margin: "0 auto",
          filter: "drop-shadow(0 2px 2px rgba(0,0,0,0.15))",
        }}
      />
    </div>
  );
});

export default TooltipLabel;
