// AdminQuartersSearch.jsx
// Search on the map: pick Quarter Type, Area Type, Quarter No and/or Status, press Enter.
// None of them is mandatory, but pick at least a Quarter Type or an Area Type.
// Quarter No and Status work as a pair: picking one switches the other off.
// The map flies to the building(s) and a pin marks each one. No popup opens by itself.
// It does not touch the tiles. One small request runs only when Find is pressed.
import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { ChevronDown, Hash, Home, Info, MapPin } from "lucide-react";
import { useMap } from "react-leaflet";
import {
  getQuarterCategories,
  getQuarterAreas,
  getQuarterNumbers,
  getQuarterLocation,
} from "../../../api";

const BUTTON_COLOR = "#1d4ed8";
const SEARCH_OPTIONS_CACHE_KEY = "lmsq_admin_quarter_search_options";

function readSearchOptionsCache() {
  try {
    const raw = sessionStorage.getItem(SEARCH_OPTIONS_CACHE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw);
    return {
      categories: Array.isArray(value.categories) ? value.categories : [],
      areas: Array.isArray(value.areas) ? value.areas : [],
      areasByCategory:
        value.areasByCategory && typeof value.areasByCategory === "object"
          ? value.areasByCategory
          : {},
    };
  } catch {
    return null;
  }
}

function writeSearchOptionsCache(categories, areas, areasByCategory = {}) {
  try {
    sessionStorage.setItem(
      SEARCH_OPTIONS_CACHE_KEY,
      JSON.stringify({ categories, areas, areasByCategory })
    );
  } catch {}
}

const SEARCH_NUMBERS_CACHE_KEY = "lmsq_admin_quarter_search_numbers";

function readSearchNumbersCache() {
  try {
    const raw = sessionStorage.getItem(SEARCH_NUMBERS_CACHE_KEY);
    const value = raw ? JSON.parse(raw) : {};
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}

function writeSearchNumbersCache(cache) {
  try {
    sessionStorage.setItem(SEARCH_NUMBERS_CACHE_KEY, JSON.stringify(cache));
  } catch {}
}

// The statuses in the Status dropdown
const STATUS_LIST = ["Vacant", "Occupied", "Beyond Repair", "Damage", "Under Maintenance"];

const boxStyle = {
  position: "absolute",
  top: 10,
  right: 10,
  zIndex: 1000,
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-end",
  gap: 6,
};
const whiteBox = {
  background: "#fff",
  color: "#222",
  borderRadius: 8,
  boxShadow: "0 1px 5px rgba(0,0,0,0.3)",
  fontFamily: "Arial, sans-serif",
  fontSize: 13,
};
const byNumber = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });

