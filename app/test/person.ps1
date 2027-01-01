# A person at a Windows computer, for the desktop test. Reads one order per line and answers each with one line.
$ErrorActionPreference = 'Stop'; Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @'
using System; using System.Runtime.InteropServices; using System.Text;
public static class You {
  [StructLayout(LayoutKind.Sequential)] public struct R { public int l, t, r, b; } [StructLayout(LayoutKind.Sequential)] public struct P { public int x, y; }
  delegate bool Each(IntPtr w, IntPtr l);
  [DllImport("user32")] static extern bool EnumWindows(Each f, IntPtr l); [DllImport("user32")] static extern bool IsWindowVisible(IntPtr w); [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetWindowTextW(IntPtr w, StringBuilder s, int n);
  [DllImport("user32")] static extern bool GetClientRect(IntPtr w, out R r); [DllImport("user32")] static extern bool ClientToScreen(IntPtr w, ref P p); [DllImport("user32")] public static extern bool SetForegroundWindow(IntPtr w); [DllImport("user32")] public static extern bool ShowWindow(IntPtr w, int c);
  [DllImport("user32")] public static extern void mouse_event(uint f, int x, int y, uint d, UIntPtr e); [DllImport("user32")] public static extern void keybd_event(byte k, byte s, uint f, UIntPtr e); [DllImport("user32")] public static extern short VkKeyScanW(char c); [DllImport("user32")] public static extern bool SetProcessDPIAware();
  [DllImport("user32", SetLastError = true)] public static extern bool RegisterHotKey(IntPtr w, int id, uint m, uint k); [DllImport("user32")] public static extern bool UnregisterHotKey(IntPtr w, int id);
  public static IntPtr Find(string t) { IntPtr hit = IntPtr.Zero; EnumWindows((w, l) => { if (!IsWindowVisible(w)) return true; var s = new StringBuilder(300); GetWindowTextW(w, s, 300); if (s.ToString() == t) { hit = w; return false; } return true; }, IntPtr.Zero); return hit; }
  public static string Where(string t) { var w = Find(t); if (w == IntPtr.Zero) return "none"; R r; GetClientRect(w, out r); var p = new P(); ClientToScreen(w, ref p); return p.x + " " + p.y + " " + r.r + " " + r.b; }
  public static string All() { var o = new StringBuilder(); EnumWindows((w, l) => { if (!IsWindowVisible(w)) return true; var s = new StringBuilder(300); GetWindowTextW(w, s, 300); if (s.Length > 0) o.Append(s + " | "); return true; }, IntPtr.Zero); return o.ToString(); }
}
'@
[void][You]::SetProcessDPIAware(); $all = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
function Key($k, $up) { $e = if ($k -in 0x5B, 0x5C) { 1 } else { 0 }; [You]::keybd_event($k, 0, $e + $(if ($up) { 2 } else { 0 }), [UIntPtr]::Zero) }
while ($null -ne ($line = [Console]::In.ReadLine())) {
  $a = $line -split "`t"; $say = 'ok'
  try { switch ($a[0]) {
    'move' { [You]::mouse_event(0x8001, [int](([double]$a[1] + .5) * 65536 / $all.Width), [int](([double]$a[2] + .5) * 65536 / $all.Height), 0, [UIntPtr]::Zero) }
    'down' { [You]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero) }
    'up' { [You]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero) }
    'keys' { $k = $a[1..($a.Count - 1)] | ForEach-Object { switch ($_) { 'Escape' { 0x1B } 'Enter' { 0x0D } 'Control' { 0x11 } 'Super' { 0x5B } 'space' { 0x20 } default { $v = [You]::VkKeyScanW([char]$_); if ($v -shr 8 -band 1) { 0x10 }; $v -band 0xFF } } }; foreach ($q in $k) { Key $q $false; Start-Sleep -Milliseconds 15 }; [array]::Reverse($k); foreach ($q in $k) { Key $q $true } }
    'where' { $say = [You]::Where($a[1]) }
    'all' { $say = [You]::All() }
    'front' { $w = [You]::Find($a[1]); [void][You]::ShowWindow($w, 9); [void][You]::SetForegroundWindow($w) }
    'small' { [void][You]::ShowWindow([You]::Find($a[1]), 6) }
    'free' { $r = [You]::RegisterHotKey([IntPtr]::Zero, 7, [uint32]$a[1], [uint32]$a[2]); $e = [Runtime.InteropServices.Marshal]::GetLastWin32Error(); $say = if ($r) { 'free' } else { "taken ($e)" }; if ($r) { [void][You]::UnregisterHotKey([IntPtr]::Zero, 7) } }
    'colour' { $b = New-Object System.Drawing.Bitmap 1, 1; $g = [System.Drawing.Graphics]::FromImage($b); $g.CopyFromScreen([int][double]$a[1], [int][double]$a[2], 0, 0, $b.Size); $p = $b.GetPixel(0, 0); $say = "$($p.R),$($p.G),$($p.B)"; $g.Dispose(); $b.Dispose() }
    'small-shot' { $b = New-Object System.Drawing.Bitmap $all.Width, $all.Height; $g = [System.Drawing.Graphics]::FromImage($b); $g.CopyFromScreen(0, 0, 0, 0, $b.Size); $t = New-Object System.Drawing.Bitmap $b, 1120, 630; $m = New-Object IO.MemoryStream; $q = New-Object System.Drawing.Imaging.EncoderParameters 1; $q.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 55L; $t.Save($m, ([System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'), $q); $say = [Convert]::ToBase64String($m.ToArray()); $g.Dispose(); $b.Dispose(); $t.Dispose() }
    'shot' { $b = New-Object System.Drawing.Bitmap $all.Width, $all.Height; $g = [System.Drawing.Graphics]::FromImage($b); $g.CopyFromScreen(0, 0, 0, 0, $b.Size); $b.Save($a[1]); $g.Dispose(); $b.Dispose() }
  } } catch { $say = "wrong $_" -replace "\s+", ' ' }
  [Console]::Out.WriteLine($say); [Console]::Out.Flush()
}
