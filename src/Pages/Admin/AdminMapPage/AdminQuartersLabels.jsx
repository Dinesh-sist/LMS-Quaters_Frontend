// AdminQuartersLabels.jsx
// A small white label with the Quarter Type in the middle of every building.
// It grows with the zoom, and it is hidden when the map is zoomed far out.
// The labels are drawn by the browser. They do not touch the saved tiles.
// Data comes once from /api/quarter-search/labels (read only).
import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { useMap } from "react-leaflet";
import { getBuildingLabels } from "../../../api";

// Easy to change: the lowest zoom where labels show, and the size at each zoom
const MIN_ZOOM = 18;
const SIZES = {
  18: { fs: 7, op: 0.8 }, // fs = font size in pixels, op = how solid the label is
  19: { fs: 10, op: 0.9 },
  20: { fs: 13, op: 1 },
  21: { fs: 17, op: 1 },
  22: { fs: 21, op: 1 },
};
const sizeFor = (z) => (z < MIN_ZOOM ? null : SIZES[Math.min(z, 22)]);

// Makes the text safe to put inside HTML
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export default function AdminQuartersLabels() {
  const map = useMap();
  const boxRef = useRef(null);
  const [labels, setLabels] = useState([]);
  const [show, setShow] = useState(true);
  const [zoom, setZoom] = useState(map.getZoom());

  // Clicks on the button must not click the map
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    L.DomEvent.disableClickPropagation(el);
  }, []);

  // Load the labels once
  useEffect(() => {
    getBuildingLabels()
      .then((r) => setLabels(r.labels || []))
      .catch((err) => console.warn("Could not load the labels", err));
  }, []);

  // Remember the zoom (only for the hint on the button)
  useEffect(() => {
    const onZoom = () => setZoom(map.getZoom());
    map.on("zoomend", onZoom);
    return () => map.off("zoomend", onZoom);
  }, [map]);

  // Draw only the labels that are on the screen. Redraw when the map stops moving.
  useEffect(() => {
    if (!show || labels.length === 0) return undefined;
    const group = L.layerGroup().addTo(map);

    const draw = () => {
      group.clearLayers();
      const s = sizeFor(Math.floor(map.getZoom()));
      if (!s) return;
      const view = map.getBounds().pad(0.2);
      const padV = Math.max(1, Math.round(s.fs / 6));
      const padH = Math.max(2, Math.round(s.fs / 3));
      const style =
        "position:absolute;left:0;top:0;transform:translate(-50%,-50%);white-space:nowrap;" +
        "background:#fff;color:#000;font:600 " + s.fs + "px/1.2 Arial,sans-serif;" +
        "padding:" + padV + "px " + padH + "px;border:1px solid rgba(0,0,0,.3);" +
        "border-radius:2px;opacity:" + s.op + ";";

      labels.forEach((l) => {
        if (!view.contains([l.lat, l.lon])) return;
        L.marker([l.lat, l.lon], {
          interactive: false, // clicks pass through, so the normal popup still works
          keyboard: false,
          icon: L.divIcon({
            className: "",
            iconSize: [0, 0],
            html: '<div style="' + style + '">' + esc(l.text) + "</div>",
          }),
        }).addTo(group);
      });
    };

    draw();
    map.on("moveend", draw);
    return () => {
      map.off("moveend", draw);
      group.remove();
    };
  }, [labels, show, map]);

  return (
    <div ref={boxRef} style={{ position: "absolute", top: 10, left: 56, zIndex: 1000 }}>
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        title="Show or hide the Quarter Type labels"
        style={{
          height: 30,
          padding: "0 12px",
          fontSize: 12,
          fontWeight: 600,
          fontFamily: "Arial, sans-serif",
          border: "none",
          borderRadius: 8,
          cursor: "pointer",
          background: show ? "#0f172a" : "#fff",
          color: show ? "#fff" : "#222",
          boxShadow: "0 2px 6px rgba(0,0,0,0.35)",
        }}
      >
        Labels: {show ? "On" : "Off"}
        {show && zoom < MIN_ZOOM ? " \u00b7 zoom in" : ""}
      </button>
    </div>
  );
}