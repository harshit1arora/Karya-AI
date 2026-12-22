$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType=WindowsRuntime]
$null = [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Foundation, ContentType=WindowsRuntime]
$bridge = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq "AsTask" -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
function Wait-ImageOperation($operation, $resultType) {
  $task = $bridge.MakeGenericMethod($resultType).Invoke($null, @($operation))
  $task.GetAwaiter().GetResult()
}
$stream = [Windows.Storage.Streams.InMemoryRandomAccessStream]::new()
$writer = [Windows.Storage.Streams.DataWriter]::new($stream)
$writer.WriteBytes([Convert]::FromBase64String([Console]::In.ReadToEnd()))
$null = Wait-ImageOperation $writer.StoreAsync() ([uint32])
$stream.Seek(0)
$decoder = Wait-ImageOperation ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
if ($decoder.PixelWidth -gt 1440 -or $decoder.PixelHeight -gt 1440) {throw "Oversized"}
$bitmap = Wait-ImageOperation $decoder.GetSoftwareBitmapAsync() ([Windows.Graphics.Imaging.SoftwareBitmap])
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
$result = Wait-ImageOperation ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
$lines = @(foreach ($line in $result.Lines | Select-Object -First 80) {
  $x = $y = 1.0
  $r = $b = 0.0
  foreach ($word in $line.Words) {
    $box = $word.BoundingRect
    $x=[Math]::Min($x,$box.X/$bitmap.PixelWidth)
    $y=[Math]::Min($y,$box.Y/$bitmap.PixelHeight)
    $r=[Math]::Max($r,($box.X+$box.Width)/$bitmap.PixelWidth)
    $b=[Math]::Max($b,($box.Y+$box.Height)/$bitmap.PixelHeight)
  }
  @{text=$line.Text; x=$x;y=$y;w=($r-$x);h=($b-$y)}
})
[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false)
ConvertTo-Json -InputObject $lines -Compress
