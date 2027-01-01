import { supabase } from "@/integrations/supabase/client";
import type { ChatPresence } from "./chat-status";
import { cachedConversations, chatChanged, enqueue, mergeMessages, outbox, readChatCache, removeQueued, writeChatCache, type QueuedMessage } from "./chat-offline";

export type PersonInfo = { username: string; displayName: string; avatarUrl: string | null };
export type Conversation = {
  id: string;
  participants: string[];
  participantInfo: Record<string, PersonInfo>;
  lastMessage?: string;
  lastAt?: string;
  unread?: Record<string, number>;
  typing?: Record<string, string | null>;
  readAt?: Record<string, string | null>;
  presence?: Record<string, ChatPresence>;
};
export type Message = {
  id: string;
  senderId: string;
  text?: string;
  videoShareId?: string | null;
  videoRowId?: string | null;
  imageUrl?: string | null;
  audioUrl?: string | null;
  fileUrl?: string | null;
  fileName?: string | null;
  createdAt?: string;
  delivery?: "pending" | "failed";
  deliveryError?: string;
};
export type Contact = { id: string; contact_user_id: string; name: string; phone: string };

export const conversationId = (a: string, b: string) => [a, b].sort().join("_");
export const cleanPhone = (p: string) => p.replace(/[^0-9+]/g, "");

export async function getMyPhone(me: string) {
  const cached = readChatCache<string | null>(me, "phone", null);
  if (!navigator.onLine) return cached;
  const { data, error } = await supabase.from("user_phones").select("phone").eq("user_id", me).maybeSingle();
  if (error) return cached;
  const phone = data?.phone ?? null;
  writeChatCache(me, "phone", phone);
  return phone;
}

export async function saveMyPhone(me: string, phone: string) {
  const p = cleanPhone(phone);
  if (p.length < 9) throw new Error("Enter a valid phone number");
  const taken = await supabase.rpc("find_user_by_phone", { _phone: p });
  if (taken.data && taken.data !== me) throw new Error("This number is already used by another account");
  await supabase.from("user_phones").delete().eq("user_id", me);
  const { error } = await supabase.from("user_phones").insert({ user_id: me, phone: p });
  if (error) throw error;
  writeChatCache(me, "phone", p);
}

export async function listContacts(me: string): Promise<Contact[]> {
  if (!navigator.onLine) return readChatCache<Contact[]>(me, "contacts", []);
  const { data, error } = await supabase.from("contacts").select("id,contact_user_id,name,phone").eq("owner_id", me).order("name");
  if (error) throw error;
  writeChatCache(me, "contacts", data ?? []);
  return data ?? [];
}

export async function addContact(me: string, name: string, phone: string) {
  const p = cleanPhone(phone);
  if (!name.trim()) throw new Error("Enter a name");
  const { data: uid } = await supabase.rpc("find_user_by_phone", { _phone: p });
  if (!uid) throw new Error("This number isn't on Streamy yet. Share the Streamy link with them!");
  if (uid === me) throw new Error("That's your own number");
  const { error } = await supabase.from("contacts").upsert(
    { owner_id: me, contact_user_id: uid as string, name: name.trim().slice(0, 60), phone: p },
    { onConflict: "owner_id,contact_user_id" },
  );
  if (error) throw error;
  await supabase.rpc("start_conversation", { _other: uid as string });
  return uid as string;
}

export async function ensureConversation(_me: string, _meInfo: PersonInfo, other: string, _otherInfo: PersonInfo) {
  if (!navigator.onLine) return conversationId(_me, other);
  const { data, error } = await supabase.rpc("start_conversation", { _other: other });
  if (error) throw error;
  return data as string;
}

export async function sendMessage(convo: Conversation, senderId: string, payload: { text?: string; videoShareId?: string; videoRowId?: string; imageUrl?: string; audioUrl?: string; fileUrl?: string; fileName?: string }) {
  const saved = readChatCache<Conversation[]>(senderId, "conversations", []);
  if (!saved.some((c) => c.id === convo.id)) writeChatCache(senderId, "conversations", [...saved, convo]);
  enqueue(senderId, { ...payload, id: crypto.randomUUID(), senderId, conversationId: convo.id, createdAt: new Date().toISOString(), status: "pending" });
  void flushOutbox(senderId);
}

