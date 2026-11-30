"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, ImagePlus, LoaderCircle, Plus, Trash2, UploadCloud } from "lucide-react";
import { createBannerAction, deleteBannerAction, moveBannerAction, toggleBannerAction, updateBannerAction } from "@/lib/actions/admin";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export type ManagedPromotion = { id: string; title: string; body: string | null; href: string | null; image_url: string | null; cta_text: string; display_order: number; is_active: boolean; starts_at: string | null; ends_at: string | null };
type ImageTicket = { path: string; token: string };
const imageTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);

async function uploadPromotionImage(file: File) {
  if (!imageTypes.has(file.type) || file.size < 1 || file.size > 5 * 1024 * 1024) throw new Error("Choose a JPEG, PNG, WebP or AVIF image up to 5 MB.");
  const prepared = await fetch("/api/admin/promotional-banners/images", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ operation: "prepare", type: file.type, size: file.size }) });
  const ticketBody = await prepared.json() as ImageTicket & { error?: string };
  if (!prepared.ok) throw new Error(ticketBody.error || "Secure image upload could not be prepared.");
  const supabase = createSupabaseBrowserClient();
  const { error: uploadError } = await supabase.storage.from("promotional-banners").uploadToSignedUrl(ticketBody.path, ticketBody.token, file, { contentType: file.type });
  if (uploadError) throw new Error("Promotion image upload failed. Please try again.");
  const completed = await fetch("/api/admin/promotional-banners/images", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ operation: "complete", path: ticketBody.path, type: file.type, size: file.size }) });
  const result = await completed.json() as { image_url?: string; error?: string };
  if (!completed.ok || !result.image_url) throw new Error(result.error || "The uploaded image could not be verified.");
  return result.image_url;
}

function localDateTime(value: string | null) {
  if (!value) return "";
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((item) => item.type === type)?.value || "";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

function EditorFields({ promotion, onFileChange }: { promotion?: ManagedPromotion; onFileChange: (file: File | undefined) => void }) {
  return <>
    {promotion ? <input type="hidden" name="banner_id" value={promotion.id}/> : null}
    <input type="hidden" name="image_url" value={promotion?.image_url ?? ""}/>
    <div className="admin-promotion-form-grid">
      <label className="field"><span>Banner title</span><input name="title" required minLength={2} maxLength={120} defaultValue={promotion?.title}/></label>
      <label className="field"><span>Button label</span><input name="cta_text" required maxLength={40} defaultValue={promotion?.cta_text || "Explore"}/></label>
      <label className="field"><span>Internal page or URL path <small>Optional, e.g. /products</small></span><input name="href" maxLength={300} placeholder="/products" defaultValue={promotion?.href ?? ""}/></label>
      <label className="field"><span>Message <small>Optional</small></span><textarea name="body" maxLength={500} rows={2} defaultValue={promotion?.body ?? ""}/></label>
      <label className="field"><span>Starts at <small>Optional · India time</small></span><input name="starts_at" type="datetime-local" defaultValue={localDateTime(promotion?.starts_at ?? null)}/></label>
      <label className="field"><span>Ends at <small>Optional · India time</small></span><input name="ends_at" type="datetime-local" defaultValue={localDateTime(promotion?.ends_at ?? null)}/></label>
      <label className="admin-promotion-file"><span><ImagePlus size={17}/> Banner image <small>Optional · JPEG, PNG, WebP or AVIF · up to 5 MB</small></span><input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => onFileChange(event.currentTarget.files?.[0])}/></label>
      <label className="admin-promotion-active"><input type="checkbox" name="is_active" defaultChecked={promotion?.is_active ?? true}/><span>Show on the homepage when its schedule is active</span></label>
    </div>
  </>;
}

