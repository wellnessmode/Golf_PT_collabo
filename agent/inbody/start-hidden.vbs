' ============================================================
'  Golf PT InBody Agent - hidden background launcher + auto-restart
'  (no window/tray/icon. restarts node if it stops.)
'
'  wscript start-hidden.vbs        start. a copy that is already running is
'                                  stopped first, so there is always only one.
'  cscript start-hidden.vbs /stop  stop only. exit code 0 = stopped,
'                                  1 = something is still running.
'
'  How a stop works: the file agent.stop in this folder is the request.
'  node ends when it sees the file, then its launcher removes the file and
'  ends. A launcher that has no node of its own (the second copy when the
'  older version was started twice) also removes the file, and then the copy
'  that does the work never sees the request. So the request is written again
'  until nobody removes it any more.
'
'  Keep this file ASCII only: Windows reads .vbs in the local code page.
' ============================================================
Option Explicit
Dim fso, sh, scriptDir, stopFile, crashLog, token, nodeCmd, p, tf, cands, i, lf
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh  = CreateObject("WScript.Shell")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = scriptDir
stopFile = scriptDir & "\agent.stop"
crashLog = scriptDir & "\node-crash.log"
Randomize
token = "t" & CLng(Rnd * 1000000000) & "-" & CLng(Timer * 100)

' True while another process holds the file open for writing.
' cmd holds node-crash.log for as long as node runs (see sh.Run below).
Function InUse(path)
  Dim f
  InUse = False
  If Not fso.FileExists(path) Then Exit Function
  On Error Resume Next
  Set f = fso.OpenTextFile(path, 8, False)
  If Err.Number = 0 Then
    f.Close
  Else
    InUse = True
  End If
  Err.Clear
  On Error GoTo 0
End Function

' write the request. it fails without harm when another process has just written one
Sub Ask()
  Dim f
  On Error Resume Next
  Set f = fso.CreateTextFile(stopFile, False)
  If Err.Number = 0 Then
    f.WriteLine token
    f.Close
  End If
  Err.Clear
  On Error GoTo 0
End Sub

Sub Unask()
  On Error Resume Next
  fso.DeleteFile stopFile, True
  Err.Clear
  On Error GoTo 0
End Sub

' True when the request in the folder is the one written by this process
Function Mine()
  Dim f, s
  Mine = False
  s = ""
  On Error Resume Next
  Set f = fso.OpenTextFile(stopFile, 1, False)
  If Err.Number = 0 Then
    s = f.ReadLine
    f.Close
  End If
  Err.Clear
  On Error GoTo 0
  If s = token Then Mine = True
End Function

' Stop every other copy. A living launcher removes the request within 4 seconds,
' so when our request stays for 6 seconds and no node runs, nobody is left.
' Two processes doing this at the same time take turns: only the one that wrote
' the request can finish, and the other one then asks again.
Function StopOthers(limitSec)
  Dim began, quiet
  StopOthers = False
  began = Now
  quiet = 0
  Unask
  Do While DateDiff("s", began, Now) < limitSec
    If Not fso.FileExists(stopFile) Then Ask
    WScript.Sleep 500
    If InUse(crashLog) Then
      quiet = 0
    ElseIf Not Mine() Then
      quiet = 0
    Else
      quiet = quiet + 1
    End If
    If quiet >= 12 Then
      StopOthers = True
      Exit Do
    End If
  Loop
  Unask
End Function

Sub Trace(text)
  On Error Resume Next
  Set lf = fso.OpenTextFile(scriptDir & "\launcher.log", 8, True)
  lf.WriteLine Now & "  " & text
  lf.Close
  Err.Clear
  On Error GoTo 0
End Sub

If WScript.Arguments.Count > 0 Then
  If LCase(WScript.Arguments(0)) = "/stop" Then
    If StopOthers(60) Then
      Trace "stopped"
      WScript.Quit 0
    End If
    Trace "stop asked, but something is still running"
    WScript.Quit 1
  End If
End If

' --- resolve node.exe robustly (background launch has a different PATH) ---
nodeCmd = ""
' 1) node-path.txt written by the installer (absolute path)
If fso.FileExists(scriptDir & "\node-path.txt") Then
  Set tf = fso.OpenTextFile(scriptDir & "\node-path.txt", 1)
  If Not tf.AtEndOfStream Then p = Trim(tf.ReadLine)
  tf.Close
  If Len(p) > 0 And fso.FileExists(p) Then nodeCmd = """" & p & """"
End If
' 2) standard install locations
If nodeCmd = "" Then
  cands = Array( _
    sh.ExpandEnvironmentStrings("%ProgramFiles%\nodejs\node.exe"), _
    sh.ExpandEnvironmentStrings("%ProgramW6432%\nodejs\node.exe"), _
    sh.ExpandEnvironmentStrings("%ProgramFiles(x86)%\nodejs\node.exe"), _
    sh.ExpandEnvironmentStrings("%LOCALAPPDATA%\Programs\nodejs\node.exe"))
  For i = 0 To UBound(cands)
    If nodeCmd = "" And fso.FileExists(cands(i)) Then nodeCmd = """" & cands(i) & """"
  Next
End If
' 3) last resort: rely on PATH
If nodeCmd = "" Then nodeCmd = "node"

' launcher trace (diagnose auto-start failures)
Trace "launcher start, node=" & nodeCmd
' when an old copy does not end in time, go on anyway: the loop below starts
' node as soon as node-crash.log is free, as it always did
If Not StopOthers(60) Then Trace "an older copy is still running"

Do
    If fso.FileExists(stopFile) Then
        Unask
        Exit Do
    End If
    ' node stdout/stderr -> node-crash.log. without this, a startup crash
    ' (syntax error / bad config / wrong file) in the hidden window leaves
    ' NO trace anywhere and the agent silently never runs.
    On Error Resume Next
    If fso.FileExists(crashLog) Then
        If fso.GetFile(crashLog).Size > 1048576 Then fso.DeleteFile crashLog
    End If
    Set lf = fso.OpenTextFile(crashLog, 8, True)
    lf.WriteLine "----- node start " & Now & " -----"
    lf.Close
    Err.Clear
    On Error GoTo 0
    ' 0 = hidden, True = wait until node exits
    sh.Run "cmd /s /c """ & nodeCmd & " inbody-agent.js >> ""node-crash.log"" 2>&1""", 0, True
    ' node exited (crash/kill) -> wait 4s and restart. after a stop request -> end at once
    If Not fso.FileExists(stopFile) Then WScript.Sleep 4000
Loop
