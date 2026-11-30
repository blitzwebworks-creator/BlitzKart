import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
const imageType = z.enum(["image/jpeg", "image/png", "image/webp", "image/avif"]);
const schema = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("prepare"), type: imageType, size: z.number().int().min(1).max(5 * 1024 * 1024) }),
  z.object({ operation: z.literal("complete"), path: z.string().max(100), type: imageType, size: z.number().int().min(1).max(5 * 1024 * 1024) }),
]);
const extensions: Record<z.infer<typeof imageType>, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" };

async function authorize() {
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) return { error: NextResponse.json({ error: "Sign in as an administrator." }, { status: 401 }) };
  const { data: role, error } = await supabase.from("admin_users").select("active").eq("user_id", user.id).maybeSingle();
  if (error) return { error: NextResponse.json({ error: "Administrator access could not be checked." }, { status: 503 }) };
  if (!role?.active) return { error: NextResponse.json({ error: "Administrator access required." }, { status: 403 }) };
  try { return { admin: createSupabaseAdminClient() }; }
  catch { return { error: NextResponse.json({ error: "Image storage is not configured." }, { status: 503 }) }; }
}

export async function POST(request: Request) {
  let input: z.infer<typeof schema>;
  try { input = schema.parse(await request.json()); }
  catch (error) {
    return NextResponse.json({ error: error instanceof z.ZodError ? error.issues[0]?.message || "Invalid image details." : "Invalid image request." }, { status: 400 });
  }
  const auth = await authorize();
  if ("error" in auth) return auth.error;
  const storage = auth.admin.storage.from("promotional-banners");
  try {
    if (input.operation === "prepare") {
      const path = `banners/${crypto.randomUUID()}.${extensions[input.type]}`;
      const { data, error } = await storage.createSignedUploadUrl(path, { upsert: false });
      if (error || !data) return NextResponse.json({ error: "Secure image upload could not be prepared." }, { status: 502 });
      return NextResponse.json({ path, token: data.token });
    }

    const match = input.path.match(/^banners\/([0-9a-f-]{36})\.(jpg|png|webp|avif)$/i);
    if (!match || match[2].toLowerCase() !== extensions[input.type]) return NextResponse.json({ error: "Invalid banner image reference." }, { status: 400 });
    const filename = input.path.slice(input.path.lastIndexOf("/") + 1);
    const { data: objects, error } = await storage.list("banners", { limit: 100, search: filename });
    const object = objects?.find((entry) => entry.name === filename);
    if (error || !object || Number(object.metadata?.size) !== input.size || String(object.metadata?.mimetype ?? "") !== input.type) {
      await storage.remove([input.path]);
      return NextResponse.json({ error: "Uploaded file could not be verified." }, { status: 400 });
    }
    return NextResponse.json({ image_url: storage.getPublicUrl(input.path).data.publicUrl });
  } catch {
    return NextResponse.json({ error: "Banner image could not be saved." }, { status: 500 });
  }
}
