import { useEffect, useState } from "react";
import { AndroidDownload } from "./AndroidDownload";
import { Link, useNavigate } from "@tanstack/react-router";
import { Settings, LogOut, UploadCloud, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { defaultFunPosts, readFunPosts, type FunPostDefaults } from "@/lib/profile-side";
import { supabase } from "@/integrations/supabase/client";

export function FunSettings({ me, editProfile }: { me: string; editProfile: () => void }) {
  const [open, setOpen] = useState(false);
  const [defaults, setDefaults] = useState<FunPostDefaults>(defaultFunPosts);
  const navigate = useNavigate();
  useEffect(() => { if (open) setDefaults(readFunPosts(me)); }, [open, me]);
  return <><Button variant="secondary" size="icon" aria-label="Fun settings" onClick={() => setOpen(true)} className="rounded-full bg-overlay"><Settings /></Button>
    <Sheet open={open} onOpenChange={setOpen}><SheetContent className="w-full overflow-y-auto sm:max-w-md"><SheetHeader><SheetTitle>Fun settings</SheetTitle></SheetHeader>
      <div className="mt-6 space-y-6">
        <Button variant="secondary" className="w-full justify-start" onClick={() => { setOpen(false); editProfile(); }}>Edit Fun photo, name & bio</Button>
        <section className="space-y-4"><h3 className="text-xs font-semibold uppercase text-primary">New post defaults</h3>
          <label className="flex items-center justify-between gap-3 text-sm">Who can view<select aria-label="Default post visibility" value={defaults.visibility} onChange={(e) => setDefaults({ ...defaults, visibility: e.target.value === "private" ? "private" : e.target.value === "friends" ? "friends" : "public" })} className="rounded-md bg-secondary px-3 py-2"><option value="public">Everyone</option><option value="friends">Friends</option><option value="private">Private</option></select></label>
          <div className="flex items-center justify-between gap-3 text-sm">Allow comments<Switch aria-label="Allow comments by default" checked={defaults.comments} onCheckedChange={(comments) => setDefaults({ ...defaults, comments })} /></div>
          <div className="flex items-center justify-between gap-3 text-sm">Allow duet<Switch aria-label="Allow duet by default" checked={defaults.duet} onCheckedChange={(duet) => setDefaults({ ...defaults, duet })} /></div>
          <Button className="w-full" onClick={() => { try { localStorage.setItem(`funtok:fun:${me}:post-defaults`, JSON.stringify(defaults)); toast.success("Fun post defaults saved"); } catch { toast.error("Couldn't save settings on this phone."); } }}>Save Fun defaults</Button>
        </section>
        <section className="flex flex-col gap-2"><Button asChild variant="ghost" className="justify-start"><Link to="/upload"><UploadCloud />Create a Fun post</Link></Button><Button asChild variant="ghost" className="justify-start"><Link to="/market"><ShoppingBag />My marketplace</Link></Button></section>
        <Button variant="ghost" className="w-full justify-start text-destructive" onClick={async () => { await supabase.auth.signOut(); setOpen(false); void navigate({ to: "/" }); }}><LogOut />Log out of Streamy</Button>
        <AndroidDownload />
      </div>
    </SheetContent></Sheet>
  </>;
}