import { useState, useEffect, useRef } from "react";
import { LayoutDashboard, FileText, CheckCircle, Upload, StickyNote, User, Camera } from "lucide-react";
import DashboardLayout from "@/components/DashboardLayout";
import StatCard from "@/components/StatCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";

const navItems = [
  { label: "Assigned Cases", href: "/investigator", icon: LayoutDashboard },
  { label: "Ongoing", href: "/investigator/ongoing", icon: FileText },
  { label: "Completed", href: "/investigator/completed", icon: CheckCircle },
  { label: "Evidence Upload", href: "/investigator/evidence", icon: Upload },
  { label: "Notes", href: "/investigator/notes", icon: StickyNote },
  { label: "Profile", href: "/investigator/profile", icon: User },
];

const statusColors: Record<string, string> = {
  "Under Investigation": "bg-warning/10 text-warning border-warning/20",
  Approved: "bg-info/10 text-info border-info/20",
  Resolved: "bg-success/10 text-success border-success/20",
};

const InvestigatorDashboard = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const currentPath = location.pathname;
  const { toast } = useToast();
  const { user, profile, refreshProfile, loading: authLoading } = useAuth();

  const [cases, setCases] = useState<any[]>([]);
  const [notes, setNotes] = useState<any[]>([]);
  const [evidence, setEvidence] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Forms
  const [noteText, setNoteText] = useState("");
  const [noteCase, setNoteCase] = useState("");
  const [evidenceCase, setEvidenceCase] = useState("");
  const [evidenceDesc, setEvidenceDesc] = useState("");

  // Profile
  const [profileName, setProfileName] = useState("");
  const [profileEmail, setProfileEmail] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileAddress, setProfileAddress] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const evidenceFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (!authLoading && !user) navigate("/login"); }, [user, authLoading]);

  useEffect(() => {
    if (profile) {
      setProfileName(profile.full_name || "");
      setProfileEmail(profile.email || "");
      setProfilePhone(profile.phone || "");
      setProfileAddress(profile.address || "");
      setAvatarUrl(profile.avatar_url || "");
    }
  }, [profile]);

  const fetchData = async () => {
    if (!user) return;
    const [casesRes, notesRes, evRes] = await Promise.all([
      supabase.from("reports").select("*").eq("assigned_investigator_id", user.id).order("created_at", { ascending: false }),
      supabase.from("case_notes").select("*").eq("author_id", user.id).order("created_at", { ascending: false }),
      supabase.from("evidence").select("*").eq("uploaded_by", user.id).order("created_at", { ascending: false }),
    ]);
    setCases(casesRes.data || []);
    setNotes(notesRes.data || []);
    setEvidence(evRes.data || []);
    setLoading(false);
  };

  useEffect(() => { if (user) fetchData(); }, [user]);

  const getView = () => {
    if (currentPath === "/investigator/ongoing") return "ongoing";
    if (currentPath === "/investigator/completed") return "completed";
    if (currentPath === "/investigator/evidence") return "evidence";
    if (currentPath === "/investigator/notes") return "notes";
    if (currentPath === "/investigator/profile") return "profile";
    return "dashboard";
  };
  const view = getView();

  const ongoingCases = cases.filter(c => c.status !== "Resolved");
  const completedCases = cases.filter(c => c.status === "Resolved");

  const handleUpdateStatus = async (caseId: string, newStatus: string) => {
    const { error } = await supabase.from("reports").update({ status: newStatus }).eq("id", caseId);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Status Updated", description: `Case status changed to ${newStatus}.` });
    fetchData();
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteCase || !noteText.trim()) { toast({ title: "Validation Error", description: "Select a case and enter note.", variant: "destructive" }); return; }
    if (!user) return;
    const { error } = await supabase.from("case_notes").insert({ report_id: noteCase, author_id: user.id, content: noteText });
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    setNoteText(""); setNoteCase("");
    toast({ title: "Note Added", description: "Note saved successfully." });
    fetchData();
  };

  const handleEvidenceUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evidenceCase || !user) { toast({ title: "Validation Error", description: "Select a case.", variant: "destructive" }); return; }
    const file = evidenceFileRef.current?.files?.[0];
    if (!file) { toast({ title: "Error", description: "Please select a file.", variant: "destructive" }); return; }

    const path = `${user.id}/${evidenceCase}/${Date.now()}_${file.name}`;
    const { error: uploadError } = await supabase.storage.from("evidence").upload(path, file);
    if (uploadError) { toast({ title: "Upload Error", description: uploadError.message, variant: "destructive" }); return; }

    const { error } = await supabase.from("evidence").insert({
      report_id: evidenceCase,
      uploaded_by: user.id,
      file_name: file.name,
      file_url: path,
      file_type: file.type,
      description: evidenceDesc,
    });
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    setEvidenceCase(""); setEvidenceDesc("");
    if (evidenceFileRef.current) evidenceFileRef.current.value = "";
    toast({ title: "Evidence Uploaded", description: "Evidence saved and linked to case." });
    fetchData();
  };

  const handleSaveProfile = async () => {
    if (!profileName.trim() || !user) return;
    const { error } = await supabase.from("profiles").update({
      full_name: profileName, email: profileEmail, phone: profilePhone, address: profileAddress,
    }).eq("user_id", user.id);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Profile Updated", description: "Profile saved." });
    await refreshProfile();
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    if (!["image/jpeg", "image/png"].includes(file.type)) { toast({ title: "Invalid File", description: "Only JPG/PNG allowed.", variant: "destructive" }); return; }
    const path = `${user.id}/avatar.${file.name.split(".").pop()}`;
    const { error } = await supabase.storage.from("avatars").upload(path, file, { upsert: true });
    if (error) { toast({ title: "Upload Error", description: error.message, variant: "destructive" }); return; }
    const { data: { publicUrl } } = supabase.storage.from("avatars").getPublicUrl(path);
    await supabase.from("profiles").update({ avatar_url: publicUrl }).eq("user_id", user.id);
    setAvatarUrl(publicUrl);
    await refreshProfile();
    toast({ title: "Avatar Updated" });
  };

  const CaseCard = ({ c, showStatusUpdate }: { c: any; showStatusUpdate?: boolean }) => (
    <div className="bg-card rounded-lg card-shadow p-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-2">
        <div>
          <div className="flex items-center gap-3">
            <h3 className="font-display font-semibold text-foreground">{c.crime_id}</h3>
            <Badge variant="outline" className={statusColors[c.status] || "bg-muted text-muted-foreground"}>{c.status}</Badge>
            <Badge variant="outline" className={c.priority === "High" ? "bg-accent/10 text-accent border-accent/20" : "bg-muted text-muted-foreground"}>{c.priority}</Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-1">{c.crime_type} • {c.location} • {new Date(c.created_at).toLocaleDateString()}</p>
          {c.description && <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{c.description}</p>}
        </div>
        {showStatusUpdate && c.status !== "Resolved" && (
          <Select onValueChange={(val) => handleUpdateStatus(c.id, val)}>
            <SelectTrigger className="w-48"><SelectValue placeholder="Update Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="Under Investigation">Under Investigation</SelectItem>
              <SelectItem value="Resolved">Resolved</SelectItem>
            </SelectContent>
          </Select>
        )}
      </div>
    </div>
  );

  if (loading) return <DashboardLayout role="investigator" navItems={navItems}><p className="text-muted-foreground">Loading...</p></DashboardLayout>;

  if (view === "ongoing") {
    return (
      <DashboardLayout role="investigator" navItems={navItems}>
        <h1 className="text-2xl font-display font-bold mb-6 text-foreground">Ongoing Cases</h1>
        <div className="space-y-4">
          {ongoingCases.length > 0 ? ongoingCases.map(c => <CaseCard key={c.id} c={c} showStatusUpdate />) : <p className="text-center text-muted-foreground p-8">No ongoing cases.</p>}
        </div>
      </DashboardLayout>
    );
  }

  if (view === "completed") {
    return (
      <DashboardLayout role="investigator" navItems={navItems}>
        <h1 className="text-2xl font-display font-bold mb-6 text-foreground">Completed Cases</h1>
        <div className="space-y-4">
          {completedCases.length > 0 ? completedCases.map(c => <CaseCard key={c.id} c={c} />) : <p className="text-center text-muted-foreground p-8">No completed cases yet.</p>}
        </div>
      </DashboardLayout>
    );
  }

  if (view === "evidence") {
    return (
      <DashboardLayout role="investigator" navItems={navItems}>
        <h1 className="text-2xl font-display font-bold mb-6 text-foreground">Evidence Upload</h1>
        <form onSubmit={handleEvidenceUpload} className="max-w-2xl bg-card rounded-lg p-6 card-shadow space-y-4 mb-8">
          <h3 className="font-display font-semibold text-foreground">Upload New Evidence</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Case *</Label>
              <Select value={evidenceCase} onValueChange={setEvidenceCase}>
                <SelectTrigger><SelectValue placeholder="Select case" /></SelectTrigger>
                <SelectContent>{cases.map(c => <SelectItem key={c.id} value={c.id}>{c.crime_id}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>File *</Label>
              <Input ref={evidenceFileRef} type="file" accept="image/*,video/*,.pdf,.doc,.docx" />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Description</Label>
            <Input value={evidenceDesc} onChange={e => setEvidenceDesc(e.target.value)} placeholder="Brief description of evidence" />
          </div>
          <Button type="submit" className="bg-accent text-accent-foreground hover:bg-accent/80">Upload Evidence</Button>
        </form>
        <div className="bg-card rounded-lg card-shadow overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border">
              {["File", "Type", "Case", "Date"].map(h => <th key={h} className="text-left p-4 font-medium text-muted-foreground">{h}</th>)}
            </tr></thead>
            <tbody>
              {evidence.map(ev => (
                <tr key={ev.id} className="border-b border-border last:border-0 hover:bg-muted/50 transition-colors">
                  <td className="p-4 font-medium text-foreground">{ev.file_name}</td>
                  <td className="p-4"><Badge variant="outline">{ev.file_type || "File"}</Badge></td>
                  <td className="p-4 text-muted-foreground">{ev.report_id?.slice(0, 8)}</td>
                  <td className="p-4 text-muted-foreground">{new Date(ev.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
              {evidence.length === 0 && <tr><td colSpan={4} className="p-8 text-center text-muted-foreground">No evidence uploaded</td></tr>}
            </tbody>
          </table>
        </div>
      </DashboardLayout>
    );
  }

  if (view === "notes") {
    return (
      <DashboardLayout role="investigator" navItems={navItems}>
        <h1 className="text-2xl font-display font-bold mb-6 text-foreground">Investigation Notes</h1>
        <form onSubmit={handleAddNote} className="max-w-2xl bg-card rounded-lg p-6 card-shadow space-y-4 mb-8">
          <h3 className="font-display font-semibold text-foreground">Add New Note</h3>
          <div className="space-y-2">
            <Label>Case *</Label>
            <Select value={noteCase} onValueChange={setNoteCase}>
              <SelectTrigger><SelectValue placeholder="Select case" /></SelectTrigger>
              <SelectContent>{cases.map(c => <SelectItem key={c.id} value={c.id}>{c.crime_id}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Note *</Label>
            <Textarea placeholder="Write your investigation note..." rows={3} value={noteText} onChange={e => setNoteText(e.target.value)} />
          </div>
          <Button type="submit" className="bg-accent text-accent-foreground hover:bg-accent/80">Add Note</Button>
        </form>
        <div className="space-y-4">
          {notes.map(n => (
            <div key={n.id} className="bg-card rounded-lg p-5 card-shadow border-l-4 border-info">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs text-muted-foreground">{new Date(n.created_at).toLocaleString()}</span>
              </div>
              <p className="text-sm text-foreground">{n.content}</p>
            </div>
          ))}
          {notes.length === 0 && <p className="text-center text-muted-foreground p-8">No notes yet.</p>}
        </div>
      </DashboardLayout>
    );
  }

  if (view === "profile") {
    return (
      <DashboardLayout role="investigator" navItems={navItems}>
        <h1 className="text-2xl font-display font-bold mb-6 text-foreground">My Profile</h1>
        <div className="max-w-2xl bg-card rounded-lg p-6 card-shadow space-y-4">
          <div className="flex items-center gap-4 mb-6">
            <div className="relative group cursor-pointer" onClick={() => fileInputRef.current?.click()}>
              {avatarUrl ? (
                <img src={avatarUrl} alt="Avatar" className="w-16 h-16 rounded-full object-cover" />
              ) : (
                <div className="w-16 h-16 rounded-full bg-accent/10 flex items-center justify-center"><User className="h-8 w-8 text-accent" /></div>
              )}
              <div className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"><Camera className="h-5 w-5 text-white" /></div>
              <input ref={fileInputRef} type="file" accept="image/jpeg,image/png" className="hidden" onChange={handleAvatarUpload} />
            </div>
            <div>
              <h3 className="text-lg font-display font-semibold text-foreground">{profileName || "Your Name"}</h3>
              <p className="text-sm text-muted-foreground">Investigator</p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2"><Label>Full Name *</Label><Input value={profileName} onChange={e => setProfileName(e.target.value)} /></div>
            <div className="space-y-2"><Label>Email *</Label><Input value={profileEmail} onChange={e => setProfileEmail(e.target.value)} /></div>
            <div className="space-y-2"><Label>Phone</Label><Input value={profilePhone} onChange={e => setProfilePhone(e.target.value)} /></div>
            <div className="space-y-2"><Label>Address</Label><Input value={profileAddress} onChange={e => setProfileAddress(e.target.value)} /></div>
          </div>
          <Button onClick={handleSaveProfile} className="bg-accent text-accent-foreground hover:bg-accent/80 mt-4">Save Changes</Button>
        </div>
      </DashboardLayout>
    );
  }

  // Dashboard
  return (
    <DashboardLayout role="investigator" navItems={navItems}>
      <h1 className="text-2xl font-display font-bold mb-6 text-foreground">Investigator Dashboard</h1>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mb-8">
        <StatCard icon={FileText} value={String(cases.length)} label="Assigned Cases" />
        <StatCard icon={FileText} value={String(ongoingCases.length)} label="Ongoing" variant="warning" />
        <StatCard icon={CheckCircle} value={String(completedCases.length)} label="Completed" variant="success" />
      </div>
      <div className="space-y-4">
        {cases.map(c => <CaseCard key={c.id} c={c} showStatusUpdate />)}
        {cases.length === 0 && <p className="text-center text-muted-foreground p-8">No cases assigned yet.</p>}
      </div>
    </DashboardLayout>
  );
};

export default InvestigatorDashboard;
