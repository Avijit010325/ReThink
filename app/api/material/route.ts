import "server-only";
import { z } from "zod";
import { audit } from "@/lib/db/accounts";
import { route } from "@/lib/http";
import { deleteMaterial, listMaterials, MAX_TEXT, saveMaterial } from "@/lib/services/material";

export const GET = route({ name: "material.list", auth: "student" }, async ({ user }) => ({ materials: await listMaterials(user!) }));

const Save = z.object({
  title: z.string().trim().min(1).max(120),
  text: z.string().min(10).max(MAX_TEXT),
  engine: z.enum(["pdf-text", "gemini", "device-ocr", "typed"]),
});

/** Saves text the student has checked. Problems are found again on the server from this text. */
export const POST = route({ name: "material.save", auth: "student", body: Save, rate: { limit: 30, windowMs: 3_600_000 } }, async ({ user, body }) => {
  const saved = await saveMaterial(user!, body);
  await audit(user!.id, "material.save", { id: saved.id, engine: body.engine, problems: saved.problems.length });
  return saved;
});

export const DELETE = route({ name: "material.delete", auth: "student", body: z.object({ id: z.string().min(1).max(40) }) }, async ({ user, body }) => {
  const r = await deleteMaterial(user!, body.id);
  await audit(user!.id, "material.delete", { id: body.id });
  return r;
});
