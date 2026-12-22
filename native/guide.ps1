# For TorinAI's Live guide: where the ONE shared window is, and where a button with a given name is inside it. One line of JSON in, one line out:
# {"op":"where","h":123,"me":456} or {"op":"find","h":123,"label":"Save","x":0.5,"y":0.5}. It only looks; it never clicks, types, moves or changes anything.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding($false)
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class Look {
  [StructLayout(LayoutKind.Sequential)] public struct R { public int L, T, Rt, B; }
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [StructLayout(LayoutKind.Sequential)] public struct P { public int X, Y; }
  [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(P p);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint f);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out int p);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out R r);
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out R v, int n);
  public static void Real() { SetThreadDpiAwarenessContext(new IntPtr(-4)); }
  public static R Box(IntPtr h) { R r; if (DwmGetWindowAttribute(h, 9, out r, 16) != 0) GetWindowRect(h, out r); return r; }
  [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out R r);
  [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h, ref P p);
  public static R Inside(IntPtr h) { R r; GetClientRect(h, out r); var p = new P(); ClientToScreen(h, ref p); return new R { L = p.X, T = p.Y, Rt = p.X + r.Rt, B = p.Y + r.B }; }
  public static bool Near(IntPtr h, int me) { var f = GetForegroundWindow(); if (f == h || GetAncestor(f, 3) == h) return true; int p; GetWindowThreadProcessId(f, out p); if (p == me) return true;
    // another program is in front: the shared window still counts while most of it can be seen
    var r = Box(h); int seen = 0; foreach (var a in new[] { .15, .5, .85 }) foreach (var b in new[] { .15, .5, .85 }) if (GetAncestor(WindowFromPoint(new P { X = r.L + (int)((r.Rt - r.L) * a), Y = r.T + (int)((r.B - r.T) * b) }), 3) == h) seen++; return seen >= 5; }
}
'@
$uia = $false
$in = New-Object IO.StreamReader([Console]::OpenStandardInput(), (New-Object Text.UTF8Encoding($false)))
while ($null -ne ($l = $in.ReadLine())) {
    try {
        [Look]::Real(); $q = $l | ConvertFrom-Json; $h = New-Object IntPtr([long]$q.h)
        if (-not [Look]::IsWindow($h)) { $a = @{ gone = $true } }
        elseif ($q.op -eq 'where') { $b = [Look]::Box($h); $i = [Look]::Inside($h); $a = @{ ix = $i.L; iy = $i.T; iw = $i.Rt - $i.L; it = $i.B - $i.T; x = $b.L; y = $b.T; w = $b.Rt - $b.L; t = $b.B - $b.T; min = ([Look]::IsIconic($h) -or -not [Look]::IsWindowVisible($h)); near = [Look]::Near($h, [int]$q.me) } }
        elseif ($q.op -eq 'find') {
            if (-not $uia) { Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes; $uia = $true }
            $b = [Look]::Box($h); $w = [double]($b.Rt - $b.L); $t = [double]($b.B - $b.T); $AE = [System.Windows.Automation.AutomationElement]; $best = $null; $far = 0.35 # a match far from where the AI looked is probably only a caption with the same words
            $cr = New-Object System.Windows.Automation.CacheRequest; $cr.Add($AE::BoundingRectangleProperty); $cr.Add($AE::IsOffscreenProperty); $cr.Add($AE::ControlTypeProperty); $cr.AutomationElementMode = 'None'
            $c = New-Object System.Windows.Automation.PropertyCondition($AE::NameProperty, [string]$q.label, [System.Windows.Automation.PropertyConditionFlags]::IgnoreCase)
            $root = $AE::FromHandle($h); $s = $cr.Activate(); try { $all = $root.FindAll([System.Windows.Automation.TreeScope]::Descendants, $c) } finally { $s.Dispose() }
            foreach ($e in $all) {
                $r = $e.Cached.BoundingRectangle; if ($e.Cached.IsOffscreen -or $r.IsEmpty -or $r.Width -lt 4 -or $r.Height -lt 4 -or ($r.Width * $r.Height) -gt ($w * $t * 0.4)) { continue }
                $x = ($r.X + $r.Width / 2 - $b.L) / $w; $y = ($r.Y + $r.Height / 2 - $b.T) / $t; if ($x -lt 0 -or $x -gt 1 -or $y -lt 0 -or $y -gt 1) { continue }
                $d = [Math]::Abs($x - [double]$q.x) + [Math]::Abs($y - [double]$q.y); if ($e.Cached.ControlType -eq [System.Windows.Automation.ControlType]::Text) { $d += 0.12 }; if ($d -lt $far) { $far = $d; $best = @{ found = $true; x = $x; y = $y } }
            }
            if ($best) { $a = $best } else { $a = @{ found = $false } }
        }
        else { $a = @{ error = 'unknown' } }
    } catch { $a = @{ error = 'Windows did not allow that.' } }
    [Console]::Out.WriteLine((ConvertTo-Json $a -Compress)); [Console]::Out.Flush()
}
