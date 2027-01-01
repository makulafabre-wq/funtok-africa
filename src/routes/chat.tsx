import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Search, Video, Play, MoreVertical, Phone, MessageCirclePlus, Plus, Check, CheckCheck, Archive, Ban, Clock, WifiOff, Star, X } from "lucide-react";
import { toast } from "sonner";
import { useAuth, useConversations, toPerson } from "@/hooks/use-auth";
import { useHorizontalSwipe } from "@/hooks/use-swipe";
import { supabase } from "@/integrations/supabase/client";
import {
  conversationId, ensureConversation, tsMillis, getMyPhone, saveMyPhone, addContact, formatChatTime, listenMessages, markRead, sendMessage, setTyping, retryMessage,
  type Conversation, type Message,
} from "@/lib/chat";
import { playlistUrl, thumbUrl } from "@/lib/bunny";
import { Avatar } from "@/components/funtok/Avatar";
import { ProfilePhotoButton } from "@/components/funtok/ProfilePhotoButton";
import { BottomNav } from "@/components/funtok/BottomNav";
import { SideToggle } from "@/components/funtok/SideToggle";
import { Logo } from "@/components/funtok/Logo";
import { ChatComposer, MediaContent } from "@/components/funtok/ChatComposer";
import { VideoPlayer } from "@/components/funtok/VideoPlayer";
import { ChatMainMenu, ThreadMenu, usePref, textSizeClass, wallpaperClass, playPing } from "@/components/funtok/ChatMenus";
import { chatStatus, isChatOnline, isChatTyping } from "@/lib/chat-status";
import { Button } from "@/components/ui/button";
import { matchesChatFilter, shortChatDate, type ChatFilter } from "@/lib/chat-list";
import { useOnline } from "@/hooks/use-online";
import { useLongPress } from "@/hooks/use-long-press";
import { ConversationActions, MessageActions } from "@/components/funtok/ChatActions";

