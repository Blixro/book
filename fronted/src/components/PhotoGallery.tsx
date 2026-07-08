import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Box, X, Expand } from "lucide-react";
import type { ServicePhoto } from "../types";

/** Photo gallery with lightbox and a 360° virtual-tour link (Task 51.3). */
export default function PhotoGallery({
  photos = [],
  virtualTours = [],
  name,
}: {
  photos?: ServicePhoto[];
  virtualTours?: { id: string; url: string; type?: string }[];
  name: string;
}) {
  const [active, setActive] = useState(0);
  const [lightbox, setLightbox] = useState(false);
  const hasPhotos = photos.length > 0;
  const current = photos[active];

  const go = (dir: 1 | -1) => {
    setActive((a) => (a + dir + photos.length) % photos.length);
  };

  // Keyboard navigation while the lightbox is open.
  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightbox(false);
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lightbox, photos.length]);

  return (
    <div>
      <div className="relative rounded-xl overflow-hidden bg-gray-100 aspect-[16/9]">
        {hasPhotos ? (
          <button
            type="button"
            onClick={() => setLightbox(true)}
            className="w-full h-full cursor-zoom-in"
            aria-label="Open photo in lightbox"
          >
            <img
              src={current.url || current.thumbnail}
              alt={current.caption || name}
              className="w-full h-full object-cover"
            />
          </button>
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary-100 to-primary-200 text-primary-600 text-5xl font-bold">
            {name.charAt(0)}
          </div>
        )}

        {hasPhotos && (
          <button
            onClick={() => setLightbox(true)}
            className="absolute top-3 left-3 bg-black/50 text-white rounded-lg p-2 hover:bg-black/70"
            aria-label="Expand"
          >
            <Expand size={16} />
          </button>
        )}

        {photos.length > 1 && (
          <>
            <button
              onClick={() => go(-1)}
              className="absolute left-3 top-1/2 -translate-y-1/2 bg-white/80 hover:bg-white rounded-full p-2 shadow"
              aria-label="Previous photo"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              onClick={() => go(1)}
              className="absolute right-3 top-1/2 -translate-y-1/2 bg-white/80 hover:bg-white rounded-full p-2 shadow"
              aria-label="Next photo"
            >
              <ChevronRight size={18} />
            </button>
          </>
        )}

        {virtualTours.length > 0 && (
          <a
            href={virtualTours[0].url}
            target="_blank"
            rel="noopener noreferrer"
            className="absolute bottom-3 right-3 bg-black/60 text-white text-sm rounded-lg px-3 py-1.5 inline-flex items-center gap-1.5 hover:bg-black/75"
          >
            <Box size={16} /> 360° Tour
          </a>
        )}
      </div>

      {photos.length > 1 && (
        <div className="flex gap-2 mt-3 overflow-x-auto pb-1">
          {photos.map((p, i) => (
            <button
              key={p.id || i}
              onClick={() => setActive(i)}
              className={`w-20 h-16 rounded-lg overflow-hidden shrink-0 border-2 ${
                i === active ? "border-primary-500" : "border-transparent"
              }`}
            >
              <img src={p.thumbnail || p.url} alt={p.caption || ""} className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}

      {virtualTours.length === 0 && (
        <div className="mt-3 border border-dashed border-gray-300 rounded-lg p-4 text-center text-sm text-gray-400 flex items-center justify-center gap-2">
          <Box size={16} /> 360° virtual tour coming soon
        </div>
      )}

      {/* Lightbox overlay */}
      {lightbox && hasPhotos && (
        <div
          className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center"
          onClick={() => setLightbox(false)}
        >
          <button
            onClick={() => setLightbox(false)}
            className="absolute top-4 right-4 text-white/80 hover:text-white"
            aria-label="Close lightbox"
          >
            <X size={28} />
          </button>
          <img
            src={current.url || current.thumbnail}
            alt={current.caption || name}
            className="max-h-[85vh] max-w-[90vw] object-contain"
            onClick={(e) => e.stopPropagation()}
          />
          {current.caption && (
            <p className="absolute bottom-6 left-1/2 -translate-x-1/2 text-white/80 text-sm">
              {current.caption}
            </p>
          )}
          {photos.length > 1 && (
            <>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  go(-1);
                }}
                className="absolute left-4 top-1/2 -translate-y-1/2 bg-white/10 hover:bg-white/20 text-white rounded-full p-3"
                aria-label="Previous photo"
              >
                <ChevronLeft size={24} />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  go(1);
                }}
                className="absolute right-4 top-1/2 -translate-y-1/2 bg-white/10 hover:bg-white/20 text-white rounded-full p-3"
                aria-label="Next photo"
              >
                <ChevronRight size={24} />
              </button>
              <span className="absolute bottom-6 right-6 text-white/70 text-sm">
                {active + 1} / {photos.length}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
