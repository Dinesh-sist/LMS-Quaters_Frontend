// AdminQuartersTileMap.jsx
// Quarters layer from MapServer + MapCache (saved picture tiles),
// with automatic DB vector fallback when MapCache tiles are unavailable.
// Gives: the tile/vector layer, the click popup and the legend.
import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import Wkt from "wicket";
import { TileLayer, Popup, useMap, useMapEvents } from "react-leaflet";
// import { API_BASE, getQuarterFeaturesAtPoint } from "../../../api";

// // The backend serves saved PNG tiles, so the browser does not need MapServer/MapCache.
// const TILE_URL = `${API_BASE}/map-tiles/{z}/{y}/{x}.png`;
import {
  getQuarterBuildings,
  getQuarterFeaturesAtPoint,
  getQuarterWktShapes,
} from "../../../api";

// Address of MapServer and MapCache.
// Empty means "same address as this site" (in development, vite.config.js forwards it to Apache).
const BASE = import.meta.env.VITE_MAPSERVER_BASE ?? "";
const TILE_URL = `${BASE}/mapcache/wmts/1.0.0/quarters/default/GM21/{z}/{y}/{x}.png`;
const PROBE_TILE_URL = `${BASE}/mapcache/wmts/1.0.0/quarters/default/GM21/14/7249/12136.png`;

// Area of the quarters (south-west corner, north-east corner)
const QUARTERS_BOUNDS = [
  [20.2571, 86.6414],
  [20.2896, 86.7169],
];

// Legend colors (same as lms.map)
const LEGEND = [
  { color: "#00aa00", label: "Vacant" },
  { color: "#dc0000", label: "Occupied" },
  { color: "#7f77dd", label: "Mixed (vacant and occupied)" },
  { color: "#ff8c00", label: "Beyond Repair" },
  { color: "#969696", label: "Other / Unknown" },
];

// Strip colour for each status (anything else is grey)
const STATUS_COLORS = {
  VACANT: "#00aa00",
  OCCUPIED: "#dc0000",
  "BEYOND REPAIR": "#ff8c00",
};
const OTHER_COLOR = "#969696";
const MIXED_COLOR = "#7f77dd";
const BUILDING_OUTLINE = "#505050";
const BUILDING_COLORS = { ...STATUS_COLORS, MIXED: MIXED_COLOR };

function buildingFillColor(status) {
  return BUILDING_COLORS[String(status || "").trim().toUpperCase()] || OTHER_COLOR;
}

function groupWktRowsIntoBuildings(rows) {
  const byShape = new Map();
  rows.forEach((row) => {
    const shape = row?.Shape;
    if (!shape) return;
    let flags = byShape.get(shape);
    if (!flags) {
      flags = { vacant: false, occupied: false, beyondRepair: false };
      byShape.set(shape, flags);
    }
    const st = String(row.Status || "").trim().toUpperCase();
    if (st === "VACANT") flags.vacant = true;
    else if (st === "OCCUPIED") flags.occupied = true;
    else if (st === "BEYOND REPAIR") flags.beyondRepair = true;
  });

  return Array.from(byShape.entries(), ([shape, f]) => ({
    status:
      f.vacant && f.occupied
        ? "MIXED"
        : f.vacant
          ? "VACANT"
          : f.occupied
            ? "OCCUPIED"
            : f.beyondRepair
              ? "BEYOND REPAIR"
              : "OTHER",
    shape,
  }));
}

async function fetchBuildingShapes() {
  try {
    const data = await getQuarterBuildings();
    return Array.isArray(data?.buildings) ? data.buildings : [];
  } catch (err) {
    if (err?.status !== 404) throw err;
    const rows = await getQuarterWktShapes();
    return Array.isArray(rows) ? groupWktRowsIntoBuildings(rows) : [];
  }
}

// Popup styles
const thStyle = { textAlign: "left", fontWeight: 700, padding: "3px 6px 3px 0", borderBottom: "1px solid #222" };
const tdStyle = { padding: "5px 6px 5px 0", verticalAlign: "top", borderBottom: "1px solid #ddd" };
const chipStyle = {
  display: "inline-block",
  background: "#eee",
  borderRadius: 4,
  padding: "0 6px",
  margin: "2px 3px 2px 0",
  fontSize: 12,
};
const stripStyle = {
  color: "#fff",
  fontWeight: 700,
  fontSize: 13,
  padding: "5px 10px",
  borderRadius: 4,
  marginBottom: 8,
};

