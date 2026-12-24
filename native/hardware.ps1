# Reads what this PC has, for TorinAI's "run a model on this PC" suggestions. One line of JSON in ({"op":"read"}), one line out.
# It only reads: processor, memory, graphics cards, free disk space and the Windows version. No administrator rights, no names, no serial numbers.
# It changes nothing and sends nothing anywhere.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding($false)
function Get-Gpus {
    $list = @()
    $key = 'HKLM:\SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}'
    foreach ($k in (Get-ChildItem $key -ErrorAction SilentlyContinue | Where-Object { $_.PSChildName -match '^\d{4}$' })) {
        $p = Get-ItemProperty $k.PSPath -ErrorAction SilentlyContinue
        if (-not $p.DriverDesc -or $p.MatchingDeviceId -notmatch '^pci\\') { continue }
        $v = $p.'HardwareInformation.qwMemorySize'
        if (-not $v) { $v = $p.'HardwareInformation.MemorySize' }
        if ($v -is [byte[]]) { $v = [BitConverter]::ToUInt32($v, 0) }
        $list += @{ name = [string]$p.DriverDesc; vram = [double]$v; free = 0; driver = [string]$p.DriverVersion }
    }
    $smi = Join-Path $env:SystemRoot 'System32\nvidia-smi.exe'
    if (Test-Path $smi) {
        try {
            $used = @{}
            foreach ($line in (& $smi '--query-gpu=name,memory.total,memory.free,driver_version' '--format=csv,noheader,nounits')) {
                $f = $line -split ',\s*'
                $n = 0
                foreach ($g in $list) {
                    if ($g.name -eq $f[0] -and -not $used[$n]) { $g.vram = [double]$f[1] * 1MB; $g.free = [double]$f[2] * 1MB; $g.driver = $f[3]; $used[$n] = $true; break }
                    $n++
                }
            }
        } catch { }
    }
    return $list
}
$in = New-Object IO.StreamReader([Console]::OpenStandardInput(), (New-Object Text.UTF8Encoding($false)))
while ($null -ne ($l = $in.ReadLine())) {
    try {
        $q = $l | ConvertFrom-Json
        if ($q.op -ne 'read') { $a = @{ error = 'unknown' } }
        else {
            $cpu = @(Get-CimInstance Win32_Processor)
            $os = Get-CimInstance Win32_OperatingSystem
            $mem = @(Get-CimInstance Win32_PhysicalMemory -ErrorAction SilentlyContinue)
            $models = $env:OLLAMA_MODELS
            if (-not $models) { $models = $env:USERPROFILE }
            $drive = New-Object IO.DriveInfo([IO.Path]::GetPathRoot($models))
            $a = @{
                cpu = [string]$cpu[0].Name; cores = [int]($cpu | Measure-Object NumberOfCores -Sum).Sum; threads = [int]($cpu | Measure-Object NumberOfLogicalProcessors -Sum).Sum
                arch = [string]$env:PROCESSOR_ARCHITECTURE; os = ([string]$os.Caption + ' ' + [string]$os.OSArchitecture)
                ramTotal = [double]$os.TotalVisibleMemorySize * 1KB; ramFree = [double]$os.FreePhysicalMemory * 1KB
                ramSpeed = [int]($mem | Measure-Object ConfiguredClockSpeed -Minimum).Minimum; sticks = $mem.Count
                diskFree = [double]$drive.AvailableFreeSpace; drive = $drive.Name
                gpus = @(Get-Gpus)
            }
        }
    } catch { $a = @{ error = 'Windows did not allow that.' } }
    [Console]::Out.WriteLine((ConvertTo-Json $a -Compress -Depth 4)); [Console]::Out.Flush()
}