function SearchDropdown({
  id,
  activeDropdown,
  setActiveDropdown,
  value,
  options,
  loading = false,
  placeholder,
  onChange,
  icon: Icon,
  searchable = true,
  disabled = false,
}) {
  const isOpen = activeDropdown === id;
  const [query, setQuery] = useState(value);
  const fieldRef = useRef(null);
  const setOpen = (next) => {
    setActiveDropdown((current) => {
      const currentlyOpen = current === id;
      const shouldOpen = typeof next === "function" ? next(currentlyOpen) : next;
      if (shouldOpen) return id;
      return currentlyOpen ? null : current;
    });
  };
  const filteredOptions = options.filter((option) =>
    String(option).toLowerCase().includes(query.toLowerCase())
  );

  useEffect(() => {
    setQuery(value);
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (fieldRef.current && !fieldRef.current.contains(event.target)) {
        setActiveDropdown((current) => current === id ? null : current);
        setQuery(value);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [id, setActiveDropdown, value]);

  const chooseOption = (option) => {
    onChange(option);
    setQuery(option);
    setActiveDropdown((current) => current === id ? null : current);
  };

  const handleInputKeyDown = (event) => {
    if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      setQuery(value);
    } else if (event.key === "Enter" && isOpen) {
      event.preventDefault();
      event.stopPropagation();
      if (filteredOptions.length > 0) chooseOption(filteredOptions[0]);
    } else if (event.key === "ArrowDown") {
      setOpen(true);
    }
  };

  return (
    <div ref={fieldRef} className="relative mb-2 min-w-0">
      {searchable ? (
        <div className={`flex h-10 w-full items-center gap-2 rounded-xl border bg-white px-3 transition-colors ${isOpen
          ? "border-[#e87722] shadow-[0_0_0_3px_rgba(232,119,34,0.12)]"
          : "border-orange-200 shadow-[0_0_0_3px_rgba(232,119,34,0.06)] hover:border-[#e87722]"
          } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}>
          <Icon size={16} className="shrink-0 text-slate-500" />
          <input
            type="text"
            value={query}
            placeholder={placeholder}
            disabled={disabled}
            onClick={() => setOpen(true)}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
            }}
            onKeyDown={handleInputKeyDown}
            className="min-w-0 flex-1 bg-transparent text-xs font-medium text-slate-900 outline-none placeholder:text-slate-400"
            aria-expanded={isOpen}
            aria-autocomplete="list"
          />
          <button
            type="button"
            disabled={disabled}
            aria-label={`Show ${placeholder} options`}
            onClick={() => {
              setOpen((current) => !current);
            }}
            className="shrink-0 text-slate-500 disabled:cursor-not-allowed"
          >
            <ChevronDown size={15} className={`transition-transform ${isOpen ? "rotate-180" : ""}`} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen((current) => !current)}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          className={`flex h-10 w-full items-center justify-between gap-2 rounded-xl border bg-white px-3 text-left transition-colors ${isOpen
            ? "border-[#e87722] shadow-[0_0_0_3px_rgba(232,119,34,0.12)]"
            : "border-orange-200 shadow-[0_0_0_3px_rgba(232,119,34,0.06)] hover:border-[#e87722]"
            } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
        >
          <span className="flex min-w-0 items-center gap-2">
            <Icon size={16} className="shrink-0 text-slate-500" />
            <span className={`truncate text-xs font-medium ${value ? "text-slate-900" : "text-slate-400"}`}>
              {value || placeholder}
            </span>
          </span>
          <ChevronDown size={15} className={`shrink-0 text-slate-500 transition-transform ${isOpen ? "rotate-180" : ""}`} />
        </button>
      )}

      {isOpen && !disabled && (
        <div
          role="listbox"
          className="absolute left-0 top-[calc(100%+4px)] z-[1100] max-h-48 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-[0_12px_28px_rgba(15,23,42,0.16)]"
        >
          {loading ? null : filteredOptions.length > 0 ? filteredOptions.map((option) => (
            <button
              key={option}
              type="button"
              role="option"
              aria-selected={option === value}
              onClick={() => chooseOption(option)}
              className={`flex w-full items-center rounded-lg px-2.5 py-2 text-left text-xs font-medium transition ${option === value
                ? "bg-orange-50 text-[#e87722]"
                : "text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                }`}
            >
              {option}
            </button>
          )) : null}
        </div>
      )}
    </div>
  );
}

// Google Maps style pin. One building = big pin, many buildings = smaller pins.
const pinIcon = (many) => {
  const w = many ? 24 : 36;
  const h = many ? 32 : 48;
  return L.divIcon({
    className: "",
    html: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 36 48" aria-hidden="true" style="filter:drop-shadow(0 2px 3px rgba(0,0,0,.45))">
        <path fill="#0f172a" stroke="#fff" stroke-width="1.5" d="M18 1C8.6 1 1 8.6 1 18c0 12.2 17 29 17 29s17-16.8 17-29C35 8.6 27.4 1 18 1Z"/>
        <circle cx="18" cy="18" r="6.5" fill="#fff"/>
      </svg>`,
    iconSize: [w, h],
    iconAnchor: [w / 2, h],
  });
};

export default function AdminQuartersSearch() {
  const map = useMap();
  const boxRef = useRef(null);
  const initialOptions = readSearchOptionsCache();

  const preloadedListsRef = useRef({
    categories: initialOptions?.categories ?? null,
    areas: initialOptions?.areas ?? null,
    areasByCategory: initialOptions?.areasByCategory ?? {},
  });

  const [open, setOpen] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState(null);
  const [categories, setCategories] = useState(initialOptions?.categories || []);
  const [areas, setAreas] = useState(initialOptions?.areas || []);
  const [numbers, setNumbers] = useState([]);
  const [loadingCategories, setLoadingCategories] = useState(false);
  const [loadingAreas, setLoadingAreas] = useState(false);
  const [loadingNumbers, setLoadingNumbers] = useState(false);
  const [category, setCategory] = useState("");
  const [area, setArea] = useState("");
  const [qno, setQno] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [found, setFound] = useState(null); // { label, buildings }
  const categoryRequestRef = useRef(0);
  const areaRequestRef = useRef(0);
  const numberRequestRef = useRef(0);
  const numberOptionsCacheRef = useRef(readSearchNumbersCache());

  // Clicks and scrolls on the search box must not move the map
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    L.DomEvent.disableClickPropagation(el);
    L.DomEvent.disableScrollPropagation(el);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const warmCategoryAndAreaLists = async () => {
      let categoryList = preloadedListsRef.current.categories;
      if (!Array.isArray(categoryList)) {
        try {
          const response = await getQuarterCategories();
          categoryList = response.categories || [];
          if (!cancelled) {
            preloadedListsRef.current.categories = categoryList;
            setCategories(categoryList);
            setLoadingCategories(false);
          }
        } catch {
          if (!cancelled) setLoadingCategories(false);
          categoryList = [];
        }
      }

      let areaList = preloadedListsRef.current.areas;
      if (!Array.isArray(areaList)) {
        try {
          const response = await getQuarterAreas();
          areaList = response.areas || [];
          if (!cancelled) {
            preloadedListsRef.current.areas = areaList;
            setAreas(areaList);
            setLoadingAreas(false);
          }
        } catch {
          if (!cancelled) setLoadingAreas(false);
          areaList = [];
        }
      }

      await Promise.all(
        categoryList.map(async (categoryName) => {
          if (Array.isArray(preloadedListsRef.current.areasByCategory[categoryName])) {
            return;
          }
          try {
            const response = await getQuarterAreas(categoryName);
            const list = response.areas || [];
            if (!cancelled) {
              preloadedListsRef.current.areasByCategory[categoryName] = list;
            }
          } catch {}
        })
      );

      if (!cancelled) {
        writeSearchOptionsCache(
          preloadedListsRef.current.categories || categoryList,
          preloadedListsRef.current.areas || areaList,
          preloadedListsRef.current.areasByCategory
        );
      }
    };

    warmCategoryAndAreaLists();

    return () => {
      cancelled = true;
    };
  }, []);

  // When the card opens: load the lists (once). Dropdowns stay closed until clicked.
  useEffect(() => {
    if (!open) setActiveDropdown(null);
    if (!open) return;
    if (categories.length === 0 && preloadedListsRef.current.categories === null) {
      const requestId = ++categoryRequestRef.current;
      setLoadingCategories(true);
      getQuarterCategories()
        .then((r) => {
          if (categoryRequestRef.current === requestId) {
            setCategories(r.categories || []);
          }
        })
        .catch(() => {
          if (categoryRequestRef.current === requestId) {
            setCategories([]);
          }
        })
        .finally(() => {
          if (categoryRequestRef.current === requestId) {
            setLoadingCategories(false);
          }
        });
    }
    if (areas.length === 0 && !category && preloadedListsRef.current.areas === null) {
      const requestId = ++areaRequestRef.current;
      setLoadingAreas(true);
      getQuarterAreas()
        .then((r) => {
          if (areaRequestRef.current === requestId) {
            setAreas(r.areas || []);
          }
        })
        .catch(() => {
          if (areaRequestRef.current === requestId) {
            setAreas([]);
          }
        })
        .finally(() => {
          if (areaRequestRef.current === requestId) {
            setLoadingAreas(false);
          }
        });
    }
  }, [open, categories.length, areas.length, category]);

  // A Google Maps style pin marks each found building.
  useEffect(() => {
    if (!found) return undefined;
    const group = L.layerGroup().addTo(map);
    const many = found.buildings.length > 1;
    found.buildings.forEach((b) => {
      const center = [(b.minLat + b.maxLat) / 2, (b.minLon + b.maxLon) / 2];
      L.marker(center, {
        interactive: false, // clicks pass through, so the normal popup still works
        keyboard: false,
        icon: pinIcon(many),
      }).addTo(group);
    });
    return () => group.remove();
  }, [found, map]);

  // Quarter type changed: the area list follows it. Keep the area if it is still valid.
  const onCategory = (v) => {
    setCategory(v);
    setMsg("");
    ++numberRequestRef.current;
    setLoadingNumbers(false);
    const requestId = ++areaRequestRef.current;

    const cachedAreas = preloadedListsRef.current.areasByCategory[v];
    if (Array.isArray(cachedAreas)) {
      setAreas(cachedAreas);
      setLoadingAreas(false);
    } else {
      setLoadingAreas(true);
    }

    getQuarterAreas(v)
      .then((r) => {
        const list = r.areas || [];
        if (areaRequestRef.current !== requestId) return;
        preloadedListsRef.current.areasByCategory[v] = list;
        setAreas(list);
        writeSearchOptionsCache(
          preloadedListsRef.current.categories || categories,
          preloadedListsRef.current.areas || areas,
          preloadedListsRef.current.areasByCategory
        );
        if (area && !list.includes(area)) {
          setArea("");
          setQno("");
          setNumbers([]);
        } else if (area) {
          setQno("");
          const numberRequestId = ++numberRequestRef.current;
          const numberKey = `${v}::${area}`;
          const cachedNumbers = numberOptionsCacheRef.current[numberKey];
          if (Array.isArray(cachedNumbers)) {
            setNumbers(cachedNumbers);
            setLoadingNumbers(false);
          } else {
            setLoadingNumbers(true);
            setNumbers([]);
            getQuarterNumbers(area, v)
              .then((n) => {
                if (numberRequestRef.current === numberRequestId) {
                  const list = (n.numbers || []).slice().sort(byNumber);
                  numberOptionsCacheRef.current[numberKey] = list;
                  writeSearchNumbersCache(numberOptionsCacheRef.current);
                  setNumbers(list);
                }
              })
              .catch(() => {
                if (numberRequestRef.current === numberRequestId) setNumbers([]);
              })
              .finally(() => {
                if (numberRequestRef.current === numberRequestId) setLoadingNumbers(false);
              });
          }
        }
      })
      .catch(() => {
        if (areaRequestRef.current === requestId) setAreas([]);
      })
      .finally(() => {
        if (areaRequestRef.current === requestId) setLoadingAreas(false);
      });
  };

  const onArea = (v) => {
    setArea(v);
    setQno("");
    setNumbers([]);
    setMsg("");
    if (v) {
      const requestId = ++numberRequestRef.current;
      const numberKey = `${category}::${v}`;
      const cachedNumbers = numberOptionsCacheRef.current[numberKey];
      if (Array.isArray(cachedNumbers)) {
        setNumbers(cachedNumbers);
        setLoadingNumbers(false);
      } else {
        setLoadingNumbers(true);
        getQuarterNumbers(v, category)
          .then((r) => {
            if (numberRequestRef.current === requestId) {
              const list = (r.numbers || []).slice().sort(byNumber);
              numberOptionsCacheRef.current[numberKey] = list;
              writeSearchNumbersCache(numberOptionsCacheRef.current);
              setNumbers(list);
            }
          })
          .catch(() => {
            if (numberRequestRef.current === requestId) setNumbers([]);
          })
          .finally(() => {
            if (numberRequestRef.current === requestId) setLoadingNumbers(false);
          });
      }
    } else {
      ++numberRequestRef.current;
      setLoadingNumbers(false);
    }
  };

  const doFind = async () => {
    if (!category && !area) {
      setMsg("Pick a Quarter type or an Area type");
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      const r = await getQuarterLocation(category, area, qno, status);
      const list = r.buildings || [];
      if (list.length === 0) {
        setMsg("No buildings found");
        return;
      }
      const bounds = L.latLngBounds(
        list.flatMap((b) => [
          [b.minLat, b.minLon],
          [b.maxLat, b.maxLon],
        ])
      );
      // Never closer than zoom 20 (the last saved tile level)
      map.flyToBounds(bounds, { maxZoom: 20, padding: [90, 90], duration: 1 });
      const parts = [category, area, qno, status].filter(Boolean);
      const label = parts.join(" \u00b7 ") + (list.length > 1 ? " \u00b7 " + list.length + " buildings" : "");
      setFound({ label, buildings: list });
      setOpen(false);
    } catch (err) {
      setMsg(/not found/i.test(err?.message || "") ? "No buildings found" : "Search failed. Try again.");
    } finally {
      setBusy(false);
    }
  };

  // Fly back to the searched building(s) (when the admin clicks the chip)
  const flyBack = () => {
    if (!found) return;
    const bounds = L.latLngBounds(
      found.buildings.flatMap((b) => [
        [b.minLat, b.minLon],
        [b.maxLat, b.maxLon],
      ])
    );
    map.flyToBounds(bounds, { maxZoom: 20, padding: [90, 90], duration: 1 });
  };

  const onKeyDown = (e) => {
    e.stopPropagation();
    if (!open) return;
    if (e.key === "Enter") {
      e.preventDefault();
      doFind();
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <>
      <div ref={boxRef} style={boxStyle} onKeyDown={onKeyDown}>
        {!open ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            style={{
              ...whiteBox,
              background: "#0f172a",
              color: "#fff",
              display: "flex",
              alignItems: "center",
              gap: 8,
              height: 38,
              padding: "0 14px 0 5px",
              border: "none",
              cursor: "pointer",
              fontWeight: 600,
              boxShadow: "0 2px 6px rgba(0,0,0,0.35)",
            }}
          >
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: 6,
                background: "#1d4ed8",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round">
                <circle cx="10" cy="10" r="7" />
                <line x1="15.5" y1="15.5" x2="21" y2="21" />
              </svg>
            </span>
            Search Quarter
          </button>
        ) : (
          <div style={{ ...whiteBox, width: 230, padding: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 2 }}>
              <b>Find quarters</b>
              <button
                type="button"
                aria-label="Close search"
                onClick={() => setOpen(false)}
                style={{ border: "none", background: "none", fontSize: 18, lineHeight: 1, cursor: "pointer", color: "#222" }}
              >
                &times;
              </button>
            </div>
            <div style={{ fontSize: 11, color: "#666", marginBottom: 8 }}>Pick any one or more</div>

            <SearchDropdown
              id="category"
              activeDropdown={activeDropdown}
              setActiveDropdown={setActiveDropdown}
              icon={Home}
              placeholder="Quarter type"
              value={category}
              options={categories}
              loading={loadingCategories}
              onChange={onCategory}
            />

            <SearchDropdown
              id="area"
              activeDropdown={activeDropdown}
              setActiveDropdown={setActiveDropdown}
              icon={MapPin}
              placeholder="Area type"
              value={area}
              options={areas}
              loading={loadingAreas}
              onChange={onArea}
            />

            <SearchDropdown
              id="quarter-number"
              activeDropdown={activeDropdown}
              setActiveDropdown={setActiveDropdown}
              icon={Hash}
              placeholder="Quarter no"
              value={qno}
              options={numbers}
              loading={loadingNumbers}
              disabled={!area || !!status}
              onChange={(value) => { setQno(value); setMsg(""); }}
            />

            {/* Status is on only when no Quarter no is picked */}
            <SearchDropdown
              id="status"
              activeDropdown={activeDropdown}
              setActiveDropdown={setActiveDropdown}
              icon={Info}
              placeholder="Status"
              value={status}
              options={STATUS_LIST}
              disabled={!!qno}
              onChange={(value) => { setStatus(value); setMsg(""); }}
            />

            <button
              type="button"
              onClick={doFind}
              disabled={busy}
              style={{
                width: "100%",
                height: 30,
                fontSize: 12,
                color: "#fff",
                background: BUTTON_COLOR,
                border: "none",
                borderRadius: 4,
                cursor: busy ? "wait" : "pointer",
              }}
            >
              {busy ? "Finding..." : "Find"}
            </button>
            {msg && <div style={{ color: "#b91c1c", fontSize: 12, marginTop: 6 }}>{msg}</div>}
          </div>
        )}

        {found && !open && (
          <div style={{ ...whiteBox, display: "flex", alignItems: "center", gap: 8, padding: "5px 8px", fontSize: 12 }}>
            <button
              type="button"
              title="Go back to the searched buildings"
              onClick={flyBack}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                border: "none",
                background: "none",
                padding: 0,
                fontSize: 12,
                color: "#222",
                cursor: "pointer",
              }}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#0f172a" strokeWidth="2.5" strokeLinecap="round">
                <circle cx="12" cy="12" r="7" />
                <line x1="12" y1="2" x2="12" y2="6" />
                <line x1="12" y1="18" x2="12" y2="22" />
                <line x1="2" y1="12" x2="6" y2="12" />
                <line x1="18" y1="12" x2="22" y2="12" />
              </svg>
              {found.label}
            </button>
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setFound(null)}
              style={{ border: "none", background: "none", fontSize: 16, lineHeight: 1, cursor: "pointer", color: "#222" }}
            >
              &times;
            </button>
          </div>
        )}
      </div>
    </>
  );
}