// Fits the map to the quarters area and adds the zoom buttons (bottom left)
function MapHelpers() {
  const map = useMap();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      map.invalidateSize();
      map.fitBounds(QUARTERS_BOUNDS, { padding: [24, 24] });
    }, 0);
    const zoom = L.control.zoom({ position: "bottomleft" }).addTo(map);
    return () => {
      window.clearTimeout(timer);
      zoom.remove();
    };
  }, [map]);

  return null;
}

// Sort quarter numbers like 2, 10, 11 (not 10, 11, 2)
const sortNos = (list) =>
  [...list].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

// "COURT CASE" or "Court case" -> "Court Case"; empty -> "Unknown"
const prettyStatus = (s) => {
  const t = (s || "").trim();
  if (!t) return "Unknown";
  return t.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
};

// The most common non-blank value (a blank Area Type does not split the building)
const commonValue = (values) => {
  const count = {};
  values.forEach((v) => {
    const t = (v || "").trim();
    if (t) count[t] = (count[t] || 0) + 1;
  });
  const best = Object.keys(count).sort((a, b) => count[b] - count[a])[0];
  return best || "-";
};

// Turn the list of quarters at the clicked point into what the popup shows
function buildInfo(rows, latlng) {
  // Group the quarters by status
  const byStatus = {};
  rows.forEach((r) => {
    const key = r.status.trim().toUpperCase() || "UNKNOWN";
    if (!byStatus[key]) {
      byStatus[key] = { key, name: prettyStatus(r.status), color: STATUS_COLORS[key] || OTHER_COLOR, nos: [] };
    }
    byStatus[key].nos.push(r.qno);
  });

  // Vacant first, then Occupied, then the others
  const order = (k) => (k === "VACANT" ? 0 : k === "OCCUPIED" ? 1 : 2);
  const statuses = Object.values(byStatus).sort((a, b) => order(a.key) - order(b.key));

  // Purple building = it has both vacant and occupied quarters
  const isMixed = !!byStatus.VACANT && !!byStatus.OCCUPIED;

  return {
    latlng,
    kind: isMixed ? "mixed" : statuses.length === 1 ? "single" : "multi",
    type: commonValue(rows.map((r) => r.type)),
    area: commonValue(rows.map((r) => r.area)),
    total: rows.length,
    statuses,
  };
}

// Quarter numbers in small boxes
function Chips({ list }) {
  return (
    <>
      {sortNos(list).map((no, i) => (
        <span key={no + "-" + i} style={chipStyle}>{no}</span>
      ))}
    </>
  );
}

