"use client";

import React, { useState } from "react";
import { ImagePlus, Plus, RefreshCw, Save, Trash2, Video, X } from "lucide-react";
import { AdminProduct, Category, ProductStatus, ProductType } from "@/types/store";
import { formatINR } from "@/data/catalog";
import ProductVideoPlayer from "@/components/ProductVideoPlayer";

interface VariationDraft {
  id?: string;
  label: string;
  sizeDetail: string;
  regularPrice: string;
  sellingPrice: string;
  purchasePrice: string;
  stock: string;
  sku: string;
}

interface ProductEditorFormProps {
  categories: Category[];
  initialProduct?: AdminProduct | null;
  onSaved: () => Promise<void>;
  onCategoryCreated: () => Promise<void>;
  onCancel?: () => void;
}

function inferProductTypeFromCategorySlug(slug?: string): ProductType {
  switch (slug) {
    case "shrimp":
      return "Shrimp";
    case "snails":
      return "Snails";
    case "aquatic-plants":
    case "stem-plants":
    case "rhizome-plants":
    case "moss-carpets":
      return "Plants";
    case "fish-food":
      return "Food";
    case "accessories":
      return "Accessories";
    case "combos":
      return "Combo";
    case "crayfish":
      return "Crayfish";
    default:
      return "Live Fish";
  }
}

