# Shows PDF pages as pictures and reads the words in pictures and scans, with what is built into Windows. Nothing is sent anywhere.
# One line of JSON in, one line out: {"op":"page","path":...,"page":0,"width":200} or {"op":"read","path":...,"page":0} (page -1 = a picture file).
# It only reads the file it is given, writes no files, and ends when TorinAI closes it.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$ext = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 }
$asOp = ($ext | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
$asAct = ($ext | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' })[0]
function Wait-Op($op, $type) { $t = $asOp.MakeGenericMethod($type).Invoke($null, @($op)); if (-not $t.Wait(45000)) { throw 'slow' }; $t.Result }
function Wait-Act($op) { $t = $asAct.Invoke($null, @($op)); if (-not $t.Wait(45000)) { throw 'slow' } }
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$asStream = [System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [type[]]@([Windows.Storage.Streams.IInputStream, Windows.Storage.Streams, ContentType = WindowsRuntime]))
$script:docPath = ''; $script:doc = $null
function Open-File($path) { Wait-Op ([Windows.Storage.StorageFile]::GetFileFromPathAsync($path)) ([Windows.Storage.StorageFile]) }
function Draw-Page($path, $page, $width) {
    if ($script:docPath -ne $path) { $script:doc = Wait-Op ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync((Open-File $path))) ([Windows.Data.Pdf.PdfDocument]); $script:docPath = $path }
    $p = $script:doc.GetPage([uint32]$page); $o = New-Object Windows.Data.Pdf.PdfPageRenderOptions; $o.DestinationWidth = [uint32]$width
    $m = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream; Wait-Act ($p.RenderToStreamAsync($m, $o)); $p.Dispose(); $m.Seek(0); return $m
}
function Answer($q) {
    if ($q.op -eq 'page') {
        $m = Draw-Page $q.path $q.page $q.width; $s = $asStream.Invoke($null, @($m.GetInputStreamAt(0))); $b = New-Object IO.MemoryStream; $s.CopyTo($b); $r = @{ png = [Convert]::ToBase64String($b.ToArray()); pages = [int]$script:doc.PageCount }; $s.Dispose(); $m.Dispose(); return $r
    }
    if ($q.op -eq 'read') {
        $e = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages(); if (-not $e) { return @{ error = 'Windows has no language installed for reading text in pictures. Add one in Windows Settings, Time and language.' } }
        if ($q.page -ge 0) { $m = Draw-Page $q.path $q.page 2200 } else { $m = Wait-Op ((Open-File $q.path).OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]) }
        $d = Wait-Op ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($m)) ([Windows.Graphics.Imaging.BitmapDecoder])
        $big = [Math]::Max($d.PixelWidth, $d.PixelHeight); $k = 1.0; if ($big -gt 4200) { $k = 4200 / $big } elseif ($big -lt 1300) { $k = 2.0 }
        $t = New-Object Windows.Graphics.Imaging.BitmapTransform; $t.ScaledWidth = [uint32][Math]::Max(40, $d.PixelWidth * $k); $t.ScaledHeight = [uint32][Math]::Max(40, $d.PixelHeight * $k); $t.InterpolationMode = 'Fant'
        $bmp = Wait-Op ($d.GetSoftwareBitmapAsync('Bgra8', 'Premultiplied', $t, 'RespectExifOrientation', 'DoNotColorManage')) ([Windows.Graphics.Imaging.SoftwareBitmap])
        $r = Wait-Op ($e.RecognizeAsync($bmp)) ([Windows.Media.Ocr.OcrResult]); $bmp.Dispose(); $m.Dispose()
        return @{ text = (@($r.Lines | ForEach-Object { $_.Text }) -join "`n") }
    }
    return @{ error = 'unknown' }
}
$in = New-Object IO.StreamReader([Console]::OpenStandardInput(), (New-Object Text.UTF8Encoding($false)))
while ($null -ne ($l = $in.ReadLine())) {
    try { $a = Answer ($l | ConvertFrom-Json) } catch { $script:docPath = ''; $a = @{ error = 'Windows could not open that file.' } }
    [Console]::Out.WriteLine((ConvertTo-Json $a -Compress)); [Console]::Out.Flush()
}
