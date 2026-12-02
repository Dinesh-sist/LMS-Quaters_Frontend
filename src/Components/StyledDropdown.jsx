import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";

const optionValue = (option) =>
  option && typeof option === "object" ? option.value : option;

const optionLabel = (option) =>
  option && typeof option === "object" ? option.label ?? String(option.value) : String(option);

export default function StyledDropdown({
  value,
  options = [],
  onChange,
  placeholder = "Select an option",
  disabled = false,
  className = "",
  heightClass = "h-11",
  textClass = "text-[13px]",
  emptyOptionLabel,
  allowCustomValue = false,
  ariaLabel,
}) {
  const fieldRef = useRef(null);
  const menuRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState(null);
  const selectedOption = options.find((option) => String(optionValue(option)) === String(value));
  const selectedLabel = value === "" || value == null ? "" : (selectedOption ? optionLabel(selectedOption) : String(value));
  const [query, setQuery] = useState(selectedLabel);

  useEffect(() => {
    setQuery(selectedLabel);
  }, [selectedLabel]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        fieldRef.current && !fieldRef.current.contains(event.target) &&
        !menuRef.current?.contains(event.target)
      ) {
        setIsOpen(false);
        setQuery(selectedLabel);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [selectedLabel]);

  useEffect(() => {
    if (!isOpen) {
      setMenuPosition(null);
      return undefined;
    }

    const updateMenuPosition = () => {
      const bounds = fieldRef.current?.getBoundingClientRect();
      if (!bounds) return;
      setMenuPosition({
        position: "fixed",
        left: bounds.left,
        top: bounds.bottom + 4,
        width: bounds.width,
        zIndex: 1200,
      });
    };

    updateMenuPosition();
    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);
    return () => {
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
    };
  }, [isOpen]);

  const choices = emptyOptionLabel
    ? [{ value: "", label: emptyOptionLabel }, ...options]
    : options;
  const filteredOptions = choices.filter((option) =>
    optionLabel(option).toLowerCase().includes(query.toLowerCase())
  );

  const chooseOption = (option) => {
    onChange(optionValue(option));
    setQuery(optionLabel(option));
    setIsOpen(false);
  };

  const handleKeyDown = (event) => {
    if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      setIsOpen(false);
      setQuery(selectedLabel);
    } else if (event.key === "Enter" && isOpen) {
      event.preventDefault();
      if (filteredOptions.length > 0) chooseOption(filteredOptions[0]);
    } else if (event.key === "ArrowDown") {
      setIsOpen(true);
    }
  };

  return (
    <div ref={fieldRef} className={`relative min-w-0 ${className}`}>
      <div className={`flex ${heightClass} w-full items-center gap-2 rounded-xl border bg-white px-3 transition-colors ${isOpen
        ? "border-[#e87722] shadow-[0_0_0_3px_rgba(232,119,34,0.12)]"
        : "border-orange-200 shadow-[0_0_0_3px_rgba(232,119,34,0.06)] hover:border-[#e87722]"
        } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}>
        <input
          type="text"
          value={query}
          placeholder={placeholder}
          disabled={disabled}
          aria-label={ariaLabel || placeholder}
          aria-expanded={isOpen}
          aria-autocomplete="list"
          onClick={() => {
            if (!isOpen) setQuery("");
            setIsOpen(true);
          }}
          onChange={(event) => {
            const nextQuery = event.target.value;
            setQuery(nextQuery);
            setIsOpen(true);
            if (allowCustomValue) onChange(nextQuery);
          }}
          onKeyDown={handleKeyDown}
          className={`min-w-0 flex-1 bg-transparent ${textClass} font-medium text-slate-900 outline-none placeholder:text-slate-400`}
        />
        <button
          type="button"
          disabled={disabled}
          aria-label={`Show ${ariaLabel || placeholder} options`}
          aria-expanded={isOpen}
          onClick={() => {
            if (isOpen) {
              setIsOpen(false);
              setQuery(selectedLabel);
            } else {
              setQuery("");
              setIsOpen(true);
            }
          }}
          className="shrink-0 text-slate-500 disabled:cursor-not-allowed"
        >
          <ChevronDown size={16} className={`transition-transform ${isOpen ? "rotate-180" : ""}`} />
        </button>
      </div>

      {isOpen && !disabled && menuPosition && createPortal(
        <div
          ref={menuRef}
          role="listbox"
          style={{ ...menuPosition, maxHeight: "16rem", overflowY: "auto" }}
          className="rounded-xl border border-slate-200 bg-white p-1.5 shadow-[0_12px_28px_rgba(15,23,42,0.16)]"
        >
          {filteredOptions.length > 0 ? filteredOptions.map((option) => {
            const key = String(optionValue(option));
            const isSelected = key === String(value ?? "");
            return (
              <button
                key={key || "__empty-option"}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => chooseOption(option)}
                className={`flex w-full items-center rounded-lg px-2.5 py-2.5 text-left ${textClass} font-medium transition ${isSelected
                  ? "bg-orange-50 text-[#e87722]"
                  : "text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                  }`}
              >
                {optionLabel(option)}
              </button>
            );
          }) : (
            <div className="px-2.5 py-2.5 text-xs text-slate-400">
              No matching options
            </div>
          )}
        </div>,
        document.body
      )}
    </div>
  );
}