const flushing = new Map<string, Promise<void>>();
export function flushOutbox(me: string): Promise<void> {
  const running = flushing.get(me);
  if (running) return running;
  const job = (async () => {
    if (!navigator.onLine) return;
    for (const m of outbox(me)) {
      if (m.status === "failed" || !navigator.onLine) continue;
      const { data } = await supabase.auth.getSession();
      if (data.session?.user.id !== me) return;
      const { error } = await supabase.from("messages").insert({ id: m.id,
        conversation_id: m.conversationId, sender_id: me, text: m.text ?? "",
        video_share_id: m.videoShareId ?? null, video_row_id: m.videoRowId ?? null,
        image_url: m.imageUrl ?? null, audio_url: m.audioUrl ?? null, file_url: m.fileUrl ?? null, file_name: m.fileName ?? null,
      });
      if (error && error.code !== "23505") {
        if (!navigator.onLine || !error.code || error.code.startsWith("5") || error.code === "PGRST000") return;
        enqueue(me, { ...m, status: "failed", error: "Couldn't send. Tap to retry." });
        continue;
      }
      if (error) {
        const existing = await supabase.from("messages").select("id,sender_id,conversation_id").eq("id", m.id).maybeSingle();
        if (existing.data?.sender_id !== me || existing.data.conversation_id !== m.conversationId) return;
      }
      const cached = readChatCache<Message[]>(me, `messages:${m.conversationId}`, []);
      const { status: _status, error: _error, conversationId: _cid, ...sent } = m;
      writeChatCache(me, `messages:${m.conversationId}`, [...cached.filter((item) => item.id !== m.id), sent].slice(-300));
      removeQueued(me, m.id);
    }
  })().catch(() => { /* Retain the durable queue after a connection failure. */ }).finally(() => flushing.delete(me));
  flushing.set(me, job);
  return job;
}
export function retryMessage(me: string, id: string) {
  const m = outbox(me).find((item) => item.id === id);
  if (m) { enqueue(me, { ...m, status: "pending" }); void flushOutbox(me); }
}

export const markRead = (cid: string, me: string) => {
  const read = readChatCache<Record<string, string>>(me, "read", {});
  writeChatCache(me, "read", { ...read, [cid]: new Date().toISOString() });
  chatChanged();
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("funtok-read", { detail: cid }));
  if (!navigator.onLine) return;
  void supabase.rpc("mark_read", { _cid: cid }).then(() => {
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("funtok-read-done", { detail: cid }));
  });
};
export const setTyping = (cid: string, _me: string, on: boolean) => { if (navigator.onLine) void supabase.rpc("set_typing", { _cid: cid, _on: on }); };

async function loadConversations(me: string): Promise<Conversation[]> {
  const { data: mine, error: mineError } = await supabase.from("conversation_members").select("conversation_id").eq("user_id", me);
  if (mineError) throw mineError;
  const ids = (mine ?? []).map((m) => m.conversation_id);
  if (!ids.length) return [];
  const [memberResult, convoResult, contacts] = await Promise.all([
    supabase.from("conversation_members").select("*").in("conversation_id", ids),
    supabase.from("conversations").select("*").in("id", ids),
    listContacts(me),
  ]);
  if (memberResult.error) throw memberResult.error;
  if (convoResult.error) throw convoResult.error;
  const members = memberResult.data;
  const convos = convoResult.data;
  const userIds = [...new Set((members ?? []).map((m) => m.user_id))];
  const { data: profiles, error: profileError } = await supabase.from("profiles").select("id,username,chat_display_name,chat_avatar_url,chat_last_seen_at,chat_online_until").in("id", userIds);
  if (profileError) throw profileError;
  const presence = Object.fromEntries((profiles ?? []).map((p) => [p.id, { lastSeenAt: p.chat_last_seen_at, onlineUntil: p.chat_online_until }]));
  const names = new Map(contacts.map((c) => [c.contact_user_id, c]));
  const info: Record<string, PersonInfo> = {};
  for (const p of profiles ?? []) {
    const c = names.get(p.id);
    info[p.id] = { username: c?.phone ?? p.username, displayName: c?.name ?? p.chat_display_name ?? p.username, avatarUrl: p.chat_avatar_url };
  }
  const list = (convos ?? []).map((c) => {
    const ms = (members ?? []).filter((m) => m.conversation_id === c.id);
    return {
      id: c.id,
      participants: ms.map((m) => m.user_id),
      participantInfo: Object.fromEntries(ms.map((m) => [m.user_id, info[m.user_id]]).filter(([, v]) => v)),
      presence: Object.fromEntries(ms.map((m) => [m.user_id, presence[m.user_id]]).filter(([, v]) => v)),
      lastMessage: c.last_message,
      lastAt: c.last_at,
      unread: Object.fromEntries(ms.map((m) => [m.user_id, m.unread])),
      typing: Object.fromEntries(ms.map((m) => [m.user_id, m.typing_at])),
      readAt: Object.fromEntries(ms.map((m) => [m.user_id, m.last_read_at])),
    } as Conversation;
  });
  list.sort((a, b) => (b.lastAt ?? "").localeCompare(a.lastAt ?? ""));
  return list;
}

