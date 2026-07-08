import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MapPin, Search as SearchIcon, Calendar, Users } from "lucide-react";
import { categoriesApi, searchApi } from "../services/api";
import type { Category } from "../types";

/** Search entry page: location autocomplete, category, date, guest count (51.1). */
export default function SearchPage() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState<Category[]>([]);
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [date, setDate] = useState("");
  const [guests, setGuests] = useState("");

  // Location autocomplete state
  const [locationOptions, setLocationOptions] = useState<string[]>([]);
  const [showLocations, setShowLocations] = useState(false);
  const debounceRef = useRef<number | null>(null);
  const locBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    categoriesApi
      .getAll()
      .then(setCategories)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (locBoxRef.current && !locBoxRef.current.contains(e.target as Node)) setShowLocations(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const onCityChange = (value: string) => {
    setCity(value);
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    if (value.trim().length < 2) {
      setLocationOptions([]);
      return;
    }
    debounceRef.current = window.setTimeout(async () => {
      try {
        const res = await searchApi.locations(value.trim());
        setLocationOptions(res.map((r) => r.description).slice(0, 8));
        setShowLocations(true);
      } catch {
        setLocationOptions([]);
      }
    }, 300);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set("query", query.trim());
    if (city.trim()) params.set("city", city.trim());
    if (categoryId) params.set("categoryId", categoryId);
    if (date) params.set("date", date);
    if (guests) params.set("guests", guests);
    navigate(`/results?${params.toString()}`);
  };

  const today = new Date().toISOString().split("T")[0];

  return (
    <div>
      <section className="bg-gradient-to-br from-primary-500 to-primary-800 text-white py-16 px-4">
        <div className="max-w-4xl mx-auto">
          <h1 className="text-3xl md:text-4xl font-bold mb-2 text-center">Find the Perfect Event Service</h1>
          <p className="text-primary-100 mb-8 text-center">Search across hotels, banquets, caterers, photographers and more</p>

          <form onSubmit={submit} className="bg-white rounded-2xl p-4 md:p-5 shadow-lg">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Keyword */}
              <div className="relative">
                <label className="label text-gray-700">What are you looking for?</label>
                <SearchIcon size={16} className="absolute left-3 top-[38px] text-gray-400" />
                <input
                  className="input-field pl-9"
                  placeholder="Banquet hall, photographer..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>

              {/* Location autocomplete */}
              <div className="relative" ref={locBoxRef}>
                <label className="label text-gray-700">Location</label>
                <MapPin size={16} className="absolute left-3 top-[38px] text-gray-400" />
                <input
                  className="input-field pl-9"
                  placeholder="City or area"
                  value={city}
                  onChange={(e) => onCityChange(e.target.value)}
                  onFocus={() => locationOptions.length && setShowLocations(true)}
                  autoComplete="off"
                />
                {showLocations && locationOptions.length > 0 && (
                  <ul className="absolute z-20 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-56 overflow-y-auto">
                    {locationOptions.map((opt) => (
                      <li key={opt}>
                        <button
                          type="button"
                          className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                          onClick={() => {
                            setCity(opt);
                            setShowLocations(false);
                          }}
                        >
                          {opt}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Category */}
              <div>
                <label className="label text-gray-700">Category</label>
                <select
                  className="input-field"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  <option value="">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Date + Guests */}
              <div className="grid grid-cols-2 gap-3">
                <div className="relative">
                  <label className="label text-gray-700">Event Date</label>
                  <Calendar size={16} className="absolute left-3 top-[38px] text-gray-400" />
                  <input
                    type="date"
                    min={today}
                    className="input-field pl-9"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </div>
                <div className="relative">
                  <label className="label text-gray-700">Guests</label>
                  <Users size={16} className="absolute left-3 top-[38px] text-gray-400" />
                  <input
                    type="number"
                    min={1}
                    className="input-field pl-9"
                    placeholder="100"
                    value={guests}
                    onChange={(e) => setGuests(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <button type="submit" className="btn-primary w-full py-3 mt-4 text-lg">
              Search
            </button>
          </form>
        </div>
      </section>

      {/* Category quick links */}
      <section className="max-w-7xl mx-auto px-4 py-12">
        <h2 className="text-xl font-bold text-gray-900 mb-6">Browse by Category</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => navigate(`/results?categoryId=${cat.id}`)}
              className="card text-center hover:shadow-md transition-shadow"
            >
              <span className="text-3xl block mb-2">{cat.icon || "📋"}</span>
              <p className="text-sm font-medium text-gray-700">{cat.name}</p>
              {cat._count?.services != null && (
                <p className="text-xs text-gray-400 mt-1">{cat._count.services} services</p>
              )}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
