import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Archive, BellOff, Copy, Forward, Share2, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { usePref } from "./ChatMenus";
import { sendMessage, type Conversation, type Message } from "@/lib/chat";
import { hideMessage, outbox, readChatCache, removeQueued } from "@/lib/chat-offline";
import { useConversations } from "@/hooks/use-auth";

async function shareText(text: string) {
  try {
    if (navigator.share) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); toast.success("Copied to clipboard"); }
  } catch (error) { if (!(error instanceof DOMException && error.name === "AbortError")) toast.error("Couldn't share. Try copying instead."); }
}

export function ConversationActions({ convo, me, close }: { convo: Conversation | null; me: string; close: () => void }) {
  const [archived, setArchived] = usePref<string[]>("archived", []);
  const [muted, setMuted] = usePref<string[]>("muted", []);
  const [deleted, setDeleted] = usePref<Record<string, string>>("deletedAt", {});
  const [cleared, setCleared] = usePref<Record<string, string>>("clearedAt", {});
  const other = convo?.participants.find((id) => id !== me) ?? "";
  const name = convo?.participantInfo[other]?.displayName ?? "Chat";
  return <Sheet open={!!convo} onOpenChange={(value) => { if (!value) close(); }}><SheetContent side="bottom" className="mx-auto max-w-lg"><SheetHeader><SheetTitle>{name}</SheetTitle></SheetHeader><div className="mt-4 flex flex-col gap-2">
    <Button variant="ghost" className="justify-start" onClick={() => { if (!convo) return; setArchived(archived.includes(convo.id) ? archived.filter((id) => id !== convo.id) : [...archived, convo.id]); close(); }}><Archive />{convo && archived.includes(convo.id) ? "Unarchive" : "Archive chat"}</Button>
    <Button variant="ghost" className="justify-start" onClick={() => { setMuted(muted.includes(other) ? muted.filter((id) => id !== other) : [...muted, other]); close(); }}><BellOff />{muted.includes(other) ? "Unmute" : "Mute notifications"}</Button>
    <Button variant="ghost" className="justify-start" onClick={() => void shareText(`${name} on Streamy: ${window.location.origin}/profile/${other}`)}><Share2 />Share contact</Button>
    <Button variant="ghost" className="justify-start" onClick={() => { if (!convo) return; const messages = readChatCache<Message[]>(me, `messages:${convo.id}`, []); const text = messages.map((m) => `${m.createdAt ?? ""} ${m.senderId === me ? "You" : name}: ${m.text || "[Attachment]"}`).join("\n"); if (!text) { toast("Open this chat online first to save its messages."); return; } const url = URL.createObjectURL(new Blob([text], { type: "text/plain" })); const a = document.createElement("a"); a.href = url; a.download = "Streamy-chat.txt"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }}><Forward />Export saved chat</Button>
    <Button variant="ghost" className="justify-start text-destructive" onClick={() => { if (!convo || !confirm("Delete this chat from this phone? Waiting messages will be cancelled. This does not delete the other person's copy.")) return; const at = new Date().toISOString(); setDeleted({ ...deleted, [convo.id]: at }); setCleared({ ...cleared, [convo.id]: at }); for (const m of outbox(me)) if (m.conversationId === convo.id) removeQueued(me, m.id); close(); }}><Trash2 />Delete chat from this phone</Button>
  </div></SheetContent></Sheet>;
}

export function MessageActions({ message, me, cid, close, reply }: { message: Message | null; me: string; cid: string; close: () => void; reply: (message: Message) => void }) {
  const [starred, setStarred] = usePref<string[]>("starred", []);
  const [forwarding, setForwarding] = useState(false);
  const { conversations } = useConversations(me);
  const forward = async (convo: Conversation) => {
    if (!message) return;
    try { await sendMessage(convo, me, { ...(message.text ? { text: message.text } : {}), ...(message.videoShareId ? { videoShareId: message.videoShareId } : {}), ...(message.videoRowId ? { videoRowId: message.videoRowId } : {}), ...(message.imageUrl ? { imageUrl: message.imageUrl } : {}), ...(message.audioUrl ? { audioUrl: message.audioUrl } : {}), ...(message.fileUrl ? { fileUrl: message.fileUrl } : {}), ...(message.fileName ? { fileName: message.fileName } : {}) }); toast.success("Message forwarded"); setForwarding(false); close(); }
    catch { toast.error("Couldn't forward this message."); }
  };
  return <Sheet open={!!message} onOpenChange={(value) => { if (!value) { setForwarding(false); close(); } }}><SheetContent side="bottom" className="mx-auto max-h-[80dvh] max-w-lg overflow-y-auto"><SheetHeader><SheetTitle>{forwarding ? "Forward to" : "Message options"}</SheetTitle></SheetHeader><div className="mt-4 flex flex-col gap-2">
    {forwarding ? conversations.map((c) => { const id = c.participants.find((id) => id !== me) ?? ""; return <Button key={c.id} variant="secondary" className="justify-start" onClick={() => void forward(c)}>{c.participantInfo[id]?.displayName ?? "Chat"}</Button>; }) : <>
      <Button variant="ghost" className="justify-start" onClick={() => { if (message) reply(message); close(); }}><Forward />Reply</Button>
      <Button variant="ghost" className="justify-start" disabled={!message?.text} onClick={async () => { try { await navigator.clipboard.writeText(message?.text ?? ""); toast.success("Message copied"); close(); } catch { toast.error("Couldn't copy this message."); } }}><Copy />Copy text</Button>
      <Button variant="ghost" className="justify-start" onClick={() => void shareText(message?.text || "Shared a message on Streamy")}><Share2 />Share</Button>
      <Button variant="ghost" className="justify-start" disabled={!!message?.delivery} onClick={() => setForwarding(true)}><Forward />Forward</Button>
      <Button variant="ghost" className="justify-start" onClick={() => { if (!message) return; setStarred(starred.includes(message.id) ? starred.filter((id) => id !== message.id) : [...starred, message.id]); close(); }}><Star />{message && starred.includes(message.id) ? "Unstar" : "Star message"}</Button>
      <Button variant="ghost" className="justify-start text-destructive" onClick={() => { if (!message || !confirm("Delete this message for you on this phone?")) return; hideMessage(me, cid, message.id); close(); }}><Trash2 />{message?.delivery ? "Cancel waiting message" : "Delete for me"}</Button>
    </>}
  </div></SheetContent></Sheet>;
}