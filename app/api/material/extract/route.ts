import "server-only";
import { route } from "@/lib/http";
import { analyse, extractUpload, UploadError } from "@/lib/services/material";

/** Reads an uploaded photo or PDF into text for the student to check. Saves nothing; the file is not kept. */
export const POST = route({ name: "material.extract", auth: "student", rate: { limit: 20, windowMs: 3_600_000 }, timeoutMs: 75_000 }, async ({ req }) => {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || typeof file === "string") throw new UploadError("Choose a photo or PDF to upload.");
  const extracted = await extractUpload({ bytes: new Uint8Array(await file.arrayBuffer()), type: file.type, name: file.name });
  return { ...extracted, ...analyse(extracted.text) };
});
