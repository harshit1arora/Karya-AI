# Render only the approved prompts locally. No case data is used here.
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Speech
$root=Split-Path $PSScriptRoot
$lines=Get-Content (Join-Path $root lib/indic.json) -Raw | ConvertFrom-Json
$map=@{}
foreach($lang in 'hi','mix'){
foreach($voice in 'Zira','Mark','David'){
 $v=New-Object System.Speech.Synthesis.SpeechSynthesizer
 $v.SelectVoice("Microsoft "+$voice)
 $v.Rate=if($voice -eq "Mark"){0}else{-1}
 $fmt=[System.Speech.AudioFormat.SpeechAudioFormatInfo]::new(16000,[System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,[System.Speech.AudioFormat.AudioChannel]::Mono)
 Register-ObjectEvent $v VisemeReached -SourceIdentifier "karya.vis"
 try{
 foreach($line in $lines.psobject.Properties){
 $key="$voice-$lang-"+$line.Name
 $path=Join-Path $root "public/studio/$key.wav"
 $v.SetOutputToWaveFile($path,$fmt)
 $v.Speak($line.Value[$(if($lang -eq "hi"){1}else{2})])
 $v.SetOutputToNull()
 $map[$key]=@(Get-Event -SourceIdentifier "karya.vis" | Sort-Object {$_.SourceEventArgs.AudioPosition.TotalMilliseconds} | ForEach-Object {,$([int]$_.SourceEventArgs.AudioPosition.TotalMilliseconds,[int]$_.SourceEventArgs.Viseme)})
 Remove-Event -SourceIdentifier "karya.vis"
 }
 }finally{Unregister-Event -SourceIdentifier "karya.vis";$v.Dispose()}
}
}
$map|ConvertTo-Json -Depth 5 -Compress|Set-Content -Encoding utf8 (Join-Path $root lib/indicCues.json)
