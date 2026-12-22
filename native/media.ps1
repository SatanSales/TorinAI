# What is playing on this PC, for TorinAI's Audio panel. Uses Windows' own media controls (the same ones the volume popup shows) and the
# speaker volume. It reads one short word per line (toggle, next, prev, seek N, vol N) and prints what is playing as JSON lines.
# It cannot do anything else, opens no files or connections, and ends when TorinAI closes it.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
Add-Type -TypeDefinition @'
using System; using System.Collections.Concurrent; using System.Runtime.InteropServices; using System.Threading;
public static class Inbox {
  static readonly BlockingCollection<string> q = new BlockingCollection<string>();
  public static void Start() { var t = new Thread(() => { string l; while ((l = Console.In.ReadLine()) != null) q.Add(l); q.Add("end"); }); t.IsBackground = true; t.Start(); }
  public static string Take(int ms) { string s; return q.TryTake(out s, ms) ? s : ""; }
}
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IVol { int a(); int b(); int c(); int d(); int SetScalar(float v, ref Guid ctx); int e(); int GetScalar(out float v); int f(); int g(); int h(); int i(); int SetMute([MarshalAs(UnmanagedType.Bool)] bool m, ref Guid ctx); int GetMute([MarshalAs(UnmanagedType.Bool)] out bool m); }
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IDev { int Activate(ref Guid id, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IEnum { int a(); int GetDefaultAudioEndpoint(int flow, int role, out IDev d); }
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class DevEnum { }
public static class Speaker {
  static Guid none = Guid.Empty;
  static IVol V() { IDev d; ((IEnum)(new DevEnum())).GetDefaultAudioEndpoint(0, 1, out d); object o; var id = typeof(IVol).GUID; d.Activate(ref id, 23, IntPtr.Zero, out o); return (IVol)o; }
  public static int Get() { try { var v = V(); float f; bool m; v.GetScalar(out f); v.GetMute(out m); return m ? 0 : (int)Math.Round(f * 100); } catch { return -1; } }
  public static void Set(int n) { var v = V(); v.SetScalar(Math.Max(0, Math.Min(100, n)) / 100f, ref none); v.SetMute(n <= 0, ref none); }
}
'@
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Wait-Op($op, $type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); if (-not $t.Wait(4000)) { throw 'slow' }; $t.Result }
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
$mgr = Wait-Op ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$script:key = ''; $script:art = ''; $script:tries = 0

function Get-Playing {
    $s = $mgr.GetCurrentSession(); $r = @{ title = ''; artist = ''; playing = $false; pos = 0; len = 0; vol = [Speaker]::Get(); canSeek = $false }
    if (-not $s) { $script:key = ''; return $r }
    $m = Wait-Op ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
    $tl = $s.GetTimelineProperties(); $info = $s.GetPlaybackInfo(); $on = "$($info.PlaybackStatus)" -eq 'Playing'
    $len = $tl.EndTime.TotalSeconds; $pos = $tl.Position.TotalSeconds
    if ($on -and $len -gt 0) { $pos = [Math]::Min($len, $pos + [Math]::Max(0, ([DateTimeOffset]::Now - $tl.LastUpdatedTime).TotalSeconds)) }   # players report the position only now and then
    $r.title = [string]$m.Title; $r.artist = [string]$m.Artist; $r.playing = $on; $r.pos = [int]$pos; $r.len = [int]$len; $r.canSeek = [bool]$info.Controls.IsPlaybackPositionEnabled
    $k = "$($m.Title)|$($m.Artist)"
    if ($k -ne $script:key) { $script:key = $k; $script:tries = 0; $script:art = '' }
    if (-not $script:art -and $script:tries -lt 4) {   # the cover often arrives a moment after the title
        $script:tries++
        try {
            if ($m.Thumbnail) {
                $ras = Wait-Op ($m.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
                $st = [System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [type[]]@([Windows.Storage.Streams.IInputStream, Windows.Storage.Streams, ContentType = WindowsRuntime])).Invoke($null, @($ras))
                $ms = New-Object IO.MemoryStream; $st.CopyTo($ms)
                if ($ms.Length -gt 0 -and $ms.Length -lt 3MB) { $script:art = [Convert]::ToBase64String($ms.ToArray()) }
                $ms.Dispose(); $st.Dispose()
            }
        } catch { }
        $r.art = $script:art
    }
    return $r
}
function Send-Word($w) {
    $s = $mgr.GetCurrentSession()
    if ($w -match '^vol (\d{1,3})$') { [Speaker]::Set([int]$Matches[1]); return }
    if (-not $s) { return }
    if ($w -eq 'toggle') { $null = Wait-Op ($s.TryTogglePlayPauseAsync()) ([bool]) }
    elseif ($w -eq 'next') { $null = Wait-Op ($s.TrySkipNextAsync()) ([bool]) }
    elseif ($w -eq 'prev') { $null = Wait-Op ($s.TrySkipPreviousAsync()) ([bool]) }
    elseif ($w -match '^seek (\d{1,6})$') { $null = Wait-Op ($s.TryChangePlaybackPositionAsync([long]$Matches[1] * 10000000)) ([bool]) }
}
[Inbox]::Start()
while ($true) {
    try { [Console]::Out.WriteLine((Get-Playing | ConvertTo-Json -Compress)); [Console]::Out.Flush() } catch { }
    $w = [Inbox]::Take(1000)
    if ($w -eq 'end') { break }
    if ($w) { try { Send-Word $w } catch { }; Start-Sleep -Milliseconds 150 }
}
