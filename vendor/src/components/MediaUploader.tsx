import { useRef, useState } from "react";
import toast from "react-hot-toast";
import { serviceApi } from "../services/api";
import type { Photo } from "../types";

// ---------------------------------------------------------------------------
// 56.1 — Drag-and-drop media uploader for a service.
// Supports dragging files onto the drop zone or browsing, a category selector
// (MAIN/GALLERY/ROOM/...), and inline deletion of existing photos.
// ---------------------------------------------------------------------------

const PHOTO_CATEGORIES = [
  "MAIN",
  "GALLERY",
  "AMENITY",
  "ROOM",
  "BATHROOM",
  "VIEW",
];

export default function MediaUploader({
  serviceId,
  photos,
  onChange,
}: {
  serviceId: string;
  photos: Photo[];
  onChange: (photos: Photo[]) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [category, setCategory] = useState("GALLERY");
  const inputRef = useRef<HTMLInputElement>(null);

  const upload = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (list.length === 0) {
      toast.error("Please choose image files");
      return;
    }
    const form = new FormData();
    list.forEach((f) => form.append("photos", f));
    form.append("category", category);
    setUploading(true);
    try {
      const res = await serviceApi.uploadPhotos(serviceId, form);
      const newPhotos: Photo[] = res.data.data.photos ?? [];
      onChange([...photos, ...newPhotos]);
      toast.success(`${newPhotos.length} photo(s) uploaded`);
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const remove = async (photoId: string) => {
    try {
      await serviceApi.deletePhoto(serviceId, photoId);
      onChange(photos.filter((p) => p.id !== photoId));
      toast.success("Photo removed");
    } catch {
      toast.error("Failed to remove photo");
    }
  };

  return (
    <div>
      <div className="flex items-center gap-3 mb-3">
        <label className="text-sm font-medium text-gray-700">Category</label>
        <select
          className="input-field max-w-[180px]"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          {PHOTO_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (e.dataTransfer.files?.length) upload(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
          dragging
            ? "border-primary-500 bg-primary-50"
            : "border-gray-300 hover:border-primary-400"
        }`}
      >
        <div className="text-3xl mb-2">🖼️</div>
        <p className="text-sm text-gray-600">
          {uploading
            ? "Uploading..."
            : "Drag & drop images here, or click to browse"}
        </p>
        <p className="text-xs text-gray-400 mt-1">JPG, PNG, WEBP up to 10MB</p>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) upload(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {photos.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 mt-4">
          {photos.map((p) => (
            <div
              key={p.id}
              className="relative group rounded-lg overflow-hidden border border-gray-200 aspect-square bg-gray-100"
            >
              <img
                src={p.thumbnail || p.url}
                alt={p.caption || "service photo"}
                className="w-full h-full object-cover"
              />
              <span className="absolute top-1 left-1 bg-black/60 text-white text-[10px] px-1.5 py-0.5 rounded">
                {p.category || "GALLERY"}
              </span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  remove(p.id);
                }}
                className="absolute top-1 right-1 bg-red-500 text-white w-6 h-6 rounded-full text-sm opacity-0 group-hover:opacity-100 transition-opacity"
                aria-label="Delete photo"
              >
                &times;
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
