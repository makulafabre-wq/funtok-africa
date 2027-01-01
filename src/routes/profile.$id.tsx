import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { thumbUrl, formatCount } from "@/lib/bunny";
import { Avatar } from "@/components/funtok/Avatar";
import { BottomNav } from "@/components/funtok/BottomNav";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { useFollow } from "@/hooks/use-follow";
import { UserPlus, UserCheck, Edit3, MessageCircle, Share2, Sparkles, ShoppingBag, Video as VideoIcon, CheckCircle2 } from "lucide-react";
import { ProfilePhotoButton } from "@/components/funtok/ProfilePhotoButton";
import { BannerAd } from "@/components/funtok/Ads";
import { CometLoader } from "@/components/funtok/CometLoader";
import { uploadProfilePhoto } from "@/lib/profile-photo";
import { toast } from "sonner";
import { FunSettings } from "@/components/funtok/FunSettings";

export const Route = createFileRoute("/profile/$id")({
  head: () => ({
    meta: [
      { title: "Creator profile — Streamy" },
      { name: "description", content: "Watch this creator's videos on Streamy." },
      { property: "og:title", content: "Creator profile — Streamy" },
      { property: "og:description", content: "Watch this creator's videos on Streamy." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Profile,
});

function Profile() {
  const { id } = Route.useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const follow = useFollow(id, user?.id);
  const ownProfile = user?.id === id;

  const [activeTab, setActiveTab] = useState<"videos" | "market">("videos");
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [bioText, setBioText] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const { data: p, isPending, error: profileError, refetch } = useQuery({
    queryKey: ["profile", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const { data: vids } = useQuery({
    queryKey: ["user-videos", id],
    queryFn: async () => (await supabase.from("videos").select("id, bunny_video_id, views_count").eq("user_id", id).order("created_at", { ascending: false })).data ?? [],
  });

  const { data: marketItems } = useQuery({
    queryKey: ["user-market", id],
    queryFn: async () => (await supabase.from("market_listings").select("*").eq("seller_id", id).order("created_at", { ascending: false })).data ?? [],
  });

  const openEditor = () => {
    setDisplayName(p?.display_name || p?.username || "");
    setBioText(p?.bio || "");
    setPhoto(null);
    setEditing(true);
  };

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    try {
      const avatar = photo ? await uploadProfilePhoto(user.id, photo) : null;
      const { error } = await supabase.from("profiles").update({
        ...(avatar ? { avatar_url: avatar } : {}),
        display_name: displayName.trim().slice(0, 50) || null,
        bio: bioText.trim().slice(0, 160) || null,
      }).eq("id", user.id);

      if (error) throw error;
      toast.success("Profile updated!");
      setEditing(false);
      await qc.invalidateQueries({ queryKey: ["profile", id] });
      await qc.invalidateQueries({ queryKey: ["feed"] });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setSaving(false);
    }
  };

  const shareProfile = () => {
    if (navigator.share) {
      navigator.share({ title: p?.display_name || p?.username || "Streamy creator", url: window.location.href }).catch(() => {});
    } else {
      navigator.clipboard.writeText(window.location.href);
      toast.success("Profile link copied!");
    }
  };

  if (isPending) return <div className="flex min-h-[100dvh] items-center justify-center"><CometLoader label="Loading profile" /></div>;
  if (profileError || !p) return <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4"><p>{profileError ? "Couldn't load this profile." : "Profile not found."}</p><Button onClick={() => void refetch()}>Try again</Button><Button asChild variant="secondary"><Link to="/">Back to Fun</Link></Button><BottomNav /></div>;
  return (
    <div className="flex min-h-[100dvh] flex-col bg-background pb-20 text-foreground">
      {/* Cover Banner */}
      <div className="relative h-44 w-full bg-gradient-to-r from-purple-900 via-indigo-950 to-pink-900">
        <div className="absolute inset-0 bg-black/20" />
        <div className="absolute right-4 top-4 flex gap-2">
          {ownProfile && user && <FunSettings me={user.id} editProfile={openEditor} />}
          <button onClick={shareProfile} className="rounded-full bg-black/50 p-2.5 backdrop-blur-md hover:bg-black/70">
            <Share2 className="h-4 w-4 text-white" />
          </button>
        </div>
      </div>

      {/* Identity & Stats */}
      <div className="relative -mt-14 px-4">
        <div className="flex items-end justify-between">
          <div className="relative">
            <div className="rounded-full ring-4 ring-background">
              <Avatar url={p?.avatar_url} name={p?.username} size={96} viewable />
            </div>
            {ownProfile && user && <ProfilePhotoButton userId={user.id} />}
          </div>

          <div className="mb-2 flex gap-2">
            {ownProfile ? (
              <Button onClick={openEditor} size="sm" variant="outline" className="gap-1.5 rounded-full border-primary/40 px-4">
                <Edit3 className="h-4 w-4" /> Edit Profile
              </Button>
            ) : (
              <>
                <Button onClick={follow.toggle} disabled={follow.pending} size="sm" variant={follow.following ? "secondary" : "default"} className="rounded-full px-5">
                  {follow.following ? <UserCheck className="mr-1 h-4 w-4" /> : <UserPlus className="mr-1 h-4 w-4" />}
                  {follow.following ? "Following" : "Follow"}
                </Button>
                <Button onClick={() => navigate({ to: "/chat", search: { user: id } })} size="sm" variant="secondary" className="rounded-full px-3">
                  <MessageCircle className="h-4 w-4" />
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Display Name, Handle & Status */}
        <div className="mt-3">
          <div className="flex items-center gap-1.5">
            <h1 className="text-xl font-bold">{p?.display_name || p?.username}</h1>
            <CheckCircle2 className="h-4 w-4 fill-primary text-background" />
          </div>
          <p className="text-xs text-muted-foreground">@{p?.username}</p>

          {p?.bio && (
            <p className="mt-2 text-sm leading-relaxed">{p.bio}</p>
          )}

          <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400">
            <Sparkles className="h-3 w-3" />
            <span>Active on Streamy</span>
          </div>
        </div>

        {/* Follower Stats */}
        <div className="mt-4 flex gap-6 border-y border-border/50 py-3 text-center text-sm">
          <div><b className="text-base font-bold">{formatCount(p?.following_count ?? 0)}</b><p className="text-xs text-muted-foreground">Following</p></div>
          <div><b className="text-base font-bold">{formatCount(p?.followers_count ?? 0)}</b><p className="text-xs text-muted-foreground">Followers</p></div>
          <div><b className="text-base font-bold">{formatCount(p?.likes_count ?? 0)}</b><p className="text-xs text-muted-foreground">Likes</p></div>
        </div>

        {/* Content Tabs */}
        <div className="mt-2 flex border-b border-border/50">
          <button onClick={() => setActiveTab("videos")} className={`flex flex-1 items-center justify-center gap-2 py-3 text-sm font-semibold transition-colors ${activeTab === "videos" ? "border-b-2 border-primary text-primary" : "text-muted-foreground"}`}>
            <VideoIcon className="h-4 w-4" /> Videos ({vids?.length ?? 0})
          </button>
          <button onClick={() => setActiveTab("market")} className={`flex flex-1 items-center justify-center gap-2 py-3 text-sm font-semibold transition-colors ${activeTab === "market" ? "border-b-2 border-primary text-primary" : "text-muted-foreground"}`}>
            <ShoppingBag className="h-4 w-4" /> Market ({marketItems?.length ?? 0})
          </button>
        </div>

        {/* Grid Content */}
        {activeTab === "videos" ? (
          <div className="mt-1 grid grid-cols-3 gap-0.5">
            {vids?.map((v) => (
              <Link key={v.id} to="/video/$id" params={{ id: v.id }} className="relative aspect-[9/16] bg-card">
                <img src={thumbUrl(v.bunny_video_id)} alt="" className="h-full w-full object-cover" />
                <span className="absolute bottom-1 left-1.5 text-[11px] font-semibold text-white drop-shadow">▶ {formatCount(v.views_count ?? 0)}</span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="mt-3 space-y-2">
            {marketItems?.length ? marketItems.map((item) => (
              <div key={item.id} className="flex items-center gap-3 rounded-xl bg-card p-3">
                <div className="flex-1 min-w-0">
                  <p className="font-semibold truncate">{item.title}</p>
                  <p className="text-xs text-primary font-bold">{item.price ? `${item.currency || 'UGX'} ${item.price.toLocaleString()}` : 'Contact for price'}</p>
                </div>
              </div>
            )) : (
              <p className="py-8 text-center text-xs text-muted-foreground">No listings yet</p>
            )}
          </div>
        )}
      </div>

      {/* Edit Profile Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-card p-5 space-y-3">
            <h3 className="font-bold text-lg">Edit Profile</h3>
            <label className="block text-sm">Profile picture
              <input aria-label="Profile picture" type="file" accept="image/jpeg,image/png,image/webp" disabled={saving} onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} className="mt-2 block w-full text-xs" />
            </label>
            <div>
              <label className="text-xs text-muted-foreground">Display Name</label>
              <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Your visible name" className="w-full mt-1 rounded-lg bg-secondary px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-primary" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Bio / Status</label>
              <textarea value={bioText} onChange={(e) => setBioText(e.target.value)} rows={3} placeholder="Tell people about yourself" className="w-full mt-1 rounded-lg bg-secondary px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-primary resize-none" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
              <Button onClick={handleSave} disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
            </div>
          </div>
        </div>
      )}

      <BannerAd />
      <BottomNav />
    </div>
  );
}
