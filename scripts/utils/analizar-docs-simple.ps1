# Analisis simple de documentacion
$root = "c:\Users\Cosigein SL\Desktop\DobackSoft"
$docs = Get-ChildItem -Path $root -Recurse -Include *.md -File | Where-Object { $_.FullName -notmatch 'node_modules|\.git|\.next|dist|build|temp' }

$enRaiz = $docs | Where-Object { 
    $_.DirectoryName -eq $root -and 
    $_.Name -ne "README.md" -and
    $_.FullName -notlike "*\.cursor\*"
}

Write-Host "Total archivos MD: $($docs.Count)"
Write-Host "Archivos en raiz: $($enRaiz.Count)"

$enRaiz | Select-Object Name, FullName | Export-Csv -Path "$root\temp\archivos_en_raiz.csv" -NoTypeInformation -Encoding UTF8

Write-Host "Lista guardada en temp\archivos_en_raiz.csv"