export const Route = createFileRoute("/chat")({
  validateSearch: (s: Record<string, unknown>): { user?: string | undefined } => ({ user: typeof s["user"] === "string" ? s["user"] : undefined }),
  head: () => ({
    meta: [
      { title: "Chat Side — Streamy" },
      { name: "description", content: "Message friends on Streamy and share Fun Side videos right in the chat." },
      { property: "og:title", content: "Chat Side — Streamy" },
      { property: "og:description", content: "Message friends and share Fun Side videos." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ChatSide,
});

function ChatSide() {
  const { user: other } = Route.useSearch();
  const navigate = useNavigate();
  const { user, ready, profile } = useAuth();
  const { conversations } = useConversations(user?.id);
  const online = useOnline();
  const [selectedChat, setSelectedChat] = useState<Conversation | null>(null);
  const [shareStatus] = usePref("showOnline", true);
  useEffect(() => {
    if (!user) return;
    const update = () => { if (navigator.onLine) void supabase.rpc("update_chat_presence", { _online: document.visibilityState === "visible", _share: shareStatus }); };
    update();
    const timer = setInterval(update, 45000);
    document.addEventListener("visibilitychange", update);
    const leave = () => { void supabase.rpc("update_chat_presence", { _online: false, _share: shareStatus }); };
    window.addEventListener("pagehide", leave);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, [user?.id, shareStatus]);
  const [search, setSearch] = useState("");
  const [myPhone, setMyPhone] = useState<string | null | undefined>(undefined);
  const [adding, setAdding] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [filter, setFilter] = useState<ChatFilter>("All");
  const market = useQuery({
    queryKey: ["chat-market-sellers"], enabled: !!user && filter === "Market", staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("market_listings").select("seller_id");
      if (error) throw error;
      return [...new Set((data ?? []).map((listing) => listing.seller_id))];
    },
  });
  useEffect(() => { if (user) getMyPhone(user.id).then(setMyPhone); }, [user]);
  const swipe = useHorizontalSwipe(undefined, () => { if (!other) navigate({ to: "/" }); });

  // Open/create a conversation with ?user=
  useEffect(() => {
    if (!online || !user || !profile || !other || other === user.id) return;
    supabase.from("profiles").select("*").eq("id", other).maybeSingle().then(({ data }) => {
      if (data) ensureConversation(user.id, toPerson(profile), other, toPerson(data)).catch(console.error);
    });
  }, [user, profile, other, online]);

  const activeId = user && other ? conversationId(user.id, other) : null;
  const active = conversations.find((c) => c.id === activeId) ?? null;
  const [archived] = usePref<string[]>("archived", []);
  const [blocked] = usePref<string[]>("blocked", []);
  const [muted] = usePref<string[]>("muted", []);
  const [notify] = usePref("notify", true);
  const [sound] = usePref("notifySound", true);
  const [preview] = usePref("notifyPreview", true);
  const [showArchived, setShowArchived] = useState(false);
  const [deletedAt] = usePref<Record<string, string>>("deletedAt", {});
  // Alert for incoming messages only (unread went up), skipping muted/blocked and the open chat while visible
  const prevUnread = useRef<Record<string, number> | null>(null);
  useEffect(() => {
    if (!user) return;
    const now = Object.fromEntries(conversations.map((c) => [c.id, c.unread?.[user.id] ?? 0]));
    const prev = prevUnread.current; prevUnread.current = now;
    if (!prev || !notify) return;
    for (const c of conversations) {
      if ((now[c.id] ?? 0) <= (prev[c.id] ?? 0)) continue;
      const o = c.participants.find((p) => p !== user.id) ?? "";
      if (muted.includes(o) || blocked.includes(o)) continue;
      if (c.id === activeId && document.visibilityState === "visible") continue;
      if (sound) playPing();
      const name = c.participantInfo?.[o]?.displayName ?? "Streamy";
      const body = preview ? c.lastMessage || "New message" : "New message";
      if ("Notification" in window && Notification.permission === "granted" && document.visibilityState !== "visible") new Notification(name, { body });
      else toast(name, { description: body });
    }
  }, [conversations]); // eslint-disable-line react-hooks/exhaustive-deps
  const otherOf = (c: Conversation) => c.participants.find((p) => p !== user?.id) ?? "";
  const archivedCount = conversations.filter((c) => archived.includes(c.id)).length;
  const visible = conversations.filter((c) => (showArchived ? archived.includes(c.id) : !archived.includes(c.id)) && !blocked.includes(otherOf(c)) && (!deletedAt[c.id] || (c.lastAt ?? "") > (deletedAt[c.id] ?? "")));
  const unreadChats = visible.filter((c) => (c.unread?.[user?.id ?? ""] ?? 0) > 0).length;
  const statusPeople = [...new Map(visible.map((c) => [otherOf(c), c])).values()];
  const filtered = visible.filter((c) => matchesChatFilter(c, user?.id ?? "", filter, new Set(market.data ?? []))).filter((c) => {
    const o = c.participants.find((p) => p !== user?.id) ?? "";
    return (c.participantInfo?.[o]?.displayName ?? "").toLowerCase().includes(search.toLowerCase());
  });

  return (
    <div className="flex h-[100dvh] flex-col bg-background" {...swipe}>
      <header className={`${other ? "hidden md:flex" : "flex"} items-center justify-between px-4 pb-4 pt-3`}>
        {user ? <div className="relative h-10 w-10"><Avatar url={profile?.chat_avatar_url} name={profile?.chat_display_name ?? profile?.username} size={36} viewable /><ProfilePhotoButton userId={user.id} side="chat" compact /></div> : <Logo size="sm" />}
        <SideToggle active="chat" />
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label="Search" aria-expanded={showSearch} onClick={() => setShowSearch((v) => !v)} className="rounded-full hover:bg-secondary"><Search className="h-5 w-5" /></Button>
          {user ? <ChatMainMenu me={user.id} onNewChat={() => setAdding(true)} /> : <MoreVertical className="h-5 w-5 opacity-40" />}
        </div>
      </header>
      {!online && <div role="status" className="flex shrink-0 items-center justify-center gap-2 bg-secondary px-3 py-2 text-xs text-muted-foreground"><WifiOff className="h-4 w-4" />Offline · Messages will send when you're back online</div>}

      {!ready ? null : !user ? (
        <Notice title="Sign in to chat" body="Your Chat Side conversations live here." cta={<Link to="/auth" className="rounded-lg bg-primary px-6 py-3 font-semibold text-primary-foreground">Sign in</Link>} />
      ) : myPhone === undefined ? null : !myPhone ? (
        <PhoneSetup me={user.id} onDone={setMyPhone} />
      ) : (
        <div className="flex min-h-0 flex-1">
          <aside className={`${other ? "hidden md:flex" : "flex"} relative w-full flex-col border-r border-border md:w-[34%] md:min-w-80 md:max-w-md`}>
            {showSearch && <div className="px-4 pb-2 pt-1">
              <label className="flex items-center gap-2 rounded-full bg-secondary px-4 py-2.5">
                <Search className="h-4 w-4 text-muted-foreground" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} autoFocus placeholder="Search chats..." className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
              </label>
            </div>}
            <div aria-label="Chat status shortcuts" className="flex shrink-0 gap-4 overflow-x-auto px-4 pb-4 pt-1 scrollbar-none">
              <div className="flex w-[68px] shrink-0 flex-col items-center gap-2">
                <span className="relative flex h-[68px] w-[68px] items-center justify-center rounded-full border-2 border-border">
                  <Avatar url={profile?.chat_avatar_url} name={profile?.chat_display_name ?? profile?.username} size={58} viewable />
                  <ProfilePhotoButton userId={user.id} side="chat" compact />
                </span>
                <span className="w-full truncate text-center text-xs text-muted-foreground">My status +</span>
              </div>
              {statusPeople.map((c) => {
                const id = otherOf(c);
                const person = c.participantInfo[id];
                return <div key={id} className="flex w-[68px] shrink-0 flex-col items-center gap-2">
                  <span className="flex h-[68px] w-[68px] items-center justify-center rounded-full bg-brand p-[3px]">
                    <span className="rounded-full bg-background p-[3px]"><Avatar url={person?.avatarUrl} name={person?.displayName} size={56} viewable /></span>
                  </span>
                  <Link to="/chat" search={{ user: id }} className="w-full truncate text-center text-xs">{person?.displayName ?? "Chat"}</Link>
                </div>;
              })}
            </div>
            <div aria-label="Chat filters" className="flex shrink-0 gap-2 overflow-x-auto px-4 pb-3 scrollbar-none">
              {(["All", "Unread", "Groups", "Market"] as const).map((item) => <Button key={item} variant="secondary" size="sm" aria-pressed={filter === item} onClick={() => setFilter(item)} className={`h-9 shrink-0 rounded-full border px-4 text-sm ${filter === item ? "border-primary/20 bg-primary/15 text-primary hover:bg-primary/20" : "border-border bg-secondary/70 text-muted-foreground hover:bg-secondary"}`}>
                {item}{item === "Unread" && unreadChats > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] text-primary-foreground">{unreadChats}</span>}
              </Button>)}
            </div>
            {adding && <AddChat me={user.id} onClose={() => setAdding(false)} onAdded={(uid) => { setAdding(false); navigate({ to: "/chat", search: { user: uid } }); }} />}
            <div className="min-h-0 flex-1 overflow-y-auto pb-24">
              {(archivedCount > 0 || showArchived) && (
                <button onClick={() => setShowArchived((v) => !v)} className="flex w-full items-center gap-4 px-6 py-3 text-left text-sm font-medium hover:bg-secondary/60">
                  {showArchived ? <><ArrowLeft className="h-5 w-5 text-online" />Back to chats</> : <><Archive className="h-5 w-5 text-online" /><span className="flex-1">Archived</span><span className="text-xs text-online">{archivedCount}</span></>}
                </button>
              )}
              {filter === "Market" && market.isPending ? <p className="px-6 pt-10 text-center text-sm text-muted-foreground">Loading market chats…</p> : filter === "Market" && market.isError ? <div className="px-6 pt-10 text-center"><p className="text-sm text-muted-foreground">Couldn't load market chats.</p><Button variant="ghost" onClick={() => void market.refetch()}>Try again</Button></div> : filtered.length === 0 && <p className="px-6 pt-10 text-center text-sm text-muted-foreground">{search ? "No matching chats" : filter === "All" ? "No chats yet" : filter === "Unread" ? "You're all caught up" : filter === "Groups" ? "No group chats yet" : "No market chats yet"}</p>}
              {filtered.map((c) => <ConversationRow key={c.id} convo={c} me={user.id} active={c.id === activeId} connected={online} options={() => setSelectedChat(c)} />)}
            </div>
            <Button size="icon" aria-label="New chat" title="New chat" onClick={() => setAdding((value) => !value)} className="absolute bottom-5 right-5 h-14 w-14 rounded-full shadow-glow [&_svg]:size-6"><MessageCirclePlus /></Button>
          </aside>
          <section className={`${other ? "flex" : "hidden md:flex"} min-w-0 flex-1 flex-col`}>
            {active ? <ChatThread convo={active} me={user.id} /> : (
              <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">{other ? "Opening chat…" : "Pick a chat to start messaging"}</div>
            )}
          </section>
        </div>
      )}
      {!other && <BottomNav />}
      {user && <ConversationActions convo={selectedChat} me={user.id} close={() => setSelectedChat(null)} />}
    </div>
  );
}

function ConversationRow({ convo: c, me, active, connected, options }: { convo: Conversation; me: string; active: boolean; connected: boolean; options: () => void }) {
  const press = useLongPress(options);
  const o = c.participants.find((id) => id !== me) ?? me;
  const info = c.participantInfo[o];
  const unread = c.unread?.[me] ?? 0;
  const online = connected && isOnline(c, o);
  return <div {...press} className={`flex min-h-20 items-center gap-3 px-4 py-3 transition-colors hover:bg-secondary/60 ${active ? "bg-secondary" : ""}`}>
    <Avatar url={info?.avatarUrl} name={info?.displayName} size={52} viewable {...(online ? { online: true } : {})} />
    <Link to="/chat" search={{ user: o }} className="min-w-0 flex-1">
      <div className="flex items-baseline justify-between gap-2"><p className="truncate font-semibold">{info?.displayName ?? "Chat"}</p><span className={`shrink-0 text-[11px] ${unread ? "font-semibold text-primary" : "text-muted-foreground"}`}>{shortChatDate(c.lastAt)}</span></div>
      <div className="flex items-center justify-between gap-2"><p className={`truncate text-sm ${unread ? "font-medium text-foreground" : "text-muted-foreground"}`}>{connected && isTyping(c, o) ? <span className="text-primary">typing…</span> : c.lastMessage || "Say hi 👋"}</p>{unread > 0 && <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-foreground">{unread}</span>}</div>
    </Link>
    <Button variant="ghost" size="icon" aria-label={`Options for ${info?.displayName ?? "chat"}`} onClick={options} className="h-7 w-6 shrink-0 text-muted-foreground"><MoreVertical /></Button>
  </div>;
}

function isTyping(c: Conversation, who: string) {
  return isChatTyping(c.typing?.[who]);
}

function isOnline(c: Conversation, who: string) {
  return isChatOnline(c.presence?.[who]);
}

function PhoneSetup({ me, onDone }: { me: string; onDone: (p: string) => void }) {
  const [phone, setPhone] = useState("+256");
  const [busy, setBusy] = useState(false);
  return (
    <form onSubmit={async (e) => { e.preventDefault(); setBusy(true);
      try { await saveMyPhone(me, phone); onDone(phone); toast.success("Number saved — you're ready to chat"); }
      catch (err) { toast.error((err as Error).message); } finally { setBusy(false); } }}
      className="flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center">
      <p className="font-display text-2xl font-bold">Save your number</p>
      <p className="text-sm text-muted-foreground">Friends add you on Streamy Chat using your phone number.</p>
      <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="+256 7XX XXX XXX" className="w-full max-w-xs rounded-xl bg-secondary px-4 py-3 text-center text-lg outline-none" />
      <button disabled={busy} className="w-full max-w-xs rounded-xl bg-primary py-3 font-semibold text-primary-foreground disabled:opacity-60">{busy ? "Saving…" : "Save & continue"}</button>
    </form>
  );
}

function AddChat({ me, onClose, onAdded }: { me: string; onClose: () => void; onAdded: (uid: string) => void }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("+256");
  const [busy, setBusy] = useState(false);
  return (
    <form onSubmit={async (e) => { e.preventDefault(); setBusy(true);
      try { const uid = await addContact(me, name, phone); toast.success(`${name} added`); onAdded(uid); }
      catch (err) { toast.error((err as Error).message); } finally { setBusy(false); } }}
      className="mx-4 mb-3 space-y-2 rounded-xl border border-border bg-card p-3">
      <p className="font-semibold">New contact</p>
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" className="w-full rounded-lg bg-secondary px-3 py-2.5 text-sm outline-none" />
      <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="Phone number" className="w-full rounded-lg bg-secondary px-3 py-2.5 text-sm outline-none" />
      <div className="flex gap-2">
        <button type="button" onClick={onClose} className="flex-1 rounded-lg bg-secondary py-2.5 text-sm">Cancel</button>
        <button disabled={busy} className="flex-1 rounded-lg bg-primary py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">{busy ? "Adding…" : "Add & chat"}</button>
      </div>
    </form>
  );
}

function Notice({ title, body, cta }: { title: string; body: string; cta?: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-8 text-center">
      <p className="font-display text-2xl font-bold">{title}</p>
      <p className="text-sm text-muted-foreground">{body}</p>
      {cta}
    </div>
  );
}

function ChatThread({ convo, me }: { convo: Conversation; me: string }) {
  const connected = useOnline();
  const [selectedMessage, setSelectedMessage] = useState<Message | null>(null);
  const [reply, setReply] = useState<Message | null>(null);
  const [size] = usePref("textSize", "medium");
  const [receipts] = usePref("readReceipts", true);
  const [showOnline] = usePref("showOnline", true);
  const [wall] = usePref("wallpaper", "doodle");
  const [cleared] = usePref<Record<string, string>>("clearedAt", {});
  const [blocked, setBlocked] = usePref<string[]>("blocked", []);
  const [messages, setMessages] = useState<Message[]>([]);
  const bottom = useRef<HTMLDivElement>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastTyping = useRef(0);
  const [now, setNow] = useState(0);
  const otherId = convo.participants.find((p) => p !== me) ?? me;
  const info = convo.participantInfo?.[otherId];

  useEffect(() => { setMessages([]); setReply(null); return listenMessages(convo.id, me, setMessages); }, [convo.id, me]);
  // Always mark as read when viewing so the unread badge clears immediately
  useEffect(() => { markRead(convo.id, me); bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [messages.length, convo.id, me]);

  useEffect(() => {
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(clock);
  }, []);
  useEffect(() => {
    lastTyping.current = 0;
    if (!showOnline) setTyping(convo.id, me, false);
    return () => {
      clearTimeout(typingTimer.current);
      setTyping(convo.id, me, false);
    };
  }, [convo.id, me, showOnline]);
  const onType = (value: string) => {
    clearTimeout(typingTimer.current);
    if (!showOnline || !value.trim()) {
      if (lastTyping.current) setTyping(convo.id, me, false);
      lastTyping.current = 0;
      return;
    }
    if (Date.now() - lastTyping.current >= 2000) {
      setTyping(convo.id, me, true);
      lastTyping.current = Date.now();
    }
    typingTimer.current = setTimeout(() => {
      setTyping(convo.id, me, false);
      lastTyping.current = 0;
    }, 4000);
  };

  const isBlocked = blocked.includes(otherId);
  const clearedAt = tsMillis(cleared[convo.id]);
  const shown = messages.filter((m) => tsMillis(m.createdAt) > clearedAt);
  const typing = connected && !isBlocked && isChatTyping(convo.typing?.[otherId], now || Date.now());
  const online = connected && !isBlocked && isChatOnline(convo.presence?.[otherId], now || Date.now());
  const status = isBlocked || !connected ? "" : chatStatus(convo.presence?.[otherId], typing, now || Date.now());

  return (
    <>
      <div className="flex items-center gap-2 bg-chat-header px-2 py-2 shadow-sm">
        <Link to="/chat" className="rounded-full p-1.5 hover:bg-secondary md:hidden" aria-label="Back"><ArrowLeft className="h-6 w-6" /></Link>
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Avatar url={info?.avatarUrl} name={info?.displayName} size={42} online={online} viewable />
          <div className="min-w-0">
            <p className="truncate font-semibold leading-tight">{info?.displayName}</p>
            <p aria-live="polite" className={`min-h-4 truncate text-xs ${typing ? "text-primary" : online ? "text-online" : "text-muted-foreground"}`}>{status}</p>
          </div>
        </div>
        <button aria-label="Video call" onClick={() => toast("Video calls coming soon")} className="rounded-full p-2.5 hover:bg-secondary"><Video className="h-5 w-5" /></button>
        <button aria-label="Voice call" onClick={() => toast("Voice calls coming soon")} className="rounded-full p-2.5 hover:bg-secondary"><Phone className="h-5 w-5" /></button>
        <ThreadMenu me={me} cid={convo.id} otherId={otherId} name={info?.displayName} onChanged={() => {}} />
      </div>
      <div className={`${wallpaperClass(wall)} flex-1 space-y-1 overflow-y-auto px-3 py-3`}>
        <p className="mx-auto mb-2 w-fit max-w-[85%] rounded-lg bg-chat-header px-3 py-1.5 text-center text-[11px] text-gold">🔒 Only you and this person can see these messages and files.</p>
        {shown.map((m) => <Bubble key={m.id} m={m} mine={m.senderId === me} size={size} otherReadAt={convo.readAt?.[otherId]} options={() => setSelectedMessage(m)} retry={() => retryMessage(me, m.id)} />)}
        {typing && !isBlocked && <div className="w-16 rounded-lg rounded-tl-none bg-bubble-them px-3 py-2 text-center text-muted-foreground">•••</div>}
        <div ref={bottom} />
      </div>
      {isBlocked ? (
        <button onClick={() => setBlocked(blocked.filter((b) => b !== otherId))} className="flex items-center justify-center gap-2 bg-chat-header py-4 text-sm text-muted-foreground"><Ban className="h-4 w-4" />You blocked this contact. Tap to unblock.</button>
      ) : <>{reply && <div className="flex items-center gap-2 border-l-2 border-primary bg-chat-header px-3 py-2"><p className="min-w-0 flex-1 truncate text-xs">Replying to: {reply.text || "Attachment"}</p><Button variant="ghost" size="icon" aria-label="Cancel reply" onClick={() => setReply(null)}><X /></Button></div>}<ChatComposer key={convo.id} cid={convo.id} me={me} onSend={async (p) => { await sendMessage(convo, me, { ...p, ...(reply ? { text: `↪ ${reply.text || "Attachment"}\n${p.text ?? ""}` } : {}) }); setReply(null); }} onType={onType} /></>}
      <MessageActions message={selectedMessage} me={me} cid={convo.id} close={() => setSelectedMessage(null)} reply={setReply} />
    </>
  );
}

function Bubble({ m, mine, size, otherReadAt, options, retry }: { m: Message; mine: boolean; size: string; otherReadAt?: string | null | undefined; options: () => void; retry: () => void }) {
  const press = useLongPress(options);
  const [starred] = usePref<string[]>("starred", []);
  const read = mine && !!otherReadAt && tsMillis(otherReadAt) >= tsMillis(m.createdAt);
  const [playing, setPlaying] = useState(false);
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div {...press} className={`max-w-[80%] overflow-hidden rounded-lg shadow-sm ${mine ? "rounded-tr-none bg-bubble-me text-foreground" : "rounded-tl-none bg-bubble-them text-foreground"}`}>
        {m.videoShareId && (
          <div className="relative aspect-[9/16] w-48 bg-card">
            {playing ? (
              <VideoPlayer src={playlistUrl(m.videoShareId)} active muted={false} onTap={() => setPlaying(false)} />
            ) : (
              <button onClick={() => setPlaying(true)} className="h-full w-full">
                <img src={thumbUrl(m.videoShareId, 300)} alt="Shared video" className="h-full w-full object-cover" />
                <Play className="absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2 fill-foreground" />
              </button>
            )}
            {m.videoRowId && (
              <Link to="/video/$id" params={{ id: m.videoRowId }} className="absolute bottom-1 left-1 rounded bg-overlay px-2 py-0.5 text-[10px] text-foreground">Open on Fun Side</Link>
            )}
          </div>
        )}
        <MediaContent imageUrl={m.imageUrl} audioUrl={m.audioUrl} fileUrl={m.fileUrl} fileName={m.fileName} />
        {m.text && <p className={`chat-message-text whitespace-pre-wrap break-words px-2.5 pt-1.5 ${textSizeClass(size)}`}>{m.text}</p>}
        <p className={`flex items-center justify-end gap-1 px-2 pb-1 text-[11px] text-chat-meta`}>
          {starred.includes(m.id) && <Star className="h-3 w-3 fill-gold text-gold" />}
          {formatChatTime(m.createdAt)}
          {mine && (m.delivery ? <Clock aria-label="Waiting to send" className="h-3 w-3" /> : read ? <CheckCheck className="h-4 w-4 text-tick-read" /> : <Check className="h-4 w-4" />)}
          <Button variant="ghost" size="icon" aria-label="Message options" onClick={options} className="h-5 w-5 p-0 [&_svg]:size-3"><MoreVertical /></Button>
        </p>
        {m.delivery === "failed" && <Button variant="ghost" onClick={retry} className="h-auto w-full whitespace-normal text-xs text-destructive">Couldn't send · Tap to retry</Button>}
      </div>
    </div>
  );
}