export function AdminPromotionManager({ promotions, loadError = false }: { promotions: ManagedPromotion[]; loadError?: boolean }) {
  const router = useRouter();
  const [files, setFiles] = useState<Record<string, File | undefined>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function save(event: FormEvent<HTMLFormElement>, id: string, action: (data: FormData) => Promise<void>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(id); setError(""); setMessage("");
    try {
      const data = new FormData(form);
      const file = files[id];
      if (file) data.set("image_url", await uploadPromotionImage(file));
      await action(data);
      setMessage("Promotion saved."); setFiles((current) => ({ ...current, [id]: undefined })); router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Promotion could not be saved.");
    } finally { setBusy(""); }
  }

  async function remove(promotion: ManagedPromotion) {
    if (!window.confirm(`Delete “${promotion.title}” from the homepage promotions?`)) return;
    setBusy(promotion.id); setError(""); setMessage("");
    try {
      const data = new FormData(); data.set("banner_id", promotion.id);
      await deleteBannerAction(data); router.refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Promotion could not be deleted."); }
    finally { setBusy(""); }
  }

  return <section className="admin-promotion-manager">
    <header className="admin-promotion-heading"><div><span className="section-kicker">HOMEPAGE CONTENT</span><h2>Deals & offers</h2><p>Manage the live banners customers see on the homepage. Scheduled banners appear only during their active dates.</p></div><span className="admin-promotion-heading-icon"><ImagePlus size={20}/></span></header>
    {error ? <p className="error" role="alert">{error}</p> : message ? <p className="notice" role="status">{message}</p> : null}
    {loadError ? <p className="error" role="alert">Promotions could not be loaded. Apply database migration 0020 and refresh.</p> : null}
    <form className="panel admin-promotion-editor" onSubmit={(event) => save(event, "new", (data) => createBannerAction(data))}>
      <div className="admin-promotion-editor-title"><span className="admin-promotion-plus"><Plus size={17}/></span><div><h3>Add a banner</h3><p>Only publish real, currently approved promotional information.</p></div></div>
      <EditorFields onFileChange={(file) => setFiles((current) => ({ ...current, new: file }))}/>
      <button className="btn" type="submit" disabled={busy !== ""}>{busy === "new" ? <><LoaderCircle size={15} className="spin"/> Saving…</> : "Add promotion"}</button>
    </form>

    <div className="admin-promotion-list-heading"><h3>Saved banners</h3><span>{promotions.length} {promotions.length === 1 ? "banner" : "banners"}</span></div>
    {promotions.length ? <div className="admin-promotion-list">{promotions.map((promotion, index) => <article className="panel admin-promotion-card" key={promotion.id}>
      <div className="admin-promotion-card-top"><div className="admin-promotion-preview">{promotion.image_url ? <Image src={promotion.image_url} alt="" fill sizes="120px"/> : <span><UploadCloud size={24}/><small>No image</small></span>}</div><div className="admin-promotion-summary"><strong>{promotion.title}</strong><span className={`status ${promotion.is_active ? "status-paid" : "status-pending"}`}>{promotion.is_active ? "Enabled" : "Disabled"}</span><small>{promotion.href || "No destination set"}</small></div><div className="admin-promotion-order"><form action={moveBannerAction}><input type="hidden" name="banner_id" value={promotion.id}/><input type="hidden" name="direction" value="-1"/><button className="btn btn-outline btn-small" aria-label={`Move ${promotion.title} up`} title="Move up" disabled={index === 0 || busy !== ""}><ArrowUp size={15}/></button></form><form action={moveBannerAction}><input type="hidden" name="banner_id" value={promotion.id}/><input type="hidden" name="direction" value="1"/><button className="btn btn-outline btn-small" aria-label={`Move ${promotion.title} down`} title="Move down" disabled={index === promotions.length - 1 || busy !== ""}><ArrowDown size={15}/></button></form><form action={toggleBannerAction}><input type="hidden" name="banner_id" value={promotion.id}/><input type="hidden" name="is_active" value={String(promotion.is_active)}/><button className="btn btn-outline btn-small" type="submit" disabled={busy !== ""}>{promotion.is_active ? "Disable" : "Enable"}</button></form></div></div>
      <form className="admin-promotion-edit" onSubmit={(event) => save(event, promotion.id, (data) => updateBannerAction(data))}>
        <EditorFields promotion={promotion} onFileChange={(file) => setFiles((current) => ({ ...current, [promotion.id]: file }))}/>
        <div className="admin-promotion-actions"><button className="btn" type="submit" disabled={busy !== ""}>{busy === promotion.id ? <><LoaderCircle size={15} className="spin"/> Saving…</> : "Save changes"}</button><button className="btn btn-outline admin-promotion-delete" type="button" disabled={busy !== ""} onClick={() => void remove(promotion)}><Trash2 size={15}/> Delete</button></div>
      </form>
    </article>)}</div> : !loadError ? <div className="admin-promotion-empty"><ImagePlus size={22}/><strong>No banners yet</strong><span>The homepage Deals & Offers section stays hidden until you add an active banner.</span></div> : null}
  </section>;
}
