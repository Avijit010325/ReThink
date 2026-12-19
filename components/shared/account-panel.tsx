"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { KeyRound, LogOut, School, Trash2 } from "lucide-react";
import { api, type ApiError, useApi } from "./api";
import { Panel } from "./dash";
import { useApp } from "./providers";
import { ErrorState } from "./states";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";

type Account = { user: { id: string; name: string; email: string | null; role: string; isDemo: boolean }; activity: { action: string; at: string }[] };
type Joined = { classes: { id: string; name: string; kind: string; teacher: string }[] };

/** Account, password, sessions and (for students) class membership. Everything here is stored in Postgres. */
export function AccountPanel() {
  const { user, refreshSession, lang } = useApp();
  const router = useRouter();
  const { data } = useApi<Account>(user ? "/api/account" : null);
  const { data: joined, reload: reloadClasses } = useApi<Joined>(user?.role === "student" ? "/api/classes" : null);
  const [code, setCode] = useState("");
  const [pw, setPw] = useState({ current: "", next: "" });
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<ApiError | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const en = lang === "en";

  async function call(key: string, url: string, body: unknown, after?: () => Promise<void> | void) {
    setBusy(key); setErr(null); setMsg(null);
    try {
      await api(url, { method: "POST", json: body });
      await after?.();
    } catch (e) {
      const x = e as ApiError;
      setErr({ ...x, message: x.issues?.[0]?.message ?? x.message });
    } finally {
      setBusy(null);
    }
  }
  const leaveApp = async () => { await refreshSession(); router.replace("/"); };

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {err && <div className="md:col-span-2"><ErrorState error={err} /></div>}
      {msg && <p role="status" className="rounded-xl bg-success-soft p-3 text-[13px] md:col-span-2">{msg}</p>}
      {user?.role === "student" && (
        <Panel title={<span className="flex items-center gap-2"><School className="size-4 text-accent" /> {en ? "My classes" : "আমার ক্লাস"}</span>}>
          {joined?.classes.length ? (
            <ul className="mb-4 space-y-2">
              {joined.classes.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 rounded-2xl border border-line bg-white p-3 text-[13.5px]">
                  <span>{c.name}<span className="block text-[11.5px] text-muted">{c.teacher}</span></span>
                  <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => call(`leave-${c.id}`, "/api/classes", { action: "leave", classId: c.id }, reloadClasses)}>{en ? "Leave" : "ছেড়ে দাও"}</Button>
                </li>
              ))}
            </ul>
          ) : <p className="mb-4 text-[13px] text-muted">{en ? "Not in a class yet. Your teacher sees only students who join their class." : "এখনও কোনো ক্লাসে নেই।"}</p>}
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void call("join", "/api/classes", { action: "join", code }, () => { setCode(""); setMsg(en ? "Joined." : "যোগ দিয়েছ।"); reloadClasses(); }); }}>
            <Input id="join-class-code" name="classCode" aria-label={en ? "Class code" : "ক্লাস কোড"} placeholder={en ? "Class code" : "ক্লাস কোড"} value={code} onChange={(e) => setCode(e.target.value)} maxLength={12} className="font-mono uppercase tracking-widest" />
            <Button type="submit" disabled={busy === "join" || code.trim().length < 4}>{en ? "Join" : "যোগ দাও"}</Button>
          </form>
        </Panel>
      )}
      <Panel title={<span className="flex items-center gap-2"><KeyRound className="size-4 text-accent" /> {en ? "Account" : "অ্যাকাউন্ট"}</span>}>
        <p className="text-[13.5px]">{data?.user.name}<span className="block text-[12px] text-muted">{data?.user.email ?? (en ? "Synthetic demo account (no password)" : "ডেমো অ্যাকাউন্ট")}</span></p>
        {data && !data.user.isDemo && (
          <form className="mt-4 space-y-2" onSubmit={(e) => { e.preventDefault(); void call("pw", "/api/account", { action: "change-password", ...pw }, leaveApp); }}>
            <Label htmlFor="cur">{en ? "Change password" : "পাসওয়ার্ড বদলাও"}</Label>
            <Input id="cur" type="password" autoComplete="current-password" placeholder={en ? "Current password" : "বর্তমান পাসওয়ার্ড"} value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} required />
            <Input type="password" aria-label={en ? "New password" : "নতুন পাসওয়ার্ড"} autoComplete="new-password" placeholder={en ? "New password (8+, letters and a number)" : "নতুন পাসওয়ার্ড"} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} required />
            <Button type="submit" size="sm" disabled={busy === "pw"}>{en ? "Update and sign in again" : "বদলাও"}</Button>
          </form>
        )}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
          <Button size="sm" variant="secondary" disabled={!!busy} onClick={() => call("all", "/api/account", { action: "sign-out-everywhere" }, leaveApp)}><LogOut /> {en ? "Sign out everywhere" : "সব জায়গা থেকে সাইন আউট"}</Button>
          {data && !data.user.isDemo && (
            <Dialog>
              <DialogTrigger asChild><Button size="sm" variant="ghost" className="text-error"><Trash2 /> {en ? "Delete account" : "অ্যাকাউন্ট মুছে দাও"}</Button></DialogTrigger>
              <DialogContent title={en ? "Delete your account?" : "অ্যাকাউন্ট মুছবে?"} description={en ? "This deletes your learning memory in Geniffy, then your account, sessions and class memberships. It can't be undone. Type DELETE to confirm." : "এটি স্থায়ীভাবে মুছে দেবে। নিশ্চিত করতে DELETE লেখো।"}>
                <Input aria-label="Type DELETE" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="font-mono" />
                <div className="mt-3 flex justify-end gap-2">
                  <DialogClose asChild><Button variant="secondary">{en ? "Cancel" : "বাতিল"}</Button></DialogClose>
                  <Button variant="destructive" disabled={confirm !== "DELETE" || !!busy} onClick={() => call("del", "/api/account", { action: "delete-account", confirm }, leaveApp)}>{en ? "Delete permanently" : "স্থায়ীভাবে মুছে দাও"}</Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>
        {data && data.activity.length > 0 && (
          <details className="mt-4 text-[12px] text-muted">
            <summary className="cursor-pointer">{en ? "Recent account activity" : "সাম্প্রতিক কার্যকলাপ"}</summary>
            <ul className="mt-2 space-y-1">{data.activity.slice(0, 8).map((a, i) => <li key={i}>{a.action} · {new Date(a.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</li>)}</ul>
          </details>
        )}
      </Panel>
    </div>
  );
}
