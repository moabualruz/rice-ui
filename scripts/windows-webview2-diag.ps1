# windows-webview2-diag.ps1: what the Windows evaluation job prints when the WebView2 DevTools endpoint does not
# answer: this app's processes, the WebView2 browser command lines of this app (does one carry
# --remote-debugging-port?), and the listening TCP ports. Read only.
$ErrorActionPreference = 'Continue'
'--- integrity level of this process'
whoami /groups | Select-String 'Mandatory Label'
'--- processes'
Get-Process rice-ui-desktop, msedgewebview2 -ErrorAction SilentlyContinue | Select-Object Id, ProcessName, SessionId | Format-Table -AutoSize | Out-String -Width 200
'--- webview2 command lines of this app'
Get-CimInstance Win32_Process -Filter "Name = 'msedgewebview2.exe'" |
  Where-Object { $_.CommandLine -like '*riceui.catalog*' } |
  Select-Object -First 3 |
  ForEach-Object { 'pid {0} ppid {1}: {2}' -f $_.ProcessId, $_.ParentProcessId, $_.CommandLine.Substring(0, [Math]::Min(700, $_.CommandLine.Length)) }
'--- the app process'
Get-CimInstance Win32_Process -Filter "Name = 'rice-ui-desktop.exe'" | ForEach-Object { 'pid {0} ppid {1} created {2}' -f $_.ProcessId, $_.ParentProcessId, $_.CreationDate }
'--- listening ports'
netstat -ano | Select-String 'LISTENING' | Select-Object -First 25 | ForEach-Object { $_.Line }
