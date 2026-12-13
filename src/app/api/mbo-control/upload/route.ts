import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";

const ALLOWED_IMAGE_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const ALLOWED_VIDEO_MIME: Record<string, string> = {
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
  "video/ogg": ".ogv",
  "video/x-m4v": ".m4v",
};

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB
const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50MB

async function uploadToCloudinary(
  buffer: Buffer,
  mimeType: string,
  folder: string,
  resourceType: "image" | "video"
): Promise<string | null> {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret) return null;

  const timestamp = Math.floor(Date.now() / 1000);
  const sigStr = `folder=mbo/${folder}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash("sha1").update(sigStr).digest("hex");

  const form = new FormData();
  form.append("file", `data:${mimeType};base64,${buffer.toString("base64")}`);
  form.append("api_key", apiKey);
  form.append("timestamp", String(timestamp));
  form.append("folder", `mbo/${folder}`);
  form.append("signature", signature);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`, {
    method: "POST",
    body: form,
  });

  if (!res.ok) return null;
  const json = (await res.json()) as { secure_url?: string };
  return json.secure_url || null;
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(["super_admin", "manager"]);
  if ("error" in auth) return auth.error;

  try {
    const formData = await req.formData();
    const folderRaw = String(formData.get("folder") || "products");
    const folder = folderRaw === "categories" ? "categories" : "products";
    const files = formData.getAll("files");

    if (!files || files.length === 0) {
      return NextResponse.json({ error: "No media files provided." }, { status: 400 });
    }

    const uploadedUrls: string[] = [];
    const localDir = path.join(process.cwd(), "public", "uploads", folder);

    for (const item of files) {
      if (!(item instanceof File)) continue;
      const mime = item.type.toLowerCase();
      const imageExt = ALLOWED_IMAGE_MIME[mime];
      const videoExt = ALLOWED_VIDEO_MIME[mime];
      const ext = imageExt || videoExt;
      const isVideo = Boolean(videoExt);

      if (!ext) {
        return NextResponse.json(
          {
            error: `Unsupported format (${item.type}). Allowed images: JPG, PNG, WebP. Allowed videos: MP4, WebM, MOV, OGG.`,
          },
          { status: 400 }
        );
      }

      const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
      if (item.size > maxBytes) {
        return NextResponse.json(
          {
            error: `File "${item.name}" exceeds ${isVideo ? "50MB video" : "5MB image"} upload limit.`,
          },
          { status: 400 }
        );
      }

      const arrayBuffer = await item.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      // Upload to Cloudinary cloud storage if configured; otherwise store securely locally under /public/uploads/
      const cloudUrl = await uploadToCloudinary(
        buffer,
        item.type,
        folder,
        isVideo ? "video" : "image"
      );
      if (cloudUrl) {
        uploadedUrls.push(cloudUrl);
      } else {
        if (!fs.existsSync(localDir)) {
          fs.mkdirSync(localDir, { recursive: true });
        }
        const safeName = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}${ext}`;
        fs.writeFileSync(path.join(localDir, safeName), buffer);
        uploadedUrls.push(`/uploads/${folder}/${safeName}`);
      }
    }

    return NextResponse.json({ urls: uploadedUrls }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Image upload failed.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
