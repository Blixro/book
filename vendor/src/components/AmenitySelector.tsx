import { useState } from "react";

// ---------------------------------------------------------------------------
// 56.1 — Amenity selection interface. Renders a curated set of suggested
// amenities as toggle chips and lets the vendor add custom amenities. The
// selected list is the controlled value (array of amenity names).
// ---------------------------------------------------------------------------

export default function AmenitySelector({
  suggestions,
  value,
  onChange,
}: {
  suggestions: string[];
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const [custom, setCustom] = useState("");

  const toggle = (name: string) => {
    onChange(
      value.includes(name)
        ? value.filter((v) => v !== name)
        : [...value, name]
    );
  };

  const addCustom = () => {
    const name = custom.trim();
    if (!name) return;
    if (!value.includes(name)) onChange([...value, name]);
    setCustom("");
  };

  // Custom amenities the vendor added that aren't in the suggestion list.
  const extras = value.filter((v) => !suggestions.includes(v));

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {[...suggestions, ...extras].map((name) => {
          const active = value.includes(name);
          return (
            <button
              key={name}
              type="button"
              onClick={() => toggle(name)}
              className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${
                active
                  ? "bg-primary-500 text-white border-primary-500"
                  : "bg-white text-gray-700 border-gray-300 hover:border-primary-400"
              }`}
            >
              {active ? "✓ " : "+ "}
              {name}
            </button>
          );
        })}
      </div>

      <div className="flex gap-2 mt-4 max-w-md">
        <input
          className="input-field"
          placeholder="Add a custom amenity"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addCustom();
            }
          }}
        />
        <button type="button" className="btn-secondary" onClick={addCustom}>
          Add
        </button>
      </div>
      <p className="text-xs text-gray-400 mt-2">
        {value.length} amenit{value.length === 1 ? "y" : "ies"} selected
      </p>
    </div>
  );
}