export function listenConversations(me: string, cb: (c: Conversation[]) => void) {
  let alive = true;
  let fetching = false;
  const local = () => { if (alive) cb(cachedConversations(me)); };
  const refresh = async () => {
    local();
    if (!navigator.onLine || fetching) return;
    fetching = true;
    try {
      await flushOutbox(me);
      const list = await loadConversations(me);
      if (!alive) return;
      writeChatCache(me, "conversations", list);
      local();
    } catch { /* Never replace offline history with an empty/error response. */ }
    finally { fetching = false; }
  };
  refresh();
  const ch = supabase.channel(`convos-${me}-${Math.random()}`)
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversation_members", filter: `user_id=eq.${me}` }, refresh)
    .subscribe();
  const t = setInterval(refresh, 8000);
  const onRead = () => { refresh(); };
  if (typeof window !== "undefined") window.addEventListener("funtok-read-done", onRead);
  const reconnect = () => { void refresh(); };
  window.addEventListener("online", reconnect);
  window.addEventListener("funtok-chat-cache", local);
  return () => {
    alive = false; clearInterval(t); supabase.removeChannel(ch);
    if (typeof window !== "undefined") window.removeEventListener("funtok-read-done", onRead);
    window.removeEventListener("online", reconnect);
    window.removeEventListener("funtok-chat-cache", local);
  };
}

export function listenMessages(cid: string, me: string, cb: (m: Message[]) => void) {
  let alive = true;
  let fetching = false;
  const local = () => {
    const hidden = readChatCache<string[]>(me, `hidden:${cid}`, []);
    if (alive) cb(mergeMessages(readChatCache<Message[]>(me, `messages:${cid}`, []), outbox(me), cid).filter((m) => !hidden.includes(m.id)));
  };
  const refresh = async () => {
    local();
    if (!navigator.onLine || fetching) return;
    fetching = true;
    try {
      await flushOutbox(me);
      const { data, error } = await supabase.from("messages").select("*").eq("conversation_id", cid).order("created_at", { ascending: false }).limit(300);
      if (error || !alive) return;
      writeChatCache(me, `messages:${cid}`, (data ?? []).reverse().map((m) => ({ id: m.id, senderId: m.sender_id, text: m.text, videoShareId: m.video_share_id, videoRowId: m.video_row_id, imageUrl: m.image_url, audioUrl: m.audio_url, fileUrl: m.file_url, fileName: m.file_name, createdAt: m.created_at })));
      local();
    } finally { fetching = false; }
  };
  refresh();
  const ch = supabase.channel(`msgs-${cid}-${Math.random()}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${cid}` }, refresh)
    .subscribe();
  const reconnect = () => { void refresh(); markRead(cid, me); };
  const timer = setInterval(() => void refresh(), 8000);
  window.addEventListener("online", reconnect);
  window.addEventListener("funtok-chat-cache", local);
  return () => { alive = false; clearInterval(timer); supabase.removeChannel(ch); window.removeEventListener("online", reconnect); window.removeEventListener("funtok-chat-cache", local); };
}

export const tsMillis = (t?: string | null) => (t ? new Date(t).getTime() : 0);

export function formatChatTime(ts?: string) {
  if (!ts) return "";
  const d = new Date(ts);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const diff = (now.getTime() - d.getTime()) / 86400000;
  if (diff < 2) return "Yesterday";
  if (diff < 7) return d.toLocaleDateString([], { weekday: "long" });
  return d.toLocaleDateString();
}

export async function uploadChatFile(cid: string, me: string, file: Blob, name: string) {
  if (!navigator.onLine) throw new Error("Photos, files and voice notes need internet. Text messages can be sent offline.");
  const safe = name.replace(/[^\w.-]+/g, "_").slice(-80);
  const path = `${cid}/${me}/${Date.now()}_${safe}`;
  const { error } = await supabase.storage.from("chat-media").upload(path, file, file.type ? { contentType: file.type } : {});
  if (error) throw error;
  return path;
}

const signed = new Map<string, string>();
export async function chatFileUrl(path: string) {
  if (/^https?:/.test(path)) return path;
  const hit = signed.get(path);
  if (hit) return hit;
  const { data } = await supabase.storage.from("chat-media").createSignedUrl(path, 3600);
  if (data?.signedUrl) signed.set(path, data.signedUrl);
  return data?.signedUrl ?? "";
}
