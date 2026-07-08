import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { LayoutGrid, List as ListIcon, Map as MapIcon, SlidersHorizontal, X } from "lucide-react";
import { categoriesApi, searchApi } from "../services/api";
import type { SearchResult, SearchServicesParams } from "../services/api";
import ServiceCard from "../components/ServiceCard";
import type { Category, Service } from "../types";

const SORT_OPTIONS = [
  { value: "relevance", label: "Relevance" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
  { value: "rating", label: "Top Rated" },
  { value: "popularity", label: "Most Popular" },
  { value: "newest", label: "Newest" },
];

const PAGE_SIZE = 12;

export default function SearchResultsPage() {
  const [params, setParams] = useSearchParams();
  const [categories, setCategories] = useState<Category[]>([]);
  const [results, setResults] = useState<Service[]>([]);
  const [facets, setFacets] = useState<SearchResult["facets"]>();
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [view, setView] = useState<"grid" | "list" | "map">("grid");
  const [showFilters, setShowFilters] = useState(false);

  // Filter state seeded from the URL.
  const [categoryId, setCategoryId] = useState(params.get("categoryId") || "");
  const [minPrice, setMinPrice] = useState(params.get("minPrice") || "");
  const [maxPrice, setMaxPrice] = useState(params.get("maxPrice") || "");
  const [minRating, setMinRating] = useState(params.get("minRating") || "");
  const [featuredOnly, setFeaturedOnly] = useState(params.get("featured") === "1");
  const [amenities, setAmenities] = useState<string[]>([]);
  const [sort, setSort] = useState(params.get("sort") || "relevance");

  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    categoriesApi.getAll().then(setCategories).catch(() => undefined);
  }, []);

  const buildPayload = useCallback(
    (pageNum: number): SearchServicesParams => {
      const payload: SearchServicesParams = {
        page: pageNum,
        limit: PAGE_SIZE,
        sort,
      };
      const query = params.get("query");
      const city = params.get("city");
      const date = params.get("date");
      if (query) payload.query = query;
      if (city) payload.city = city;
      if (date) payload.date = date;
      if (categoryId) payload.categoryId = categoryId;
      if (minPrice) payload.minPrice = Number(minPrice);
      if (maxPrice) payload.maxPrice = Number(maxPrice);
      if (minRating) payload.minRating = Number(minRating);
      if (featuredOnly) payload.featuredOnly = true;
      if (amenities.length) payload.amenities = amenities;
      return payload;
    },
    [params, categoryId, minPrice, maxPrice, minRating, featuredOnly, amenities, sort]
  );

  const fetchPage = useCallback(
    async (pageNum: number, append: boolean) => {
      setLoading(true);
      try {
        const data = await searchApi.services(buildPayload(pageNum));
        setTotal(data.total);
        setFacets(data.facets);
        setResults((prev) => (append ? [...prev, ...data.results] : data.results));
        setHasMore(pageNum * PAGE_SIZE < data.total);
        setPage(pageNum);
      } catch {
        if (!append) setResults([]);
        setHasMore(false);
      } finally {
        setLoading(false);
      }
    },
    [buildPayload]
  );

  // Refetch from page 1 whenever filters/search params change.
  useEffect(() => {
    fetchPage(1, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.toString(), categoryId, minPrice, maxPrice, minRating, featuredOnly, amenities, sort]);

  // Infinite scroll: load the next page when the sentinel enters the viewport.
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loading) {
          fetchPage(page + 1, true);
        }
      },
      { rootMargin: "300px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loading, page, fetchPage]);

  const applyCategory = (id: string) => {
    setCategoryId(id);
    const next = new URLSearchParams(params);
    if (id) next.set("categoryId", id);
    else next.delete("categoryId");
    setParams(next, { replace: true });
  };

  const clearFilters = () => {
    setCategoryId("");
    setMinPrice("");
    setMaxPrice("");
    setMinRating("");
    setFeaturedOnly(false);
    setAmenities([]);
    setSort("relevance");
  };

  const toggleAmenity = (key: string) =>
    setAmenities((prev) => (prev.includes(key) ? prev.filter((a) => a !== key) : [...prev, key]));

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {params.get("query") ? `Results for "${params.get("query")}"` : "Search Results"}
          </h1>
          <p className="text-gray-500 text-sm">
            {total} service{total === 1 ? "" : "s"} found
            {params.get("city") ? ` in ${params.get("city")}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowFilters((s) => !s)}
            className="btn-secondary py-2 lg:hidden inline-flex items-center gap-1.5"
          >
            <SlidersHorizontal size={16} /> Filters
          </button>
          <div className="hidden sm:flex items-center border border-gray-200 rounded-lg overflow-hidden">
            <button
              onClick={() => setView("grid")}
              className={`p-2 ${view === "grid" ? "bg-primary-50 text-primary-600" : "text-gray-500"}`}
              aria-label="Grid view"
            >
              <LayoutGrid size={18} />
            </button>
            <button
              onClick={() => setView("list")}
              className={`p-2 ${view === "list" ? "bg-primary-50 text-primary-600" : "text-gray-500"}`}
              aria-label="List view"
            >
              <ListIcon size={18} />
            </button>
            <button
              onClick={() => setView("map")}
              className={`p-2 ${view === "map" ? "bg-primary-50 text-primary-600" : "text-gray-500"}`}
              aria-label="Map view"
            >
              <MapIcon size={18} />
            </button>
          </div>
          <select className="input-field w-auto py-2" value={sort} onChange={(e) => setSort(e.target.value)}>
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <ActiveFilterChips
        params={params}
        setParams={setParams}
        categories={categories}
        categoryId={categoryId}
        clearCategory={() => applyCategory("")}
        minPrice={minPrice}
        clearMinPrice={() => setMinPrice("")}
        maxPrice={maxPrice}
        clearMaxPrice={() => setMaxPrice("")}
        minRating={minRating}
        clearMinRating={() => setMinRating("")}
        featuredOnly={featuredOnly}
        clearFeatured={() => setFeaturedOnly(false)}
        amenities={amenities}
        removeAmenity={toggleAmenity}
        clearAll={clearFilters}
      />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Filters sidebar */}
        <aside className={`lg:col-span-1 ${showFilters ? "block" : "hidden lg:block"}`}>
          <div className="card space-y-5 sticky top-20">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">Filters</h2>
              <button onClick={clearFilters} className="text-xs text-primary-600 hover:text-primary-800">
                Clear all
              </button>
            </div>

            <div>
              <p className="text-sm font-medium text-gray-700 mb-2">Category</p>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                <label className="flex items-center gap-2 text-sm text-gray-600">
                  <input
                    type="radio"
                    name="cat"
                    checked={!categoryId}
                    onChange={() => applyCategory("")}
                  />
                  All
                </label>
                {categories.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 text-sm text-gray-600">
                    <input
                      type="radio"
                      name="cat"
                      checked={categoryId === c.id}
                      onChange={() => applyCategory(c.id)}
                    />
                    {c.name}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <p className="text-sm font-medium text-gray-700 mb-2">Price Range (₹)</p>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  className="input-field py-1.5"
                  placeholder="Min"
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                />
                <span className="text-gray-400">-</span>
                <input
                  type="number"
                  className="input-field py-1.5"
                  placeholder="Max"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                />
              </div>
            </div>

            <div>
              <p className="text-sm font-medium text-gray-700 mb-2">Minimum Rating</p>
              <select className="input-field py-1.5" value={minRating} onChange={(e) => setMinRating(e.target.value)}>
                <option value="">Any</option>
                <option value="4">4★ & above</option>
                <option value="3">3★ & above</option>
                <option value="2">2★ & above</option>
              </select>
            </div>

            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={featuredOnly}
                onChange={(e) => setFeaturedOnly(e.target.checked)}
              />
              Featured only
            </label>

            {facets?.amenities && facets.amenities.length > 0 && (
              <div>
                <p className="text-sm font-medium text-gray-700 mb-2">Amenities</p>
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {facets.amenities.map((a) => (
                    <label key={a.key} className="flex items-center justify-between gap-2 text-sm text-gray-600">
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={amenities.includes(a.key)}
                          onChange={() => toggleAmenity(a.key)}
                        />
                        {a.key}
                      </span>
                      <span className="text-xs text-gray-400">{a.count}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Results */}
        <div className="lg:col-span-3">
          {view === "map" && (
            <div className="card !p-0 overflow-hidden mb-5">
              <iframe
                title="Map"
                className="w-full h-72 border-0"
                loading="lazy"
                src={`https://www.openstreetmap.org/export/embed.html?bbox=68,8,97,37&layer=mapnik&marker=${
                  params.get("city") ? "" : ""
                }`}
              />
              <div className="px-4 py-2 text-xs text-gray-500 bg-gray-50 border-t border-gray-100">
                Showing area for {params.get("city") || "India"} · {total} result{total === 1 ? "" : "s"} listed below
              </div>
            </div>
          )}
          {results.length === 0 && !loading ? (
            <div className="text-center py-16 text-gray-500">
              No services match your search. Try adjusting filters.
            </div>
          ) : (
            <div
              className={
                view === "list"
                  ? "space-y-4"
                  : "grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5"
              }
            >
              {results.map((s) => (
                <ServiceCard key={s.id} service={s} view={view === "list" ? "list" : "grid"} />
              ))}
            </div>
          )}

          {loading && <p className="text-center py-6 text-gray-500">Loading...</p>}
          <div ref={sentinelRef} className="h-px" />
          {!hasMore && results.length > 0 && (
            <p className="text-center py-6 text-sm text-gray-400">You've reached the end</p>
          )}
        </div>
      </div>
    </div>
  );
}

function ActiveFilterChips({
  params,
  setParams,
  categories,
  categoryId,
  clearCategory,
  minPrice,
  clearMinPrice,
  maxPrice,
  clearMaxPrice,
  minRating,
  clearMinRating,
  featuredOnly,
  clearFeatured,
  amenities,
  removeAmenity,
  clearAll,
}: {
  params: URLSearchParams;
  setParams: (p: URLSearchParams, opts?: { replace?: boolean }) => void;
  categories: Category[];
  categoryId: string;
  clearCategory: () => void;
  minPrice: string;
  clearMinPrice: () => void;
  maxPrice: string;
  clearMaxPrice: () => void;
  minRating: string;
  clearMinRating: () => void;
  featuredOnly: boolean;
  clearFeatured: () => void;
  amenities: string[];
  removeAmenity: (key: string) => void;
  clearAll: () => void;
}) {
  const query = params.get("query");
  const city = params.get("city");
  const catName = categories.find((c) => c.id === categoryId)?.name;

  const removeParam = (key: string) => {
    const next = new URLSearchParams(params);
    next.delete(key);
    setParams(next, { replace: true });
  };

  const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];
  if (query) chips.push({ key: "q", label: `"${query}"`, onRemove: () => removeParam("query") });
  if (city) chips.push({ key: "city", label: city, onRemove: () => removeParam("city") });
  if (catName) chips.push({ key: "cat", label: catName, onRemove: clearCategory });
  if (minPrice) chips.push({ key: "min", label: `Min ₹${minPrice}`, onRemove: clearMinPrice });
  if (maxPrice) chips.push({ key: "max", label: `Max ₹${maxPrice}`, onRemove: clearMaxPrice });
  if (minRating) chips.push({ key: "rat", label: `${minRating}★+`, onRemove: clearMinRating });
  if (featuredOnly) chips.push({ key: "feat", label: "Featured", onRemove: clearFeatured });
  amenities.forEach((a) => chips.push({ key: `am-${a}`, label: a, onRemove: () => removeAmenity(a) }));

  if (chips.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 mb-5">
      {chips.map((c) => (
        <button
          key={c.key}
          onClick={c.onRemove}
          className="inline-flex items-center gap-1 bg-primary-50 text-primary-700 border border-primary-200 rounded-full pl-3 pr-2 py-1 text-xs font-medium hover:bg-primary-100"
        >
          {c.label}
          <X size={13} />
        </button>
      ))}
      <button onClick={clearAll} className="text-xs text-gray-500 hover:text-gray-700 underline ml-1">
        Clear all
      </button>
    </div>
  );
}
