param(
  [Parameter(Mandatory = $true)]
  [string]$TextPath,
  [Parameter(Mandatory = $true)]
  [string]$OutputPath,
  [string]$VoiceName = "Microsoft Huihui Desktop",
  [int]$Rate = 1
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Speech

$text = [System.IO.File]::ReadAllText($TextPath, [System.Text.Encoding]::UTF8)
if ([string]::IsNullOrWhiteSpace($text)) {
  throw "Speech text is empty."
}

$synthesizer = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  $installed = @($synthesizer.GetInstalledVoices() | ForEach-Object { $_.VoiceInfo.Name })
  if ($installed -contains $VoiceName) {
    $synthesizer.SelectVoice($VoiceName)
  } elseif ($installed.Count -gt 0) {
    $synthesizer.SelectVoice($installed[0])
  } else {
    throw "No Windows SAPI voice is installed."
  }
  $synthesizer.Rate = [Math]::Max(-3, [Math]::Min(3, $Rate))
  $synthesizer.SetOutputToWaveFile($OutputPath)
  $synthesizer.Speak($text)
} finally {
  $synthesizer.Dispose()
}