export default function ProductEditorForm({
  categories,
  initialProduct,
  onSaved,
  onCategoryCreated,
  onCancel,
}: ProductEditorFormProps) {
  const isEdit = Boolean(initialProduct);

  const [name, setName] = useState(initialProduct?.name || "");
  const [categoryId, setCategoryId] = useState(
    initialProduct?.categoryId || categories[0]?.id || "cat-guppy"
  );
  const [showNewCatBox, setShowNewCatBox] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newCatDesc, setNewCatDesc] = useState("");

  const [sku, setSku] = useState(initialProduct?.sku || "");
  const selectedCategoryObj = categories.find((c) => c.id === categoryId);
  const inferredProductType =
    initialProduct?.productType || inferProductTypeFromCategorySlug(selectedCategoryObj?.slug);
  const [unitLabel, setUnitLabel] = useState(initialProduct?.unitLabel || "1 Piece");
  const [sizeDetails, setSizeDetails] = useState(initialProduct?.sizeDetails || "");
  const [weightGrams, setWeightGrams] = useState(String(initialProduct?.weightGrams ?? 250));
  const [deliveryCharge, setDeliveryCharge] = useState(
    initialProduct?.deliveryCharge !== null && initialProduct?.deliveryCharge !== undefined
      ? String(initialProduct.deliveryCharge)
      : ""
  );
  const [regularPrice, setRegularPrice] = useState(String(initialProduct?.regularPrice ?? ""));
  const [salePrice, setSalePrice] = useState(String(initialProduct?.salePrice ?? ""));
  const [purchasePrice, setPurchasePrice] = useState(String(initialProduct?.purchasePrice ?? ""));
  const [stock, setStock] = useState(String(initialProduct?.stock ?? 10));
  const [isAvailable, setIsAvailable] = useState(initialProduct?.isAvailable ?? true);
  const [isFeatured, setIsFeatured] = useState(initialProduct?.isFeatured ?? false);
  const [status, setStatus] = useState<ProductStatus>(initialProduct?.status || "published");
  const [description, setDescription] = useState(initialProduct?.description || "");
  const [shippingInfo, setShippingInfo] = useState(
    initialProduct?.shippingInfo ||
      "Chargeable Pan-India insulated oxygenated packaging. Mon-Thu live dispatch."
  );

  // Care instructions
  const [carePh, setCarePh] = useState(initialProduct?.careGuide.ph || "6.6 – 7.6");
  const [careTemp, setCareTemp] = useState(initialProduct?.careGuide.temperature || "24°C – 28°C");
  const [careTank, setCareTank] = useState(initialProduct?.careGuide.tankSize || "10+ Gallons");
  const [careTemperament, setCareTemperament] = useState(
    initialProduct?.careGuide.temperament || "Peaceful Community"
  );
  const [careDiet, setCareDiet] = useState(
    initialProduct?.careGuide.diet || "MBO Micro Pellets & flakes"
  );
  const [careAcclim, setCareAcclim] = useState(
    initialProduct?.careGuide.acclimatization.join("\n") ||
      "Float sealed oxygen bag for 15-20 minutes.\nDrip-acclimatize with tank water for 30 minutes before netting."
  );

  // Images & Video
  const [images, setImages] = useState<string[]>(initialProduct?.images || []);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [videoUrl, setVideoUrl] = useState(initialProduct?.videoUrl || "");
  const [uploadingVideo, setUploadingVideo] = useState(false);

  // Variations
  const [variations, setVariations] = useState<VariationDraft[]>(
    initialProduct?.variations?.map((v) => ({
      id: v.id,
      label: v.label,
      sizeDetail: v.sizeDetail,
      regularPrice: String(v.regularPrice),
      sellingPrice: String(v.sellingPrice),
      purchasePrice: String(v.purchasePrice),
      stock: String(v.stock),
      sku: v.sku,
    })) || []
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const handleUploadFiles = async (files: FileList | null, replaceIndex?: number) => {
    if (!files || files.length === 0) return;
    setError("");
    setUploadingImg(true);
    try {
      const form = new FormData();
      form.append("folder", "products");
      Array.from(files).forEach((f) => form.append("files", f));

      const res = await fetch("/api/mbo-control/upload", {
        method: "POST",
        body: form,
      });
      const data = (await res.json()) as { urls?: string[]; error?: string };
      if (!res.ok || !data.urls) {
        setError(data.error || "Failed to upload image.");
        return;
      }

      if (replaceIndex !== undefined && data.urls[0]) {
        setImages((prev) => prev.map((u, idx) => (idx === replaceIndex ? data.urls![0] : u)));
      } else {
        setImages((prev) => [...prev, ...data.urls!]);
      }
      setNotice("Image(s) uploaded and ready.");
    } catch {
      setError("Network error uploading images.");
    } finally {
      setUploadingImg(false);
    }
  };

  const handleUploadVideo = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setError("");
    setUploadingVideo(true);
    try {
      const form = new FormData();
      form.append("folder", "products");
      form.append("files", file);

      const res = await fetch("/api/mbo-control/upload", {
        method: "POST",
        body: form,
      });
      const data = (await res.json()) as { urls?: string[]; error?: string };
      if (!res.ok || !data.urls?.[0]) {
        setError(data.error || "Failed to upload video.");
        return;
      }

      setVideoUrl(data.urls[0]);
      setNotice("Product video uploaded and ready.");
    } catch {
      setError("Network error uploading video.");
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleQuickCreateCategory = async () => {
    if (!newCatName.trim()) return;
    setError("");
    try {
      const res = await fetch("/api/mbo-control/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newCatName.trim(),
          description: newCatDesc.trim(),
          isVisible: true,
          isStoryVisible: true,
        }),
      });
      const data = (await res.json()) as { category?: Category; error?: string };
      if (!res.ok || !data.category) {
        setError(data.error || "Could not add category.");
        return;
      }
      await onCategoryCreated();
      if (data.category.id) setCategoryId(data.category.id);
      setNewCatName("");
      setNewCatDesc("");
      setShowNewCatBox(false);
      setNotice(`Category "${data.category.name}" created and selected.`);
    } catch {
      setError("Failed to create category.");
    }
  };

  const handleDeleteSelectedCategory = async () => {
    if (!categoryId) return;
    const cat = categories.find((c) => c.id === categoryId);
    if (!cat) return;
    if (!window.confirm(`Delete category "${cat.name}"?`)) return;
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/mbo-control/categories/${categoryId}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not delete category.");
        return;
      }
      await onCategoryCreated();
      const nextCat = categories.find((c) => c.id !== categoryId && c.slug !== "sale");
      if (nextCat?.id) setCategoryId(nextCat.id);
      setNotice(`Category "${cat.name}" deleted.`);
    } catch {
      setError("Failed to delete category.");
    }
  };

  const addPresetSizeVariations = () => {
    const reg = Number(regularPrice) || 499;
    const sal = Number(salePrice) || 349;
    const pur = Number(purchasePrice) || Math.round(sal * 0.6);
    setVariations([
      {
        label: "Small – 2 cm",
        sizeDetail: "2 cm",
        regularPrice: String(Math.round(reg * 0.9)),
        sellingPrice: String(Math.round(sal * 0.9)),
        purchasePrice: String(Math.round(pur * 0.9)),
        stock: "10",
        sku: `${sku || "MBO"}-S`,
      },
      {
        label: "Medium – 3 cm",
        sizeDetail: "3 cm",
        regularPrice: String(reg),
        sellingPrice: String(sal),
        purchasePrice: String(pur),
        stock: "10",
        sku: `${sku || "MBO"}-M`,
      },
      {
        label: "Large – 5 cm",
        sizeDetail: "5 cm",
        regularPrice: String(Math.round(reg * 1.25)),
        sellingPrice: String(Math.round(sal * 1.25)),
        purchasePrice: String(Math.round(pur * 1.25)),
        stock: "6",
        sku: `${sku || "MBO"}-L`,
      },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");

    const reg = Number(regularPrice);
    const sal = Number(salePrice);
    const pur = Number(purchasePrice || 0);
    if (!name.trim() || !categoryId || reg <= 0 || sal <= 0) {
      setError("Please provide Product Name, Category, Regular Price, and Discount/Selling Price.");
      return;
    }

    setSaving(true);
    try {
      const endpoint = isEdit
        ? `/api/mbo-control/products/${initialProduct!.id}`
        : "/api/mbo-control/products";
      const method = isEdit ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          sku,
          categoryId,
          unitLabel,
          productType: inferredProductType,
          description,
          regularPrice: reg,
          salePrice: sal,
          purchasePrice: pur,
          stock: Number(stock) || 0,
          sizeDetails,
          weightGrams: Number(weightGrams) || 200,
          deliveryCharge: deliveryCharge.trim() !== "" ? Math.max(0, Number(deliveryCharge)) : null,
          isAvailable,
          isFeatured,
          status,
          shippingInfo,
          images,
          videoUrl: videoUrl.trim(),
          careGuide: {
            ph: carePh,
            temperature: careTemp,
            tankSize: careTank,
            temperament: careTemperament,
            diet: careDiet,
            originOrType: selectedCategoryObj?.name || inferredProductType,
            acclimatization: careAcclim
              .split("\n")
              .map((s) => s.trim())
              .filter(Boolean),
          },
          variations: variations.map((v) => ({
            id: v.id,
            label: v.label,
            sizeDetail: v.sizeDetail,
            regularPrice: Number(v.regularPrice) || reg,
            sellingPrice: Number(v.sellingPrice) || sal,
            purchasePrice: Number(v.purchasePrice) || pur,
            stock: Number(v.stock) || 0,
            sku: v.sku,
          })),
        }),
      });

      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Failed to save product.");
        return;
      }

      setNotice(isEdit ? "Product updated!" : "Product published to MBO catalog!");
      await onSaved();
    } catch {
      setError("Network error while saving product.");
    } finally {
      setSaving(false);
    }
  };

  const marginPreview =
    Number(salePrice) > 0 && Number(purchasePrice) >= 0
      ? Number(salePrice) - Number(purchasePrice || 0)
      : 0;

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-[family-name:var(--font-outfit)] text-xl font-extrabold text-[#0F172A]">
            {isEdit ? `Edit Product: ${initialProduct?.name}` : "Add New Product"}
          </h2>
          <p className="text-xs text-slate-500">
            Purchase prices remain strictly confidential and are never sent to public APIs or browsers.
          </p>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700"
          >
            Cancel
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-semibold text-[#DC2626]">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-[#16A34A]">
          {notice}
        </div>
      )}

      {/* Basic Details */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#0F172A]">
          1. Basic Information &amp; Category
        </h3>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold text-slate-700">Product Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Full Red Albino Guppy (1 Pair)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#0F172A]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Product SKU / ID</label>
            <input
              type="text"
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              placeholder="e.g. MBO-0125 (auto if empty)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#0F172A]"
            />
          </div>

          <div className="sm:col-span-2">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-700">Category *</label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowNewCatBox((v) => !v)}
                  className="text-[11px] font-bold text-[#1E3A8A] hover:underline"
                >
                  + Add New Category
                </button>
                <button
                  type="button"
                  onClick={handleDeleteSelectedCategory}
                  className="text-[11px] font-bold text-[#DC2626] hover:underline"
                >
                  Delete Category
                </button>
              </div>
            </div>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
            >
              {categories
                .filter((c) => c.slug !== "sale")
                .map((c) => (
                  <option key={c.id || c.slug} value={c.id}>
                    {c.parentSlug ? `↳ ${c.name}` : c.name}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Pack / Unit Label</label>
            <input
              type="text"
              value={unitLabel}
              onChange={(e) => setUnitLabel(e.target.value)}
              placeholder="1 Pair / 1 Piece / Pack of 5"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        {showNewCatBox && (
          <div className="mt-4 rounded-xl border border-blue-200 bg-[#F5F7FA] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#0F172A]">Quick Create Category</span>
              <button type="button" onClick={() => setShowNewCatBox(false)}>
                <X className="h-4 w-4 text-slate-500" />
              </button>
            </div>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="New Category Name"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={newCatDesc}
                onChange={(e) => setNewCatDesc(e.target.value)}
                placeholder="Short description"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={handleQuickCreateCategory}
                className="rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-bold text-white"
              >
                Save &amp; Select Category
              </button>
            </div>
          </div>
        )}

        <div className="mt-4">
          <label className="mb-1 block text-xs font-bold text-slate-700">Product Description *</label>
          <textarea
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Detailed description of coloration, conditioning, and tank suitability..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#0F172A]"
          />
        </div>
      </div>

      {/* Multi-Image Upload */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#0F172A]">
              2. Product Images (JPG, PNG, WebP)
            </h3>
            <p className="text-xs text-slate-500">
              Upload multiple images from desktop or mobile. Preview, remove, or replace before publishing.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#111111] px-4 py-2 text-xs font-bold text-white hover:bg-[#1E3A8A]">
            <ImagePlus className="h-4 w-4" />
            {uploadingImg ? "Uploading..." : "Upload Multiple Images"}
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => handleUploadFiles(e.target.files)}
              className="hidden"
            />
          </label>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6">
          {images.map((url, idx) => (
            <div key={`${url}-${idx}`} className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
              <img src={url} alt={`Product preview ${idx + 1}`} className="aspect-[2/3] w-full object-cover" />
              <div className="absolute inset-x-1 bottom-1 flex justify-between gap-1">
                <label className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded bg-white/95 py-1 text-[10px] font-bold text-[#111111] shadow">
                  <RefreshCw className="h-3 w-3" /> Replace
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => handleUploadFiles(e.target.files, idx)}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label="Remove image"
                  className="rounded bg-white/95 p-1 text-[#DC2626] shadow"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              {idx === 0 && (
                <span className="absolute left-1.5 top-1.5 rounded bg-[#0F172A] px-1.5 py-0.5 text-[9px] font-bold text-white">
                  Primary
                </span>
              )}
            </div>
          ))}
        </div>

        {/* Product Video (Optional) */}
        <div className="mt-6 border-t border-slate-100 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#0F172A]">
                <Video className="h-4 w-4 text-[#1E3A8A]" />
                Product Video (Optional)
              </h4>
              <p className="text-xs text-slate-500">
                Upload a live swim/showcase clip (MP4, WebM, MOV up to 50MB) or paste a YouTube / direct video URL.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#1E3A8A] bg-blue-50 px-3.5 py-2 text-xs font-bold text-[#1E3A8A] transition hover:bg-[#1E3A8A] hover:text-white">
                <Video className="h-4 w-4" />
                {uploadingVideo ? "Uploading Video..." : videoUrl ? "Replace Video" : "Upload Video"}
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,video/ogg,video/x-m4v"
                  onChange={(e) => handleUploadVideo(e.target.files)}
                  className="hidden"
                />
              </label>
              {videoUrl && (
                <button
                  type="button"
                  onClick={() => setVideoUrl("")}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-[#DC2626] hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </button>
              )}
            </div>
          </div>

          <div className="mt-3">
            <input
              type="text"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="Or paste YouTube link (e.g. https://youtu.be/...) or direct MP4 URL"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#0F172A]"
            />
          </div>

          {videoUrl.trim() && (
            <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-black max-w-md">
              <ProductVideoPlayer
                url={videoUrl.trim()}
                title={name || "Product video preview"}
                poster={images[0]}
                className="aspect-video w-full"
              />
            </div>
          )}
        </div>
      </div>

      {/* Pricing, Confidential Purchase Price, Stock & Visibility */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#0F172A]">
          3. Pricing, Confidential Cost &amp; Inventory
        </h3>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Regular Price (₹) *</label>
            <input
              type="number"
              required
              min={1}
              value={regularPrice}
              onChange={(e) => setRegularPrice(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#16A34A]">
              Discount / Selling Price (₹) *
            </label>
            <input
              type="number"
              required
              min={1}
              value={salePrice}
              onChange={(e) => setSalePrice(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-[#16A34A]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#DC2626]">
              Owner Purchase Price (₹) [Private] *
            </label>
            <input
              type="number"
              required
              min={0}
              value={purchasePrice}
              onChange={(e) => setPurchasePrice(e.target.value)}
              className="w-full rounded-lg border border-red-200 bg-red-50/40 px-3 py-2 text-sm font-bold text-[#111111]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#1E3A8A]">
              Manual Delivery Charge (₹)
            </label>
            <input
              type="number"
              min={0}
              value={deliveryCharge}
              onChange={(e) => setDeliveryCharge(e.target.value)}
              placeholder="Auto (30km tier)"
              className="w-full rounded-lg border border-blue-200 bg-blue-50/30 px-3 py-2 text-sm font-bold text-[#0F172A]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Available Stock Qty</label>
            <input
              type="number"
              min={0}
              value={stock}
              onChange={(e) => setStock(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold"
            />
          </div>
        </div>

        <div className="mt-3 rounded-lg bg-[#F5F7FA] px-3.5 py-2 text-xs text-slate-600">
          Estimated Gross Profit per Unit:{" "}
          <strong className={marginPreview >= 0 ? "text-[#16A34A]" : "text-[#DC2626]"}>
            {formatINR(marginPreview)}
          </strong>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Size Details</label>
            <input
              type="text"
              value={sizeDetails}
              onChange={(e) => setSizeDetails(e.target.value)}
              placeholder="e.g. 2.5 – 3.5 cm"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Weight (grams)</label>
            <input
              type="number"
              min={1}
              value={weightGrams}
              onChange={(e) => setWeightGrams(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Availability</label>
            <select
              value={isAvailable ? "in" : "out"}
              onChange={(e) => setIsAvailable(e.target.value === "in")}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
            >
              <option value="in">In Stock</option>
              <option value="out">Out of Stock</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Publish Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as ProductStatus)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
            >
              <option value="published">Published</option>
              <option value="draft">Draft (Hidden)</option>
            </select>
          </div>
        </div>

        <label className="mt-4 inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700">
          <input
            type="checkbox"
            checked={isFeatured}
            onChange={(e) => setIsFeatured(e.target.checked)}
            className="h-4 w-4 accent-[#111111]"
          />
          Featured Product (Highlight in Customer Most Loved / Top Picks)
        </label>
      </div>

      {/* Multi-Size Variations */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#0F172A]">
              4. Size Variations (Optional)
            </h3>
            <p className="text-xs text-slate-500">
              Add multiple sizes (e.g., Small – 2 cm, Medium – 3 cm, Large – 5 cm) with separate prices &amp; stock.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={addPresetSizeVariations}
              className="rounded-lg border border-slate-300 bg-[#F5F7FA] px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:bg-slate-200"
            >
              Auto-Fill S/M/L Preset
            </button>
            <button
              type="button"
              onClick={() =>
                setVariations((prev) => [
                  ...prev,
                  {
                    label: "",
                    sizeDetail: "",
                    regularPrice: regularPrice || "499",
                    sellingPrice: salePrice || "349",
                    purchasePrice: purchasePrice || "200",
                    stock: "5",
                    sku: `${sku || "MBO"}-${prev.length + 1}`,
                  },
                ])
              }
              className="inline-flex items-center gap-1 rounded-lg bg-[#111111] px-3 py-1.5 text-xs font-bold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Add Size Row
            </button>
          </div>
        </div>

        {variations.length > 0 && (
          <div className="mt-4 space-y-2.5">
            {variations.map((v, idx) => (
              <div
                key={idx}
                className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-[#F5F7FA] p-3 sm:grid-cols-3 lg:grid-cols-6 sm:items-end"
              >
                <div className="col-span-2 sm:col-span-1">
                  <label className="text-[10px] font-bold text-slate-500">Size Label *</label>
                  <input
                    type="text"
                    required
                    value={v.label}
                    onChange={(e) =>
                      setVariations((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, label: e.target.value } : row))
                      )
                    }
                    placeholder="Small – 2 cm"
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500">Regular ₹</label>
                  <input
                    type="number"
                    value={v.regularPrice}
                    onChange={(e) =>
                      setVariations((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, regularPrice: e.target.value } : row
                        )
                      )
                    }
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-[#16A34A]">Selling ₹</label>
                  <input
                    type="number"
                    value={v.sellingPrice}
                    onChange={(e) =>
                      setVariations((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, sellingPrice: e.target.value } : row
                        )
                      )
                    }
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-[#16A34A]"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-[#DC2626]">Purchase ₹</label>
                  <input
                    type="number"
                    value={v.purchasePrice}
                    onChange={(e) =>
                      setVariations((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, purchasePrice: e.target.value } : row
                        )
                      )
                    }
                    className="mt-1 w-full rounded border border-red-200 bg-white px-2.5 py-1.5 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500">Stock</label>
                  <input
                    type="number"
                    min={0}
                    value={v.stock}
                    onChange={(e) =>
                      setVariations((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, stock: e.target.value } : row))
                      )
                    }
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setVariations((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-bold text-[#DC2626]"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Shipping & Care Instructions */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#0F172A]">
          5. Shipping Information &amp; Aquatic Care Guide
        </h3>
        <div className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">Shipping Information</label>
            <input
              type="text"
              value={shippingInfo}
              onChange={(e) => setShippingInfo(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">pH Range</label>
              <input
                type="text"
                value={carePh}
                onChange={(e) => setCarePh(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Temperature</label>
              <input
                type="text"
                value={careTemp}
                onChange={(e) => setCareTemp(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Tank Size</label>
              <input
                type="text"
                value={careTank}
                onChange={(e) => setCareTank(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Temperament</label>
              <input
                type="text"
                value={careTemperament}
                onChange={(e) => setCareTemperament(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-slate-700">Diet / Care</label>
              <input
                type="text"
                value={careDiet}
                onChange={(e) => setCareDiet(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Acclimatization Steps (one step per line)
            </label>
            <textarea
              rows={3}
              value={careAcclim}
              onChange={(e) => setCareAcclim(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
        </div>
      </div>

      <div className="flex justify-end gap-3">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-300 bg-white px-5 py-3 text-xs font-bold text-slate-700"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-[#111111] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#1E3A8A] disabled:bg-slate-400"
        >
          <Save className="h-4 w-4" />
          {saving ? "Saving..." : isEdit ? "Save Product Changes" : "Publish Product"}
        </button>
      </div>
    </form>
  );
}
