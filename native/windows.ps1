# Measures and moves the windows that are open, for TorinAI's Window layouts. One line of JSON in, one line out:
# {"op":"list"} or {"op":"place","moves":[{"h":123,"x":0,"y":0,"w":800,"t":600,"state":"normal"}]}.
# It never closes, starts, reads or types into a window, and ends when TorinAI closes it.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding($false)
Add-Type -TypeDefinition @'
using System; using System.Collections.Generic; using System.Runtime.InteropServices; using System.Text;
public class Win { public long h; public int pid; public string title; public string state; public int x, y, w, t; public string screen; }
public class Scr { public string id; public bool main; public int x, y, w, t; }
public static class Desk {
  [StructLayout(LayoutKind.Sequential)] struct R { public int L, T, Rt, B; }
  [StructLayout(LayoutKind.Sequential)] struct PT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] struct WP { public int len, flags, show; public PT min, max; public R n; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct MI { public int size; public R all, work; public int flags; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dev; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct DD { public int cb; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string name; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string text; public int flags; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string id; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string key; }
  delegate bool EP(IntPtr h, IntPtr l); delegate bool MP(IntPtr m, IntPtr dc, IntPtr r, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EP p, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumDisplayMonitors(IntPtr dc, IntPtr r, MP p, IntPtr l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool GetMonitorInfo(IntPtr m, ref MI i);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplayDevices(string dev, uint n, ref DD d, uint f);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint f);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsHungAppWindow(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint c);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out int p);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out R r);
  [DllImport("user32.dll")] static extern bool GetWindowPlacement(IntPtr h, ref WP p);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int t, uint f);
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int n);
  public static void Real() { SetThreadDpiAwarenessContext(new IntPtr(-4)); }
  static string IdOf(string dev) { var d = new DD(); d.cb = Marshal.SizeOf(typeof(DD)); return EnumDisplayDevices(dev, 0, ref d, 1) && !string.IsNullOrEmpty(d.id) ? d.id : dev; }
  static Scr S(IntPtr m) { var i = new MI(); i.size = Marshal.SizeOf(typeof(MI)); GetMonitorInfo(m, ref i); return new Scr { id = IdOf(i.dev), main = (i.flags & 1) == 1, x = i.work.L, y = i.work.T, w = i.work.Rt - i.work.L, t = i.work.B - i.work.T }; }
  public static List<Scr> Screens() { var l = new List<Scr>(); EnumDisplayMonitors(IntPtr.Zero, IntPtr.Zero, (m, a, b, c) => { l.Add(S(m)); return true; }, IntPtr.Zero); return l; }
  public static List<Win> Windows() {
    var l = new List<Win>();
    EnumWindows((h, z) => {
      if (!IsWindowVisible(h) || GetWindow(h, 4) != IntPtr.Zero) return true; int ex = GetWindowLong(h, -20); if ((ex & 0x80) != 0 || (ex & 0x08000000) != 0) return true;
      int hid; if (DwmGetWindowAttribute(h, 14, out hid, 4) == 0 && hid != 0) return true; var s = new StringBuilder(400); GetWindowText(h, s, 400); if (s.Length == 0) return true;
      var p = new WP(); p.len = Marshal.SizeOf(typeof(WP)); GetWindowPlacement(h, ref p); R r; GetWindowRect(h, out r); if (p.show != 1) r = p.n; if (r.Rt - r.L < 60 || r.B - r.T < 40) return true;
      int id; GetWindowThreadProcessId(h, out id); l.Add(new Win { h = h.ToInt64(), pid = id, title = s.ToString(), state = p.show == 3 ? "max" : p.show == 2 ? "min" : "normal", x = r.L, y = r.T, w = r.Rt - r.L, t = r.B - r.T, screen = S(MonitorFromWindow(h, 2)).id }); return true; }, IntPtr.Zero);
    return l;
  }
  public static bool Place(long n, int x, int y, int w, int t, string state) {
    var h = new IntPtr(n); if (!IsWindow(h) || IsHungAppWindow(h)) return false; // a program that does not answer would make everything wait
    if (state == "min") return ShowWindow(h, 7) || true;
    var p = new WP(); p.len = Marshal.SizeOf(typeof(WP)); GetWindowPlacement(h, ref p); if (p.show != 1) ShowWindow(h, 9);
    bool ok = SetWindowPos(h, IntPtr.Zero, x, y, w, t, 0x14); SetWindowPos(h, IntPtr.Zero, x, y, w, t, 0x14); if (state == "max") { ShowWindow(h, 3); return ok; }
    R r; GetWindowRect(h, out r); return ok && Math.Abs(r.L - x) < 40 && Math.Abs(r.T - y) < 40;
  }
}
'@
$in = New-Object IO.StreamReader([Console]::OpenStandardInput(), (New-Object Text.UTF8Encoding($false)))
while ($null -ne ($l = $in.ReadLine())) {
    try {
        [Desk]::Real(); $q = $l | ConvertFrom-Json
        if ($q.op -eq 'list') { $a = @{ screens = @([Desk]::Screens()); windows = @([Desk]::Windows() | ForEach-Object { $n = ''; try { $n = (Get-Process -Id $_.pid).ProcessName } catch { }; [pscustomobject]@{ h = $_.h; pid = $_.pid; app = $n; title = $_.title; state = $_.state; x = $_.x; y = $_.y; w = $_.w; t = $_.t; screen = $_.screen } }) } }
        elseif ($q.op -eq 'place') { $a = @{ done = @($q.moves | ForEach-Object { [Desk]::Place([long]$_.h, [int]$_.x, [int]$_.y, [int]$_.w, [int]$_.t, [string]$_.state) }) } }
        else { $a = @{ error = 'unknown' } }
    } catch { $a = @{ error = 'Windows did not allow that.' } }
    [Console]::Out.WriteLine((ConvertTo-Json $a -Compress -Depth 4)); [Console]::Out.Flush()
}