// Table with one row per status: colour dot and name, count, quarter numbers in boxes
function StatusTable({ info }) {
  return (
    <>
      <div style={{ fontSize: 12, marginTop: 2 }}>
        <b>Quarter Type:</b> {info.type} &nbsp;|&nbsp; <b>Area Type:</b> {info.area}
      </div>
      <table style={{ width: "100%", borderCollapse: "collapse", margin: "8px 0 10px", fontSize: 12 }}>
        <thead>
          <tr>
            <th style={{ ...thStyle, paddingRight: 12 }}>Status</th>
            <th style={{ ...thStyle, padding: "3px 22px", textAlign: "center" }}>Count</th>
            <th style={thStyle}>Quarter No</th>
          </tr>
        </thead>
        <tbody>
          {info.statuses.map((s, i) => {
            const last = i === info.statuses.length - 1;
            const cell = last ? { ...tdStyle, borderBottom: "none" } : tdStyle;
            return (
              <tr key={s.key}>
                <td style={{ ...cell, whiteSpace: "nowrap", paddingRight: 12 }}>
                  <span
                    style={{
                      display: "inline-block",
                      width: 10,
                      height: 10,
                      marginRight: 5,
                      background: s.color,
                    }}
                  />
                  <b>{s.name}</b>
                </td>
                <td style={{ ...cell, padding: "5px 22px", textAlign: "center" }}>{s.nos.length}</td>
                <td style={cell}><Chips list={s.nos} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}

// Listens for map clicks, asks MapServer which quarters are there, shows the popup
function ClickInfo() {
  // Details of the clicked building (null = no popup)
  const [info, setInfo] = useState(null);

  useMapEvents({
    click(e) {
      setInfo(null);
      getQuarterFeaturesAtPoint(e.latlng.lat, e.latlng.lng)
        .then(({ features = [] }) => {
          if (features.length === 0) {
            setInfo(null);
            return;
          }

          const rows = features.map((feature) => ({
            objectId: feature.OBJECT_ID || "",
            qno: feature.QUARTER_NO || "",
            type: feature.QUARTER_TYPE || "",
            area: feature.AREA_TYPE || "",
            status: feature.STATUS1 || "",
          }));

          setInfo(buildInfo(rows, e.latlng));
        })
        .catch((err) => console.error("Quarter feature lookup failed:", err));
    },
  });

  // Nothing selected: show nothing
  if (!info) return null;

  return (
    <Popup position={info.latlng} minWidth={260} maxHeight={300} eventHandlers={{ remove: () => setInfo(null) }}>
      {info.kind === "mixed" && (
        <>
          {/* Purple building: purple strip, then the table with all statuses */}
          <div style={{ ...stripStyle, background: MIXED_COLOR }}>
            Mixed &middot; {info.total} quarters
          </div>
          <StatusTable info={info} />
        </>
      )}

      {info.kind === "single" && (
        <>
          {/* One status: colour strip, then type, area and quarter numbers in boxes */}
          <div style={{ ...stripStyle, background: info.statuses[0].color }}>
            {info.statuses[0].name} &middot; {info.statuses[0].nos.length}{" "}
            {info.statuses[0].nos.length === 1 ? "quarter" : "quarters"}
          </div>
          <div style={{ lineHeight: 1.55 }}>
            <b>Quarter Type:</b> {info.type}
            <br />
            <b>Area Type:</b> {info.area}
            <br />
            <b>Quarter No:</b>
            <br />
            <Chips list={info.statuses[0].nos} />
          </div>
        </>
      )}

      {info.kind === "multi" && (
        <>
          {/* Two or more statuses, not purple: same table */}
          <b style={{ fontSize: 14 }}>Quarter Details</b>
          <StatusTable info={info} />
        </>
      )}
    </Popup>
  );
}

// Draws building polygons from the DB when MapCache tiles are unavailable
function DbQuarterShapesLayer({ revision = "" }) {
  const map = useMap();
  const [buildings, setBuildings] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchBuildingShapes()
      .then((list) => {
        if (!cancelled) setBuildings(list);
      })
      .catch((err) => {
        console.error("Failed to load building shapes from API:", err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [revision]);

  useEffect(() => {
    if (!map || buildings.length === 0) return undefined;

    const renderer = L.canvas({ padding: 0.5 }).addTo(map);
    const group = L.featureGroup();

    buildings.forEach((b) => {
      if (!b?.shape) return;
      try {
        const wicket = new Wkt.Wkt();
        wicket.read(b.shape);
        const geojson = wicket.toJson();
        if (!geojson) return;

        const fillColor = buildingFillColor(b.status);
        const layer = L.geoJSON(geojson, {
          renderer,
          interactive: false,
          pointToLayer: (_feature, latlng) =>
            L.circleMarker(latlng, {
              renderer,
              interactive: false,
              radius: 4,
              color: BUILDING_OUTLINE,
              fillColor,
              fillOpacity: 0.85,
              weight: 1,
            }),
          style: {
            fillColor,
            color: BUILDING_OUTLINE,
            fillOpacity: 0.85,
            weight: 1,
            opacity: 0.9,
          },
        });
        group.addLayer(layer);
      } catch (err) {
        console.error("WKT parse error for building shape:", err);
      }
    });

    if (!group.getLayers().length) {
      renderer.remove();
      return undefined;
    }

    group.addTo(map);
    return () => {
      group.remove();
      renderer.remove();
    };
  }, [map, buildings]);

  if (!loading) return null;

  return (
    <div
      style={{
        position: "absolute",
        top: 10,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 1000,
        background: "rgba(15, 23, 42, 0.88)",
        color: "#fff",
        padding: "5px 12px",
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 600,
        pointerEvents: "none",
      }}
    >
      Loading building shapes...
    </div>
  );
}

// Put this INSIDE the MapContainer: tiles (or DB fallback), click popup and map helpers
export function AdminQuartersTileLayer() {
  // Same-origin (empty BASE): probe a single tile once before mounting TileLayer to avoid spamming failing tile requests.
  // Explicit external BASE: mount TileLayer directly (avoiding CORS restrictions on fetch) and fall back on tile errors.
  const [tileMode, setTileMode] = useState(() => (BASE ? "checking" : "probing")); // "probing" | "checking" | "ready" | "fallback"
  const [tileRevision, setTileRevision] = useState("");
  const [vectorRevision, setVectorRevision] = useState("");
  const loadedCountRef = useRef(0);
  const errorCountRef = useRef(0);

  useEffect(() => {
    const onQuarterStatusUpdated = () => {
      loadedCountRef.current = 0;
      errorCountRef.current = 0;
      const revision = `?rev=${Date.now()}`;
      setTileRevision(revision);
      setVectorRevision(revision);
      setTileMode("fallback");

      window.setTimeout(() => {
        setTileMode("probing");
      }, 10000);
    };
    window.addEventListener("lms-quarter-status-updated", onQuarterStatusUpdated);
    return () => window.removeEventListener("lms-quarter-status-updated", onQuarterStatusUpdated);
  }, []);

  useEffect(() => {
    if (tileMode !== "probing") return undefined;

    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 1500);

    fetch(PROBE_TILE_URL, { signal: controller.signal })
      .then((res) => {
        const contentType = res.headers.get("content-type") || "";
        if (!cancelled) {
          setTileMode(res.ok && contentType.startsWith("image/") ? "ready" : "fallback");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setTileMode("fallback");
        }
      })
      .finally(() => window.clearTimeout(timer));

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [tileMode]);

  useEffect(() => {
    if (tileMode !== "checking") return undefined;
    const timer = window.setTimeout(() => {
      if (loadedCountRef.current === 0) {
        setTileMode("fallback");
      }
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [tileMode]);

  const tileEventHandlers = useMemo(
    () => ({
      tileload: () => {
        loadedCountRef.current += 1;
        setTileMode("ready");
      },
      tileerror: () => {
        errorCountRef.current += 1;
        if (loadedCountRef.current === 0 && errorCountRef.current >= 3) {
          setTileMode("fallback");
        }
      },
      load: () => {
        if (loadedCountRef.current === 0 && errorCountRef.current > 0) {
          setTileMode("fallback");
        }
      },
    }),
    []
  );

  const showTileLayer = tileMode === "checking" || tileMode === "ready";
  const tileUrl = `${TILE_URL}${tileRevision}`;

  return (
    <>
      <MapHelpers />
      {/* Only saved tiles (zoom 10 to 20) inside the quarters area.
          Closer than zoom 20 the picture is stretched, so no live database query.
          If MapCache tiles fail to load, fall back automatically to DB vector shapes. */}
      {showTileLayer && (
        <TileLayer
          url={tileUrl}
          tileSize={256}
          minNativeZoom={10}
          maxNativeZoom={20}
          maxZoom={22}
          bounds={QUARTERS_BOUNDS}
          keepBuffer={6}
          eventHandlers={tileEventHandlers}
        />
      )}
      {tileMode === "fallback" && <DbQuarterShapesLayer revision={vectorRevision} />}
      <ClickInfo />
    </>
  );
}

// Put this OUTSIDE the MapContainer (next to it): the legend box
export function AdminQuartersLegend() {
  return (
    <div
      style={{
        position: "absolute",
        right: 12,
        bottom: 24,
        zIndex: 1000,
        background: "white",
        padding: "8px 10px",
        borderRadius: 4,
        lineHeight: "20px",
        fontSize: 13,
        boxShadow: "0 1px 5px rgba(0,0,0,0.3)",
      }}
    >
      <b>Quarters</b>
      {LEGEND.map((item) => (
        <div key={item.label}>
          <span
            style={{
              display: "inline-block",
              width: 16,
              height: 16,
              marginRight: 6,
              verticalAlign: "middle",
              background: item.color,
            }}
          />
          {item.label}
        </div>
      ))}
    </div>
  );
}
