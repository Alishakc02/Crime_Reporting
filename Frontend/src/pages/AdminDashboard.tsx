import { useState, useEffect } from "react";
import { LayoutDashboard, CheckCircle, FileText, Users, Shield, BarChart3, Settings, AlertTriangle, Mail, MessageSquare } from "lucide-react";
import DashboardLayout from "@/components/DashboardLayout";
import StatCard from "@/components/StatCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";

const navItems = [
  { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
  { label: "Verify Reports", href: "/admin/verify", icon: CheckCircle },
  { label: "All Crimes", href: "/admin/crimes", icon: FileText },
  { label: "Investigators", href: "/admin/investigators", icon: Users },
  { label: "Evidence Logs", href: "/admin/evidence", icon: Shield },
  { label: "Messages", href: "/admin/messages", icon: MessageSquare },
  { label: "Analytics", href: "/analytics", icon: BarChart3 },
  { label: "Settings", href: "/admin/settings", icon: Settings },
];

const statusColors: Record<string, string> = {
  Pending: "bg-warning/10 text-warning border-warning/20",
  Approved: "bg-info/10 text-info border-info/20",
  Rejected: "bg-accent/10 text-accent border-accent/20",
  Resolved: "bg-success/10 text-success border-success/20",
  "Under Investigation": "bg-info/10 text-info border-info/20",
};

const priorityColors: Record<string, string> = {
  High: "bg-accent/10 text-accent border-accent/20",
  Medium: "bg-warning/10 text-warning border-warning/20",
  Low: "bg-muted text-muted-foreground border-border",
};

const AdminDashboard = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const currentPath = location.pathname;
  const { toast } = useToast();
  const { user, loading: authLoading } = useAuth();

  const [reports, setReports] = useState<any[]>([]);
  const [investigators, setInvestigators] = useState<any[]>([]);
  const [evidence, setEvidence] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [filterStatus, setFilterStatus] = useState("");
  const [loading, setLoading] = useState(true);

  // Settings state
  const [reportDeadline, setReportDeadline] = useState("72");

  useEffect(() => {
    if (!authLoading && !user) navigate("/login");
  }, [user, authLoading]);

  const fetchAll = async () => {
    const [reportsRes, invRes, evidenceRes, msgsRes, settingsRes] = await Promise.all([
      supabase.from("reports").select("*").order("created_at", { ascending: false }),
      supabase.from("profiles").select("*, user_roles(role)"),
      supabase.from("evidence").select("*").order("created_at", { ascending: false }),
      supabase.from("messages").select("*").order("created_at", { ascending: false }),
      supabase.from("system_settings").select("*").eq("key", "report_deadline"),
    ]);
    setReports(reportsRes.data || []);
    const invProfiles = (invRes.data || []).filter((p: any) => p.user_roles?.some?.((r: any) => r.role === "investigator"));
    setInvestigators(invProfiles);
    setEvidence(evidenceRes.data || []);
    setMessages(msgsRes.data || []);
    if (settingsRes.data?.[0]) setReportDeadline(settingsRes.data[0].value);
    setLoading(false);
  };

  useEffect(() => { if (user) fetchAll(); }, [user]);

  // Realtime
  useEffect(() => {
    if (!user) return;
    const ch = supabase.channel("admin-reports")
      .on("postgres_changes", { event: "*", schema: "public", table: "reports" }, () => fetchAll())
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, () => fetchAll())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user]);

  const handleApprove = async (reportId: string) => {
    const { error } = await supabase.from("reports").update({ status: "Approved" }).eq("id", reportId);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Report Approved", description: "Report status updated." });
    fetchAll();
  };

  const handleReject = async (reportId: string) => {
    const { error } = await supabase.from("reports").update({ status: "Rejected" }).eq("id", reportId);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Report Rejected", description: "Report status updated." });
    fetchAll();
  };

  const handleAssign = async (reportId: string, investigatorUserId: string) => {
    const { error } = await supabase.from("reports").update({ assigned_investigator_id: investigatorUserId, status: "Under Investigation" }).eq("id", reportId);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Investigator Assigned", description: "Case is now under investigation." });
    fetchAll();
  };

  const handleSaveSettings = async () => {
    if (!user) return;
    const { data: existing } = await supabase.from("system_settings").select("id").eq("key", "report_deadline").single();
    if (existing) {
      await supabase.from("system_settings").update({ value: reportDeadline, updated_by: user.id }).eq("key", "report_deadline");
    } else {
      await supabase.from("system_settings").insert({ key: "report_deadline", value: reportDeadline, updated_by: user.id });
    }
    toast({ title: "Settings Saved", description: "System settings updated." });
  };

  const handleMarkRead = async (msgId: string) => {
    await supabase.from("messages").update({ is_read: true }).eq("id", msgId);
    fetchAll();
  };

  const getView = () => {
    if (currentPath === "/admin/verify") return "verify";
    if (currentPath === "/admin/crimes") return "crimes";
    if (currentPath === "/admin/investigators") return "investigators";
    if (currentPath === "/admin/evidence") return "evidence";
    if (currentPath === "/admin/messages") return "messages";
    if (currentPath === "/admin/settings") return "settings";
    return "dashboard";
  };
  const view = getView();

  const pendingReports = reports.filter(r => r.status === "Pending");
  const filteredCrimes = filterStatus ? reports.filter(r => r.status === filterStatus) : reports;
  const totalReports = reports.length;
  const resolvedReports = reports.filter(r => r.status === "Resolved").length;

  if (loading) return <DashboardLayout role="admin" navItems={navItems}><p className="text-muted-foreground">Loading...</p></DashboardLayout>;

  if (view === "verify") {
    return (
      <DashboardLayout role="admin" navItems={navItems}>
        <h1 className="text-2xl font-display font-bold mb-6 text-foreground">Verify Reports</h1>
        <div className="bg-card rounded-lg card-shadow">
          <div className="p-5 border-b border-border flex items-center justify-between">
            <h2 className="font-display font-semibold text-foreground">Pending Verification</h2>
            <Badge variant="outline" className="bg-accent/10 text-accent border-accent/20">{pendingReports.length} pending</Badge>
          </div>
          <div className="divide-y divide-border">
            {pendingReports.map(report => (
              <div key={report.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-muted/30 transition-colors">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-1">
                    <span className="font-medium text-foreground">{report.crime_id}</span>
                    <Badge variant="outline" className={priorityColors[report.priority]}>{report.priority}</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">{report.crime_type} • {report.location} • {new Date(report.created_at).toLocaleDateString()}</p>
                  {report.description && <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{report.description}</p>}
                </div>
                <div className="flex items-center gap-2">
                  {investigators.length > 0 && (
                    <Select onValueChange={(val) => handleAssign(report.id, val)}>
                      <SelectTrigger className="w-40"><SelectValue placeholder="Assign to..." /></SelectTrigger>
                      <SelectContent>
                        {investigators.map(inv => (
                          <SelectItem key={inv.user_id} value={inv.user_id}>{inv.full_name || inv.email}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <Button size="sm" className="bg-success text-success-foreground hover:bg-success/90" onClick={() => handleApprove(report.id)}>Approve</Button>
                  <Button size="sm" variant="outline" className="text-accent border-accent/30 hover:bg-accent/10" onClick={() => handleReject(report.id)}>Reject</Button>
                </div>
              </div>
            ))}
            {pendingReports.length === 0 && <p className="p-8 text-center text-muted-foreground">No pending reports</p>}
          </div>
        </div>
      </DashboardLayout>
    );
  }

  if (view === "crimes") {
    return (
      <DashboardLayout role="admin" navItems={navItems}>
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-display font-bold text-foreground">All Crimes</h1>
          <Select value={filterStatus} onValueChange={setFilterStatus}>
            <SelectTrigger className="w-48"><SelectValue placeholder="Filter by status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="Pending">Pending</SelectItem>
              <SelectItem value="Approved">Approved</SelectItem>
              <SelectItem value="Under Investigation">Under Investigation</SelectItem>
              <SelectItem value="Resolved">Resolved</SelectItem>
              <SelectItem value="Rejected">Rejected</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="bg-card rounded-lg card-shadow overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border">
              {["Case ID", "Type", "Status", "Priority", "Location", "Date"].map(h => (
                <th key={h} className="text-left p-4 font-medium text-muted-foreground">{h}</th>
              ))}
            </tr></thead>
            <tbody>
              {(filterStatus === "all" ? reports : filteredCrimes).map(c => (
                <tr key={c.id} className="border-b border-border last:border-0 hover:bg-muted/50 transition-colors">
                  <td className="p-4 font-medium text-foreground">{c.crime_id}</td>
                  <td className="p-4 text-muted-foreground">{c.crime_type}</td>
                  <td className="p-4"><Badge variant="outline" className={statusColors[c.status]}>{c.status}</Badge></td>
                  <td className="p-4"><Badge variant="outline" className={priorityColors[c.priority]}>{c.priority}</Badge></td>
                  <td className="p-4 text-muted-foreground">{c.location}</td>
                  <td className="p-4 text-muted-foreground">{new Date(c.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
              {(filterStatus === "all" ? reports : filteredCrimes).length === 0 && <tr><td colSpan={6} className="p-8 text-center text-muted-foreground">No records</td></tr>}
            </tbody>
          </table>
        </div>
      </DashboardLayout>
    );
  }

  if (view === "investigators") {
    return (
      <DashboardLayout role="admin" navItems={navItems}>
        <h1 className="text-2xl font-display font-bold mb-6 text-foreground">Investigators</h1>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {investigators.map(inv => (
            <div key={inv.id} className="bg-card rounded-lg p-6 card-shadow text-center">
              {inv.avatar_url ? (
                <img src={inv.avatar_url} alt={inv.full_name} className="w-20 h-20 rounded-full mx-auto mb-4 object-cover" />
              ) : (
                <div className="w-20 h-20 rounded-full bg-accent/10 flex items-center justify-center mx-auto mb-4">
                  <Users className="h-8 w-8 text-accent" />
                </div>
              )}
              <h3 className="font-display font-semibold text-foreground">{inv.full_name || "Unknown"}</h3>
              <p className="text-sm text-muted-foreground">Investigator</p>
              <p className="text-xs text-muted-foreground mt-1">{inv.email}</p>
              {inv.phone && <p className="text-xs text-muted-foreground">{inv.phone}</p>}
            </div>
          ))}
          {investigators.length === 0 && <p className="col-span-3 text-center text-muted-foreground p-8">No investigators registered yet.</p>}
        </div>
      </DashboardLayout>
    );
  }

  if (view === "evidence") {
    return (
      <DashboardLayout role="admin" navItems={navItems}>
        <h1 className="text-2xl font-display font-bold mb-6 text-foreground">Evidence Logs</h1>
        <div className="bg-card rounded-lg card-shadow overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border">
              {["ID", "Report", "File", "Type", "Date"].map(h => (
                <th key={h} className="text-left p-4 font-medium text-muted-foreground">{h}</th>
              ))}
            </tr></thead>
            <tbody>
              {evidence.map(ev => (
                <tr key={ev.id} className="border-b border-border last:border-0 hover:bg-muted/50 transition-colors">
                  <td className="p-4 font-medium text-foreground">{ev.id.slice(0, 8)}</td>
                  <td className="p-4 text-muted-foreground">{ev.report_id?.slice(0, 8)}</td>
                  <td className="p-4 text-muted-foreground">{ev.file_name}</td>
                  <td className="p-4"><Badge variant="outline">{ev.file_type || "File"}</Badge></td>
                  <td className="p-4 text-muted-foreground">{new Date(ev.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
              {evidence.length === 0 && <tr><td colSpan={5} className="p-8 text-center text-muted-foreground">No evidence uploaded yet</td></tr>}
            </tbody>
          </table>
        </div>
      </DashboardLayout>
    );
  }

  if (view === "messages") {
    return (
      <DashboardLayout role="admin" navItems={navItems}>
        <h1 className="text-2xl font-display font-bold mb-6 text-foreground">Contact Messages</h1>
        <div className="space-y-4">
          {messages.map(msg => (
            <div key={msg.id} className={`bg-card rounded-lg p-5 card-shadow border-l-4 ${msg.is_read ? "border-muted" : "border-accent"}`}>
              <div className="flex items-center justify-between mb-2">
                <div>
                  <h3 className="font-medium text-foreground">{msg.subject}</h3>
                  <p className="text-xs text-muted-foreground">{msg.sender_name} • {msg.sender_email}</p>
                </div>
                <div className="flex items-center gap-2">
                  {!msg.is_read && <Badge variant="outline" className="bg-accent/10 text-accent border-accent/20">New</Badge>}
                  <span className="text-xs text-muted-foreground">{new Date(msg.created_at).toLocaleString()}</span>
                </div>
              </div>
              <p className="text-sm text-muted-foreground">{msg.content}</p>
              {!msg.is_read && (
                <Button size="sm" variant="ghost" className="mt-2" onClick={() => handleMarkRead(msg.id)}>Mark as Read</Button>
              )}
            </div>
          ))}
          {messages.length === 0 && <p className="text-center text-muted-foreground p-8">No messages yet</p>}
        </div>
      </DashboardLayout>
    );
  }

  if (view === "settings") {
    return (
      <DashboardLayout role="admin" navItems={navItems}>
        <h1 className="text-2xl font-display font-bold mb-6 text-foreground">System Settings</h1>
        <div className="max-w-lg bg-card rounded-lg p-6 card-shadow space-y-4">
          <div className="space-y-2">
            <Label>Report Investigation Deadline (hours)</Label>
            <Input type="number" value={reportDeadline} onChange={e => setReportDeadline(e.target.value)} />
            <p className="text-xs text-muted-foreground">Maximum time for investigators to complete a report.</p>
          </div>
          <Button onClick={handleSaveSettings} className="bg-accent text-accent-foreground hover:bg-accent/80">Save Settings</Button>
        </div>
      </DashboardLayout>
    );
  }

  // Dashboard
  return (
    <DashboardLayout role="admin" navItems={navItems}>
      <h1 className="text-2xl font-display font-bold mb-6 text-foreground">Admin Dashboard</h1>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
        <StatCard icon={FileText} value={String(totalReports)} label="Total Reports" />
        <StatCard icon={AlertTriangle} value={String(pendingReports.length)} label="Pending Verification" variant="alert" />
        <StatCard icon={Users} value={String(investigators.length)} label="Investigators" variant="success" />
        <StatCard icon={CheckCircle} value={String(resolvedReports)} label="Resolved Cases" variant="success" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-card rounded-lg card-shadow">
          <div className="p-5 border-b border-border"><h2 className="font-display font-semibold text-foreground">Recent Reports</h2></div>
          <div className="divide-y divide-border">
            {reports.slice(0, 5).map(r => (
              <div key={r.id} className="p-4 flex items-center justify-between">
                <div>
                  <span className="font-medium text-foreground">{r.crime_id}</span>
                  <p className="text-xs text-muted-foreground">{r.crime_type} • {r.location}</p>
                </div>
                <Badge variant="outline" className={statusColors[r.status]}>{r.status}</Badge>
              </div>
            ))}
            {reports.length === 0 && <p className="p-6 text-center text-muted-foreground">No reports yet</p>}
          </div>
        </div>

        <div className="bg-card rounded-lg card-shadow">
          <div className="p-5 border-b border-border flex items-center justify-between">
            <h2 className="font-display font-semibold text-foreground">Recent Messages</h2>
            <Badge variant="outline">{messages.filter(m => !m.is_read).length} unread</Badge>
          </div>
          <div className="divide-y divide-border">
            {messages.slice(0, 5).map(m => (
              <div key={m.id} className="p-4">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-foreground text-sm">{m.subject}</span>
                  {!m.is_read && <div className="h-2 w-2 rounded-full bg-accent" />}
                </div>
                <p className="text-xs text-muted-foreground">{m.sender_name} • {new Date(m.created_at).toLocaleDateString()}</p>
              </div>
            ))}
            {messages.length === 0 && <p className="p-6 text-center text-muted-foreground">No messages</p>}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default AdminDashboard;
