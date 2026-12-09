# ============================================================
#  Golf PT - 타석 PC 진단 v3: 트랙맨(TPS) 스윙 영상이 "띡띡" 주기적으로 끊기는 원인 찾기 (트랙맨에 묻지 않고 직접 해결하려고)
#
#  영상을 재서 확인한 증상: 약 2.3초마다 0.2~0.3초씩 TPS 화면 전체가 멈췄다가 건너뜀 (배속과 무관).
#  지금까지: 끊기는 날에는 트랙맨 iO 의 ComponentManager 가 2.25초마다 0.25초 몰아서 일하고, 그 순간 TPS 화면이 멈춤.
#           끊기지 않던 날(3번 타석, 켠 지 1시간)에는 그 박자가 아예 없었음.
#  v3 에서 더 보는 것:
#     [1] ComponentManager 수십 개 중 "어느 것(pid)"이 박자를 만드는지 + 그 안의 어느 스레드인지 + 콘솔 묶음·부모·연결
#     [2] 측정 중 새로 쓰인 트랙맨 기록(로그) 파일의 줄 수 (박자마다 몰아서 쓰는 파일 찾기. 내용은 가린 짧은 표본만)
#     [3] 네트워크(iO 연결) 설정·오류 수   [4] GPU 단계(P-state)·클럭 (nvidia-smi 가 있으면)   [5] TPS 화면 스레드가 멈춘 동안 무엇을 기다렸는지
#     [6] (직접 고를 때만) 실험: 우선순위·CPU 배정을 잠깐 바꿔 보고 끊김이 줄어드는지 비교, 끝나면 원래대로
#
#  사용법 - 타석 PC 의 PowerShell 에 아래 두 줄을 붙여넣기 (관리자 아니어도 됨):
#    iwr https://raw.githubusercontent.com/wellnessmode/Golf_PT_collabo/main/agent/stutter-diag.ps1 -OutFile "$env:TEMP\stutter-diag.ps1"
#    powershell -NoProfile -ExecutionPolicy Bypass -File "$env:TEMP\stutter-diag.ps1"
#    (작업 중 브랜치: https://raw.githubusercontent.com/wellnessmode/Golf_PT_collabo/claude/transcript-performance-report-18sdy0/agent/stutter-diag.ps1)
#  순서: ① TPS 에서 스윙 영상을 0.25배속으로 재생(끊기는 그 상태) ② 위 두 줄 실행 ③ 10초 안에 TPS 화면 클릭
#        ④ 60초 동안 PC 를 만지지 않기 ⑤ "삐빅" 소리 후 결과 화면 확인
#  옵션: -Seconds 60(측정 시간)  -Label 이름(비교 측정 때 구분용)  -NoUpload(개발자에게 안 보냄)
#        -NoProbe(TPS 응답 검사 끔)  -NoGpu(GPU 측정 끔)  -NoConsoleCheck(콘솔 소속 검사 끔)
#        -NoLogs(기록 파일 안 봄)  -NoNvSmi(nvidia-smi 안 씀)  -NoNic(네트워크 설정 안 봄)
#  실험(영업 끝난 뒤, 한 타석만): -Experiment tps_priority | cm_priority | tps_pcores | cm_ecores
#        기준 40초 → 바꿈 → 40초 → 되돌림 → 20초 확인. 시작 전에 Y 를 눌러야 함. 원래 값은 experiment-restore.json 에 저장.
#        창이 강제로 닫혀 되돌리지 못했으면: 같은 명령 끝에 -RevertAll
#
#  결과: C:\golfpt-sync\diag\stutter-날짜-시각\ (result.txt, series.csv, pid_series.csv, events.csv, probe.csv, windows.txt ...) + 같은 이름 .zip
#        C:\golfpt-sync\config.json 이 있으면 .zip 을 우리 저장소(diag/)로 보낸다. 없으면 파일 위치를 알려 준다(USB·Claude 앱으로 보내기).
#  기본은 읽기만 합니다 - 아무 프로그램도 끄거나 바꾸지 않습니다. 기록하는 것: 프로그램 이름·경로·회사·부모 프로그램, CPU/입출력/GPU 수치,
#        창 종류(클래스)·위치, TPS 창 응답 시간, 화면 해상도·주사율, 그래픽·터미널·네트워크 설정값, 기록 파일 줄 수(내용은 가려서 일부만).
#  읽지 않는 것: 화면 내용, 창 제목, 프로그램 명령줄, 회원 정보, 키보드·마우스 입력.
# ============================================================
param([int]$Seconds = 60, [int]$Delay = 10, [string]$Label = '', [switch]$NoUpload, [switch]$NoWait, [switch]$NoProbe, [switch]$NoGpu, [switch]$NoConsoleCheck,
  [switch]$NoLogs, [switch]$NoNvSmi, [switch]$NoNic, [string]$Experiment = '', [switch]$RevertAll)
$ErrorActionPreference = 'Continue'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
if ($Seconds -lt 20) { $Seconds = 20 }
if ($Seconds -gt 300) { $Seconds = 300 }
if ($Delay -lt 0) { $Delay = 0 }
$Label = ([string]$Label -replace '[^A-Za-z0-9_-]', '')
if ($Label.Length -gt 20) { $Label = $Label.Substring(0, 20) }
$IsWin = ($env:OS -eq 'Windows_NT')
$DiagVersion = 'v3'
$Experiment = ([string]$Experiment).Trim().ToLower()
$ExpList = @('tps_priority', 'cm_priority', 'tps_pcores', 'cm_ecores')
# 실험은 직접 고른 경우만. 윈도우 64비트가 아니면 바로 거절 (아무것도 바꾸지 않음)
if ($Experiment -or $RevertAll) {
  $why = ''
  if ($Experiment -and ($ExpList -notcontains $Experiment)) { $why = '모르는 실험 이름입니다: ' + $Experiment + ' (가능: ' + ($ExpList -join ', ') + ')' }
  elseif (-not $IsWin) { $why = '실험·되돌리기는 윈도우 타석 PC 에서만 할 수 있습니다. (여기는 윈도우가 아님 - 아무것도 바꾸지 않았습니다)' }
  elseif (-not [Environment]::Is64BitOperatingSystem) { $why = '64비트 윈도우에서만 실험할 수 있습니다. (아무것도 바꾸지 않았습니다)' }
  if ($why) { Write-Host ''; Write-Host ('  ' + $why) -ForegroundColor Yellow; Write-Host ''; exit 2 }
}
if ($Experiment) { $Seconds = 40 }

# 32비트 PowerShell 로 열렸으면 64비트로 다시 연다 (64비트에서만 정밀 측정 가능)
if ([IntPtr]::Size -ne 8 -and [Environment]::Is64BitOperatingSystem -and $PSCommandPath) {
  $ps64 = Join-Path $env:WINDIR 'sysnative\WindowsPowerShell\v1.0\powershell.exe'
  if (Test-Path $ps64) {
    $a = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $PSCommandPath, '-Seconds', $Seconds, '-Delay', $Delay)
    if ($Label) { $a += @('-Label', $Label) }
    if ($NoUpload) { $a += '-NoUpload' }
    if ($NoWait) { $a += '-NoWait' }
    if ($NoProbe) { $a += '-NoProbe' }
    if ($NoGpu) { $a += '-NoGpu' }
    if ($NoConsoleCheck) { $a += '-NoConsoleCheck' }
    if ($NoLogs) { $a += '-NoLogs' }
    if ($NoNvSmi) { $a += '-NoNvSmi' }
    if ($NoNic) { $a += '-NoNic' }
    if ($Experiment) { $a += @('-Experiment', $Experiment) }
    if ($RevertAll) { $a += '-RevertAll' }
    & $ps64 @a
    exit
  }
}

$src = @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
#pragma warning disable 0649, 0169, 0414, 0168

// Golf PT - 끊김 진단 수집기 v3. 읽기만 한다: 프로세스별 CPU·입출력 누적값, 창 이벤트(종류·프로그램·창 클래스),
// TPS 창의 응답 시간(WM_NULL 왕복), GPU 엔진 사용률, 프로그램 경로·회사·부모 프로세스, 화면 설정만 기록.
// v3: 트랙맨 계열은 프로그램(pid)별로 따로 기록, 스레드별 CPU(ComponentManager·TPS), TPS 화면 스레드 상태,
//     측정 중 새로 쓰인 기록(로그) 파일의 줄 수(내용은 가린 짧은 표본만), nvidia-smi GPU 단계·클럭.
// 화면 내용·창 제목·명령줄·키보드·마우스 입력은 읽지 않는다. (C# 5 문법만 사용 - Windows PowerShell 5.1 의 Add-Type 호환)
// 바꾸는 것은 -Experiment 를 직접 고르고 Y 를 눌렀을 때만(우선순위·CPU 배정), 끝나면 되돌린다.
public class GptPid {
  public uint Pid; public string Name; public long Create; public double StartMs = -1;
  public double[] Cyc, Cpu, Io; public int Threads, ThreadsMax, Handles; public double PrivMB, TotMs, TotIo;
  public bool ThreadsTracked;
}
public class GptThr { public uint Pid, Tid; public double Last, Tot; }
public class GptLogFile {
  public string Path, Base, Shown, Err = ""; public long Pos, Bytes; public bool Sensitive, Utf16, Capped, Started, New;
  public int Lines, Parsed, Kept, Reads, OpenFails; public double OffsetMs = double.NaN; public bool UseTs;
  public double[] PollCnt; public List<double> TsMs = new List<double>(); public List<double> Diff = new List<double>();
  public string Partial = "";
}
public class GptLogLine { public int File; public double TArr, TTs; public string Text, Tmpl; }
public class GptSeg {
  public string Name = ""; public double T0, T1, ProbeN, Over100, Episodes, EpisodesPerMin, StallMsPerMin, ProbeMax;
  public double StepAmp, StepBase, StepWidth, StepP, TpsCpu; public int StepHits, StepCycles; public bool StepLocked, HasStep;
}
public class GptExpItem { public int Pid; public string Name = ""; public long StartTicks; public string What = "", Orig = "", New = "", Err = ""; public bool Applied, Reverted; }
public class GptFinding {
  public string Kind; public string Name; public double PeriodSec; public double Strength; public double PerCycle; public double Total;
}

// 한 시계열이 기준 박자(P)에 얼마나 맞물려 움직이는지 (박자로 접어서 본 결과)
public class GptLock {
  public string Series; public string Name; public string Kind;   // Kind: cpu | io | gpu | probe | sys
  public bool Burst;          // true: 그 순간 몰아서 일함(치솟음), false: 그 순간 멈춤(움푹 꺼짐)
  public bool Locked; public bool Family;
  public double AmpPerSec, BasePerSec, Rel, WidthMs, OnsetMs, PeakMs, LagMs, Consistency, Corr, Z, Score;
  public int Hits, Cycles;
}

public static class GptStutter {
  // ---------- 수집 결과 ----------
  public static int Count;                 // 표본 수
  public static int TickMs = 25;
  public static double DurationMs;
  public static string Mode = "native";    // native | managed
  public static string Error = "";
  public static int Fails;
  public static double[] T;                // 표본 시각(ms)
  public static double[] Dpc;              // 표본 사이 DPC+인터럽트 시간(ms, 전 코어 합)
  public static double[] Busy;             // 표본 사이 전체 CPU 사용 시간(ms, 전 코어 합)
  public static uint[] Fg;                 // 앞창 프로세스 id
  public static List<string> Names = new List<string>();
  public static List<double[]> Cyc = new List<double[]>();   // 이름별 표본 사이 CPU 사이클
  public static List<double[]> Cpu = new List<double[]>();   // 이름별 표본 사이 CPU 시간(ms)
  public static List<double[]> Io = new List<double[]>();    // 이름별 표본 사이 입출력 횟수(디스크+네트워크+기타)
  public static List<List<double>> StartT = new List<List<double>>();  // 이름별 새 프로세스 시작 시각(ms)
  public static double[] EvT; public static uint[] EvId; public static uint[] EvPid; public static long[] EvHwnd; public static int EvCount;
  public static Dictionary<long, string> HwndClass = new Dictionary<long, string>();
  public static Dictionary<uint, string> PidName = new Dictionary<uint, string>();
  public static Dictionary<uint, uint> PidParent = new Dictionary<uint, uint>();     // pid → 부모 pid (native 방식에서만)
  public static Dictionary<uint, double> PidCpu = new Dictionary<uint, double>();    // pid → 측정 중 CPU ms
  public static int SelfPid;
  public const string SelfTag = "(진단 자신)";

  // 프로그램 정보 (이름별): 회사·설명·버전·실행 파일 경로. 트랙맨 계열 판별에 쓴다.
  public static Dictionary<string, string> Company = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
  public static Dictionary<string, string> Descr = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
  public static Dictionary<string, string> Version = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
  public static Dictionary<string, string> ImagePath = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
  public static Dictionary<string, bool> FamilyExtra = new Dictionary<string, bool>(StringComparer.OrdinalIgnoreCase);   // HashSet 은 System.Core 에 있어 Add-Type(5.1) 기본 참조에 없을 수 있으므로 Dictionary 사용

  // 설정 (측정 전에 바꿀 수 있음)
  public static bool ProbeEnabled = true;
  public static bool GpuEnabled = true;
  public static string TpsHint = "TrackMan.Gui.Shell";

  class PState { public int ni; public uint pid; public double cyc, cpu, io, tot; public GptPid gp; public bool thr; }
  static Dictionary<long, PState> st = new Dictionary<long, PState>();
  static Dictionary<string, int> nameIdx = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
  static volatile bool stop;
  static Stopwatch sw;
  static int maxSamples;
  const int MaxEv = 200000;

  // ---------- Windows API ----------
  [DllImport("ntdll.dll")] static extern int NtQuerySystemInformation(int cls, IntPtr buf, int len, out int retLen);
  [DllImport("winmm.dll")] static extern uint timeBeginPeriod(uint ms);
  [DllImport("winmm.dll")] static extern uint timeEndPeriod(uint ms);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr hwnd, StringBuilder sb, int max);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr hwnd, uint flags);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr hwnd);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
  [DllImport("user32.dll")] static extern bool IsHungAppWindow(IntPtr hwnd);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr hwnd, int idx);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr hwnd, out RECT r);
  [DllImport("user32.dll", SetLastError = true)] static extern IntPtr SendMessageTimeout(IntPtr hwnd, uint msg, IntPtr wp, IntPtr lp, uint flags, uint timeoutMs, out IntPtr result);
  delegate bool EnumProc(IntPtr hwnd, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);
  delegate void WinEventProc(IntPtr hook, uint ev, IntPtr hwnd, int idObject, int idChild, uint thread, uint time);
  [DllImport("user32.dll")] static extern IntPtr SetWinEventHook(uint evMin, uint evMax, IntPtr hmod, WinEventProc cb, uint pid, uint tid, uint flags);
  [DllImport("user32.dll")] static extern bool UnhookWinEvent(IntPtr h);
  [DllImport("user32.dll")] static extern bool PeekMessage(out MSG m, IntPtr hwnd, uint min, uint max, uint remove);
  [DllImport("user32.dll")] static extern bool TranslateMessage(ref MSG m);
  [DllImport("user32.dll")] static extern IntPtr DispatchMessage(ref MSG m);
  [StructLayout(LayoutKind.Sequential)] struct MSG { public IntPtr hwnd; public uint message; public IntPtr wParam; public IntPtr lParam; public uint time; public int ptX; public int ptY; }
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
  static WinEventProc cbKeep;
  [DllImport("kernel32.dll")] static extern IntPtr GetConsoleWindow();
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr h, uint flags, StringBuilder sb, ref int size);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  // 이 진단 창을 최소화(6)/복원(9). 다른 프로그램 창은 건드리지 않는다.
  public static void ConsoleWindow(int cmd, bool front) {
    try { IntPtr h = GetConsoleWindow(); if (h != IntPtr.Zero) { ShowWindow(h, cmd); if (front) SetForegroundWindow(h); } } catch { }
  }

  // ---------- 준비 ----------
  public static void Reset(int seconds, int tickMs) {
    TickMs = tickMs; maxSamples = seconds * 1000 / tickMs + 64;
    Count = 0; Fails = 0; Error = ""; Mode = "native"; DurationMs = 0;
    T = new double[maxSamples]; Dpc = new double[maxSamples]; Busy = new double[maxSamples]; Fg = new uint[maxSamples];
    Names.Clear(); Cyc.Clear(); Cpu.Clear(); Io.Clear(); StartT.Clear(); st.Clear(); nameIdx.Clear(); PidName.Clear(); HwndClass.Clear();
    PidParent.Clear(); PidCpu.Clear();
    EvT = new double[MaxEv]; EvId = new uint[MaxEv]; EvPid = new uint[MaxEv]; EvHwnd = new long[MaxEv]; EvCount = 0;
    probeMax = maxSamples; ProbeT = new double[probeMax]; ProbeMs = new double[probeMax]; ProbeFlag = new byte[probeMax]; ProbeN = 0;
    ProbeNote = ""; ProbeTargets = 0; ProbeWin = ""; ProbeHung = 0; ProbeTimeouts = 0; ProbeErrors = 0; ProbeLastErr = 0;
    gpuMax = seconds * 10 + 32; GpuT = new double[gpuMax]; GpuN = 0; GpuKeys.Clear(); GpuVals.Clear(); gpuKeyIdx.Clear();
    GpuNote = ""; GpuReads = 0; GpuCostAvgMs = 0; GpuCostMaxMs = 0; GpuFirstMs = 0; GpuIntervalMs = 100; GpuInstances = 0;
    ResetV3(seconds);
  }
  public static int NameIndex(string nm) {
    int i;
    if (nameIdx.TryGetValue(nm, out i)) return i;
    i = Names.Count; nameIdx[nm] = i; Names.Add(nm);
    Cyc.Add(new double[maxSamples]); Cpu.Add(new double[maxSamples]); Io.Add(new double[maxSamples]); StartT.Add(new List<double>());
    return i;
  }

  // ---------- 실행 (seconds 초 동안 막고 있다가 돌아온다) ----------
  public static void Run(int seconds, int tickMs) {
    Reset(seconds, tickMs);
    SelfPid = Process.GetCurrentProcess().Id;
    try { PrescanFamily(); } catch { }
    if (LogEnabled) { try { LogDiscover(); } catch (Exception e) { LogNote = "기록 파일 찾기 실패 (" + e.GetType().Name + ")"; } } else LogNote = "끔";
    stop = false; RunStartLocal = DateTime.Now; sw = Stopwatch.StartNew();
    Thread h = new Thread(Hooker); h.IsBackground = true; h.Start();
    Thread pr = null, gp = null, lg = null;
    if (ProbeEnabled) { pr = new Thread(Prober); pr.IsBackground = true; pr.Start(); } else ProbeNote = "끔";
    if (GpuEnabled) { gp = new Thread(GpuSampler); gp.IsBackground = true; gp.Priority = ThreadPriority.BelowNormal; gp.Start(); } else GpuNote = "끔";
    if (LogEnabled && LogFiles.Count > 0) { lg = new Thread(LogSampler); lg.IsBackground = true; lg.Priority = ThreadPriority.BelowNormal; lg.Start(); }
    if (NvEnabled) { try { NvStart(); } catch (Exception e) { NvNote = "nvidia-smi 실행 실패 (" + e.GetType().Name + ")"; NvKill(); } } else NvNote = "끔";
    bool tb = false;
    try {
      try { timeBeginPeriod(1); tb = true; } catch { }
      Thread s = new Thread(delegate() { try { Sampler(seconds * 1000.0); } catch (Exception e) { Error = e.GetType().Name + ": " + e.Message; } });
      s.IsBackground = true; s.Start(); s.Join();
    }
    finally {
      stop = true;
      NvKill();     // 무슨 일이 있어도 nvidia-smi 는 여기서 끈다
      if (tb) { try { timeEndPeriod(1); } catch { } }
    }
    h.Join(1500);
    if (pr != null) pr.Join(1500);     // 응답 검사는 한 번에 최대 1초까지만 기다리므로 1.5초 안에 끝난다
    if (gp != null) gp.Join(1500);
    if (lg != null) lg.Join(2500);
    if (ThrN >= MaxThrEnt) ThreadNote = (ThreadNote == "" ? "" : ThreadNote + " / ") + "스레드 기록 한도 도달 (앞 " + (T[Math.Min(Count - 1, ThrI[MaxThrEnt - 1])] / 1000.0).ToString("0", CultureInfo.InvariantCulture) + "초만 스레드별 분석)";
    DurationMs = Count > 0 ? T[Count - 1] : 0;
    foreach (KeyValuePair<long, PState> kv in st) { double c; PidCpu.TryGetValue(kv.Value.pid, out c); PidCpu[kv.Value.pid] = c + kv.Value.tot; }
  }

  // ---------- 표본 수집 ----------
  static IntPtr buf = IntPtr.Zero; static int bufLen = 0;
  static IntPtr pbuf = IntPtr.Zero; static int plen = 0;
  static double lastDpc, lastBusy; static bool haveSys;

  static void Sampler(double durMs) {
    Thread.CurrentThread.Priority = ThreadPriority.Highest;
    string selfName = Process.GetCurrentProcess().ProcessName;
    bool native = (IntPtr.Size == 8);
    if (!native) Mode = "managed";
    if (native) {
      bufLen = 1 << 21; buf = Marshal.AllocHGlobal(bufLen);
      int ncpu = Math.Max(1, Math.Min(64, Environment.ProcessorCount)); plen = 48 * ncpu; pbuf = Marshal.AllocHGlobal(plen);
    }
    haveSys = false;
    double next = 0;
    while (Count < maxSamples) {
      double now = sw.Elapsed.TotalMilliseconds;
      if (now >= durMs) break;
      if (now < next) { Thread.Sleep(1); continue; }
      next += TickMs; if (next <= now) next = now + TickMs;
      int i = Count;
      T[i] = now;
      if (native) {
        bool ok; try { ok = SampleNative(i); } catch { ok = false; }
        if (i == 0) {
          string me;
          if (!ok || !PidName.TryGetValue((uint)SelfPid, out me) || !string.Equals(me, selfName, StringComparison.OrdinalIgnoreCase)) {
            // 구조가 예상과 다르면(아주 옛/특수 윈도우) 느리지만 안전한 방식으로 바꾼다
            native = false; Mode = "managed"; if (TickMs < 100) TickMs = 100;
            int keepMax = maxSamples; Names.Clear(); Cyc.Clear(); Cpu.Clear(); Io.Clear(); StartT.Clear(); st.Clear(); nameIdx.Clear(); PidName.Clear(); PidParent.Clear(); maxSamples = keepMax;
            PidSer.Clear(); Thr.Clear(); thrIdx.Clear(); ThrN = 0; ThreadNote = "간이 방식이라 스레드는 못 봄";
            SampleManaged(i);
          }
        }
        else if (!ok) Fails++;
      }
      else SampleManaged(i);
      if (Mode == "native") SampleSystem(i);
      try { uint fp; IntPtr fg = GetForegroundWindow(); if (fg != IntPtr.Zero) { GetWindowThreadProcessId(fg, out fp); Fg[i] = fp; } } catch { }
      Count++;
    }
    if (buf != IntPtr.Zero) { Marshal.FreeHGlobal(buf); buf = IntPtr.Zero; }
    if (pbuf != IntPtr.Zero) { Marshal.FreeHGlobal(pbuf); pbuf = IntPtr.Zero; }
  }

  // SYSTEM_PROCESS_INFORMATION (64비트): +0 다음 항목, +24 CycleTime, +32 CreateTime, +40 UserTime, +48 KernelTime,
  //   +56 이름 길이, +64 이름 포인터, +80 프로세스 id, +88 부모 프로세스 id, +208/216/224 읽기·쓰기·기타 입출력 횟수
  static bool SampleNative(int i) {
    int ret; int s = NtQuerySystemInformation(5, buf, bufLen, out ret);
    int tries = 0;
    while (s == unchecked((int)0xC0000004) && tries++ < 3) {
      Marshal.FreeHGlobal(buf); bufLen = Math.Max(bufLen * 2, ret + 262144); buf = Marshal.AllocHGlobal(bufLen);
      s = NtQuerySystemInformation(5, buf, bufLen, out ret);
    }
    if (s != 0) return false;
    long baseAddr = buf.ToInt64(); long off = 0; int guard = 0;
    while (guard++ < 20000) {
      if (off + 256 > bufLen) break;
      IntPtr p = new IntPtr(baseAddr + off);
      int nx = Marshal.ReadInt32(p);
      long pid = Marshal.ReadInt64(p, 80);
      if (pid != 0) {
        long create = Marshal.ReadInt64(p, 32);
        long key = unchecked(create * 1000003L + pid);
        double cyc = (double)(ulong)Marshal.ReadInt64(p, 24);
        double cpu = (Marshal.ReadInt64(p, 40) + Marshal.ReadInt64(p, 48)) / 10000.0;
        double io = (double)Marshal.ReadInt64(p, 208) + (double)Marshal.ReadInt64(p, 216) + (double)Marshal.ReadInt64(p, 224);
        PState ps;
        if (!st.TryGetValue(key, out ps)) {
          string nm = null; int nl = (ushort)Marshal.ReadInt16(p, 56); IntPtr nb = Marshal.ReadIntPtr(p, 64);
          if (nl > 0 && nl < 1024 && nb != IntPtr.Zero) { try { nm = Marshal.PtrToStringUni(nb, nl / 2); } catch { nm = null; } }
          if (string.IsNullOrEmpty(nm)) nm = (pid == 4) ? "System" : ("pid" + pid.ToString(CultureInfo.InvariantCulture));
          if (nm.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)) nm = nm.Substring(0, nm.Length - 4);
          ps = new PState(); ps.ni = NameIndex(pid == SelfPid ? SelfTag : nm); ps.pid = (uint)pid; st[key] = ps; PidName[(uint)pid] = nm;
          try { PidParent[(uint)pid] = (uint)Marshal.ReadInt64(p, 88); } catch { }
          if (i == 0) { ps.cyc = cyc; ps.cpu = cpu; ps.io = io; }
          else { StartT[ps.ni].Add(T[i]); }     // 측정 도중 새로 실행된 프로세스: 누적값 전부가 이번 구간 몫
          if (pid != SelfPid && PidSer.Count < MaxPidSer && TrackPid(nm, (uint)pid)) {
            GptPid g = new GptPid(); g.Pid = (uint)pid; g.Name = nm; g.Create = create; g.StartMs = i == 0 ? -1 : T[i];
            g.Cyc = new double[maxSamples]; g.Cpu = new double[maxSamples]; g.Io = new double[maxSamples];
            ps.gp = g; ps.thr = ThreadName(nm); g.ThreadsTracked = ps.thr; PidSer.Add(g);
          }
        }
        double d, dc = 0, du = 0, di = 0;
        d = cyc - ps.cyc; if (d > 0) { Cyc[ps.ni][i] += d; dc = d; } ps.cyc = cyc;
        d = cpu - ps.cpu; if (d > 0) { Cpu[ps.ni][i] += d; ps.tot += d; du = d; } ps.cpu = cpu;
        d = io - ps.io; if (d > 0) { Io[ps.ni][i] += d; di = d; } ps.io = io;
        if (ps.gp != null) {
          GptPid g = ps.gp; g.Cyc[i] += dc; g.Cpu[i] += du; g.Io[i] += di;
          int nt = Marshal.ReadInt32(p, 4); g.Threads = nt; if (nt > g.ThreadsMax) g.ThreadsMax = nt;
          g.Handles = Marshal.ReadInt32(p, 96); g.PrivMB = Marshal.ReadInt64(p, 200) / 1048576.0;
          if (ps.thr && ThreadsOk) { long end = nx > 0 ? off + nx : bufLen; SampleThreads(p, end - off, nt, ps.pid, i); }
        }
      }
      if (nx <= 0) break;
      off += nx;
    }
    return true;
  }

  static Dictionary<int, double> mLast = new Dictionary<int, double>();
  static void SampleManaged(int i) {
    if (i == 0) mLast.Clear();
    Process[] all;
    try { all = Process.GetProcesses(); } catch { Fails++; return; }
    foreach (Process p in all) {
      try {
        int pid = p.Id; if (pid == 0) continue;
        double cpu = p.TotalProcessorTime.TotalMilliseconds;
        string nm = p.ProcessName; if (string.IsNullOrEmpty(nm)) nm = "pid" + pid;
        int ni = NameIndex(pid == SelfPid ? SelfTag : nm); PidName[(uint)pid] = nm;
        double last;
        if (mLast.TryGetValue(pid, out last)) { double d = cpu - last; if (d > 0) Cpu[ni][i] += d; else if (d < 0) { Cpu[ni][i] += cpu; StartT[ni].Add(T[i]); } }
        else if (i > 0) { Cpu[ni][i] += cpu; StartT[ni].Add(T[i]); }
        mLast[pid] = cpu;
      }
      catch { }
      finally { try { p.Dispose(); } catch { } }
    }
  }

  // SYSTEM_PROCESSOR_PERFORMANCE_INFORMATION (코어당 48바이트): +0 Idle, +8 Kernel(Idle 포함), +16 User, +24 Dpc, +32 Interrupt
  static void SampleSystem(int i) {
    try {
      int ret; int s = NtQuerySystemInformation(8, pbuf, plen, out ret);
      if (s != 0 || ret < 48) return;
      int n = Math.Min(plen, ret) / 48; double dpc = 0, busy = 0;
      for (int c = 0; c < n; c++) {
        int b = c * 48;
        long idle = Marshal.ReadInt64(pbuf, b), kern = Marshal.ReadInt64(pbuf, b + 8), user = Marshal.ReadInt64(pbuf, b + 16);
        dpc += (Marshal.ReadInt64(pbuf, b + 24) + Marshal.ReadInt64(pbuf, b + 32)) / 10000.0;
        busy += (kern + user - idle) / 10000.0;
      }
      if (haveSys) { double d = dpc - lastDpc; if (d > 0) Dpc[i] = d; d = busy - lastBusy; if (d > 0) Busy[i] = d; }
      lastDpc = dpc; lastBusy = busy; haveSys = true;
    }
    catch { }
  }

  // ---------- TPS 화면 응답 검사 ----------
  // 0.025초마다 TPS 창에 "아무 일도 안 하는" 메시지(WM_NULL)를 보내 TPS 화면 스레드가 받아 처리할 때까지 걸린 시간을 잰다.
  // TPS 화면 스레드가 멈춰 있으면 그만큼 늦게 돌아온다 → 화면 멈춤을 직접 잰다. 한 번에 최대 1초만 기다린다(별도 스레드).
  public static double[] ProbeT, ProbeMs; public static byte[] ProbeFlag;   // 시작 시각, 왕복 ms, 0=정상 1=1초 넘김 2=응답없음(hung)
  public static int ProbeN, ProbeTargets, ProbeHung, ProbeTimeouts, ProbeErrors, ProbeLastErr; public static string ProbeNote = "", ProbeWin = "";
  static int probeMax;
  static EnumProc probeEnum;
  static List<IntPtr> probeCand = new List<IntPtr>();
  static Dictionary<uint, bool> probePids = new Dictionary<uint, bool>();

  static void Prober() {
    try {
      IntPtr h = IntPtr.Zero; double nextFind = 0, next = 0;
      probeEnum = new EnumProc(ProbeEnumCb);
      while (!stop && ProbeN < probeMax) {
        double now = sw.Elapsed.TotalMilliseconds;
        if (now < next) { Thread.Sleep(1); continue; }
        next += 25; if (next <= now) next = now + 25;
        // 창 찾기는 못 찾았을 때 0.5초, 찾았을 때 2초마다만 (매 0.025초마다 프로세스 목록을 뒤지지 않도록)
        if (now >= nextFind) {
          IntPtr nh = FindTpsWindow();
          if (nh != h && nh != IntPtr.Zero) ProbeTargets++;
          h = nh; nextFind = now + (h == IntPtr.Zero ? 500 : 2000);
        }
        if (h == IntPtr.Zero) { if (ProbeNote == "") ProbeNote = "TPS 창을 못 찾음"; continue; }
        IntPtr res;
        double t0 = sw.Elapsed.TotalMilliseconds;
        IntPtr ok = SendMessageTimeout(h, 0x0000, IntPtr.Zero, IntPtr.Zero, 0x0002, 1000, out res);   // WM_NULL, SMTO_NORMAL|SMTO_ABORTIFHUNG
        int err = ok == IntPtr.Zero ? Marshal.GetLastWin32Error() : 0;
        double t1 = sw.Elapsed.TotalMilliseconds;
        if (stop) break;
        byte flag = 0; double ms = t1 - t0;
        if (ok == IntPtr.Zero) {
          if (!IsWindow(h)) { h = IntPtr.Zero; nextFind = 0; continue; }
          if (err == 1460 && ms >= 900) { flag = 1; ProbeTimeouts++; }
          else if (IsHungAppWindow(h)) { flag = 2; ProbeHung++; if (ms < 1000) ms = 1000; }
          else {
            // 그 밖의 실패(권한 등): 멈춤으로 세지 않는다. 계속 실패하면 검사를 그만둔다.
            ProbeErrors++; ProbeLastErr = err;
            if (ProbeErrors >= 40 && ProbeN < ProbeErrors) { ProbeNote = "응답 검사 불가 (오류 " + err + ")"; break; }
            continue;
          }
        }
        int k = ProbeN; if (k >= probeMax) break;
        ProbeT[k] = t0; ProbeMs[k] = ms; ProbeFlag[k] = flag; ProbeN = k + 1;
      }
      if (ProbeN > 0) ProbeNote = ProbeErrors > 0 ? ("실패 " + ProbeErrors + "번(오류 " + ProbeLastErr + ")") : "";
    }
    catch (Exception e) { ProbeNote = "응답 검사 불가 (" + e.GetType().Name + ")"; }
  }
  static bool ProbeEnumCb(IntPtr w, IntPtr l) {
    try {
      uint pid; GetWindowThreadProcessId(w, out pid);
      if (probePids.ContainsKey(pid) && IsWindowVisible(w) && !IsIconic(w)) probeCand.Add(w);
    }
    catch { }
    return true;
  }
  // TPS 창 고르기: TPS 창이 맨 앞이면 그 창, 아니면 보이는 TPS 창 중 가장 큰 창
  static IntPtr FindTpsWindow() {
    probePids.Clear(); probeCand.Clear();
    Process[] ps = new Process[0];
    try { ps = Process.GetProcessesByName(TpsHint); } catch { }
    foreach (Process p in ps) { try { probePids[(uint)p.Id] = true; } catch { } finally { try { p.Dispose(); } catch { } } }
    if (probePids.Count == 0) return IntPtr.Zero;
    IntPtr pick = IntPtr.Zero; bool front = false;
    IntPtr fg = GetForegroundWindow();
    if (fg != IntPtr.Zero) {
      IntPtr root = GetAncestor(fg, 2); if (root == IntPtr.Zero) root = fg;
      uint fp; GetWindowThreadProcessId(root, out fp);
      if (probePids.ContainsKey(fp) && IsWindowVisible(root)) { pick = root; front = true; }
    }
    EnumWindows(probeEnum, IntPtr.Zero);
    if (pick == IntPtr.Zero) {
      long best = 0;
      foreach (IntPtr w in probeCand) {
        RECT r; if (!GetWindowRect(w, out r)) continue;
        long a = (long)(r.R - r.L) * (r.B - r.T);
        if (a > best) { best = a; pick = w; }
      }
    }
    if (pick != IntPtr.Zero) {
      uint upid; uint utid = GetWindowThreadProcessId(pick, out upid); UiPid = upid; UiTid = utid;   // TPS 화면 스레드 (상태만 본다)
      RECT r; GetWindowRect(pick, out r);
      StringBuilder sb = new StringBuilder(128); GetClassName(pick, sb, 128);
      Dictionary<uint, bool> th = new Dictionary<uint, bool>(); foreach (IntPtr w in probeCand) { uint pp; th[GetWindowThreadProcessId(w, out pp)] = true; }
      ProbeWin = TpsHint + " 창 " + (r.R - r.L) + "x" + (r.B - r.T) + " @" + r.L + "," + r.T + (front ? " (맨앞)" : " (가장 큰 창)")
        + " · 보이는 TPS 창 " + probeCand.Count + "개 · 화면 스레드 " + th.Count + "개 · 창 종류 " + ClassKind(sb.ToString());
    }
    return pick;
  }
  // 창 클래스에서 고유 번호(guid)는 빼고 종류만
  static string ClassKind(string c) { int i = c.IndexOf(';'); return i > 0 ? c.Substring(0, i) + "]" : c; }

  // ---------- GPU 엔진 사용률 (PDH "GPU Engine(*)\Utilization Percentage" 원시값) ----------
  [DllImport("pdh.dll", CharSet = CharSet.Unicode)] static extern uint PdhOpenQuery(string src, IntPtr user, out IntPtr q);
  [DllImport("pdh.dll", CharSet = CharSet.Unicode)] static extern uint PdhAddEnglishCounter(IntPtr q, string path, IntPtr user, out IntPtr c);
  [DllImport("pdh.dll")] static extern uint PdhCollectQueryData(IntPtr q);
  [DllImport("pdh.dll", CharSet = CharSet.Unicode)] static extern uint PdhGetRawCounterArray(IntPtr c, ref uint bufSize, out uint count, IntPtr buf);
  [DllImport("pdh.dll")] static extern uint PdhCloseQuery(IntPtr q);
  public static double[] GpuT; public static int GpuN;                          // 읽은 시각(ms)
  public static List<string> GpuKeys = new List<string>();                      // "pid|engtype"
  public static List<double[]> GpuVals = new List<double[]>();                  // 직전 읽기 이후 엔진 사용 시간(ms)
  public static string GpuNote = ""; public static int GpuReads, GpuInstances; public static double GpuCostAvgMs, GpuCostMaxMs, GpuFirstMs, GpuIntervalMs = 100;
  static Dictionary<string, int> gpuKeyIdx = new Dictionary<string, int>();
  static int gpuMax;

  static void GpuSampler() {
    IntPtr q = IntPtr.Zero, c;
    IntPtr gbuf = IntPtr.Zero; uint gcap = 0;
    try {
      if (IntPtr.Size != 8) { GpuNote = "32비트라 생략"; return; }
      if (PdhOpenQuery(null, IntPtr.Zero, out q) != 0) { GpuNote = "GPU 카운터 열기 실패"; return; }
      uint e = PdhAddEnglishCounter(q, "\\GPU Engine(*)\\Utilization Percentage", IntPtr.Zero, out c);
      if (e != 0) { GpuNote = "GPU 카운터 없음 (0x" + e.ToString("X") + ")"; return; }
      Dictionary<string, long[]> last = new Dictionary<string, long[]>();
      double[] costs = new double[10]; int ci = 0; double costSum = 0; double nextAt = 0; double lastT = -1; bool firstDone = false;
      while (!stop && GpuN < gpuMax) {
        double now = sw.Elapsed.TotalMilliseconds;
        if (now < nextAt) { Thread.Sleep(5); continue; }
        nextAt = now + GpuIntervalMs;
        double t0 = sw.Elapsed.TotalMilliseconds;
        uint r = PdhCollectQueryData(q);
        uint size = 0, cnt = 0;
        if (r == 0) {
          r = PdhGetRawCounterArray(c, ref size, out cnt, IntPtr.Zero);
          if (r == 0x800007D2 && size > 0) {
            if (size > gcap) { if (gbuf != IntPtr.Zero) Marshal.FreeHGlobal(gbuf); gcap = size + 65536; gbuf = Marshal.AllocHGlobal((int)gcap); }
            size = gcap; r = PdhGetRawCounterArray(c, ref size, out cnt, gbuf);
          }
        }
        double t1 = sw.Elapsed.TotalMilliseconds;
        if (stop) break;     // 측정이 끝난 뒤(분석 중)에는 결과 배열을 건드리지 않는다
        bool first = !firstDone;
        if (r == 0 && gbuf != IntPtr.Zero) {
          GpuInstances = (int)cnt;
          if (cnt > 20000) { GpuNote = "GPU 항목이 너무 많아 중단"; break; }
          int k = GpuN;
          for (int j = 0; j < cnt; j++) {
            IntPtr it = new IntPtr(gbuf.ToInt64() + j * 48L);
            IntPtr np = Marshal.ReadIntPtr(it, 0); if (np == IntPtr.Zero) continue;
            uint cs = (uint)Marshal.ReadInt32(it, 8); if (cs > 1) continue;
            long v1 = Marshal.ReadInt64(it, 24), v2 = Marshal.ReadInt64(it, 32);
            string inst = Marshal.PtrToStringUni(np);
            long[] lv;
            if (last.TryGetValue(inst, out lv)) {
              long d1 = v1 - lv[0];
              if (d1 > 0 && lastT >= 0) {
                string key = GpuKey(inst);
                if (key != null) {
                  int gi;
                  if (!gpuKeyIdx.TryGetValue(key, out gi)) { if (GpuKeys.Count >= 600) continue; gi = GpuKeys.Count; gpuKeyIdx[key] = gi; GpuKeys.Add(key); GpuVals.Add(new double[gpuMax]); }
                  GpuVals[gi][k] += d1 / 10000.0;   // 100ns → ms
                }
              }
              lv[0] = v1; lv[1] = v2;
            }
            else if (last.Count < 20000) last[inst] = new long[] { v1, v2 };
          }
          if (lastT >= 0) { GpuT[k] = t1; GpuN = k + 1; }
          else { GpuT[0] = t1; GpuN = 1; }     // 첫 읽기는 기준값만 (0번 칸 = 기준 시각)
          lastT = t1;
        }
        else if (first) { GpuNote = r == 0 ? "GPU 항목 없음" : ("GPU 값을 못 읽음 (0x" + r.ToString("X") + ")"); break; }
        double cost = t1 - t0;
        if (first) { firstDone = true; GpuFirstMs = cost; if (cost > 4000) { GpuNote = "GPU 첫 읽기가 너무 느려 중단 (" + cost.ToString("0") + "ms)"; break; } }
        else {
          GpuReads++; if (cost > GpuCostMaxMs) GpuCostMaxMs = cost; costSum += cost; GpuCostAvgMs = costSum / GpuReads;
          costs[ci++ % 10] = cost;
          if (cost > 1000) { GpuNote = "GPU 읽기가 1초를 넘어 중단"; break; }
          if (ci >= 10) {
            double a = 0; for (int j = 0; j < 10; j++) a += costs[j]; a /= 10;
            if (a > 60) { GpuNote = "GPU 읽기 비용이 커서 중단 (평균 " + a.ToString("0") + "ms)"; break; }
            if (a > 25 && GpuIntervalMs < 500) GpuIntervalMs = 500; else if (a > 10 && GpuIntervalMs < 250) GpuIntervalMs = 250;
          }
        }
      }
    }
    catch (Exception ex) { GpuNote = "GPU 측정 불가 (" + ex.GetType().Name + ")"; }
    finally {
      try { if (q != IntPtr.Zero) PdhCloseQuery(q); } catch { }
      if (gbuf != IntPtr.Zero) { try { Marshal.FreeHGlobal(gbuf); } catch { } }
    }
  }
  // "pid_1234_luid_0x0_0xD1E6_phys_0_eng_3_engtype_VideoDecode" → "1234|VideoDecode"
  public static string GpuKey(string inst) {
    if (inst == null) return null;
    int a = inst.IndexOf("pid_", StringComparison.Ordinal); if (a < 0) return null; a += 4;
    int b = a; while (b < inst.Length && char.IsDigit(inst[b])) b++;
    if (b == a) return null;
    int e = inst.IndexOf("engtype_", StringComparison.Ordinal); if (e < 0) return null;
    string et = inst.Substring(e + 8); int h = et.IndexOf('#'); if (h >= 0) et = et.Substring(0, h);
    et = et.Trim(); if (et.Length == 0) et = "?";
    return inst.Substring(a, b - a) + "|" + et;
  }

  // ---------- 창 이벤트 (어느 프로그램의 창이 언제 뜨고·바뀌고·앞으로 나왔는지. 내용은 읽지 않음) ----------
  static void Hooker() {
    IntPtr h1 = IntPtr.Zero, h2 = IntPtr.Zero, h3 = IntPtr.Zero;
    try {
      cbKeep = new WinEventProc(OnEvent);
      h1 = SetWinEventHook(0x0003, 0x0003, IntPtr.Zero, cbKeep, 0, 0, 2);   // 앞창 전환
      h2 = SetWinEventHook(0x0016, 0x0017, IntPtr.Zero, cbKeep, 0, 0, 2);   // 최소화/복원
      h3 = SetWinEventHook(0x8000, 0x800C, IntPtr.Zero, cbKeep, 0, 0, 2);   // 창 생성·표시·순서·이동·이름
      MSG m;
      while (!stop) {
        while (PeekMessage(out m, IntPtr.Zero, 0, 0, 1)) { TranslateMessage(ref m); DispatchMessage(ref m); }
        Thread.Sleep(4);
      }
    }
    catch { }
    finally {
      try { if (h1 != IntPtr.Zero) UnhookWinEvent(h1); if (h2 != IntPtr.Zero) UnhookWinEvent(h2); if (h3 != IntPtr.Zero) UnhookWinEvent(h3); } catch { }
    }
  }
  static void OnEvent(IntPtr hook, uint ev, IntPtr hwnd, int idObject, int idChild, uint thread, uint time) {
    try {
      if (stop || hwnd == IntPtr.Zero || idChild != 0 || (idObject != 0 && idObject != -4)) return;   // 창·창 내용 영역의 이벤트만 (커서·캐럿·내부 항목 제외)
      if (ev >= 0x8006 && ev <= 0x8009) return;
      int n = EvCount; if (n >= MaxEv) return;
      IntPtr root = GetAncestor(hwnd, 2); if (root == IntPtr.Zero) root = hwnd;
      uint pid; GetWindowThreadProcessId(root, out pid);
      if (pid == (uint)SelfPid) return;
      long hk = root.ToInt64();
      if (!HwndClass.ContainsKey(hk)) { StringBuilder sb = new StringBuilder(128); GetClassName(root, sb, 128); HwndClass[hk] = sb.ToString(); }
      EvT[n] = sw.Elapsed.TotalMilliseconds; EvId[n] = ev; EvPid[n] = pid; EvHwnd[n] = hk; EvCount = n + 1;
    }
    catch { }
  }
  public static string EvName(uint ev) {
    switch (ev) {
      case 0x0003: return "앞창전환"; case 0x0016: return "최소화"; case 0x0017: return "복원";
      case 0x8000: return "창생성"; case 0x8001: return "창소멸"; case 0x8002: return "창표시"; case 0x8003: return "창숨김";
      case 0x8004: return "창순서변경"; case 0x8005: return "포커스"; case 0x800A: return "창상태변경"; case 0x800B: return "창이동·크기"; case 0x800C: return "창이름변경";
    }
    return "ev" + ev.ToString("X");
  }

  // ---------- 지금 떠 있는 창 목록 (제목은 읽지 않음: 프로그램·창 클래스·위치·'항상 위' 여부) ----------
  public static List<string> Windows() {
    List<string> o = new List<string>();
    try {
      EnumWindows(delegate(IntPtr h, IntPtr l) {
        try {
          if (!IsWindowVisible(h)) return true;
          RECT r; if (!GetWindowRect(h, out r)) return true;
          int w = r.R - r.L, ht = r.B - r.T; if (w <= 0 || ht <= 0) return true;
          uint pid; GetWindowThreadProcessId(h, out pid);
          int ex = GetWindowLong(h, -20);
          StringBuilder sb = new StringBuilder(128); GetClassName(h, sb, 128);
          string nm = "?"; try { nm = Process.GetProcessById((int)pid).ProcessName; } catch { }
          o.Add(nm + "\t" + sb.ToString() + "\t" + ((ex & 0x8) != 0 ? "항상위" : "-") + "\t" + ((ex & 0x80000) != 0 ? "투명겹침" : "-") + "\t"
            + r.L + "," + r.T + " " + w + "x" + ht);
        }
        catch { }
        return true;
      }, IntPtr.Zero);
    }
    catch { }
    return o;
  }

  // ---------- 프로그램 정보: 실행 파일 경로 → 회사·설명·버전 (트랙맨 계열 판별용) ----------
  public static void CollectProcInfo() {
    Dictionary<string, bool> seenPath = new Dictionary<string, bool>(StringComparer.OrdinalIgnoreCase);
    List<KeyValuePair<uint, string>> l = new List<KeyValuePair<uint, string>>(PidName);
    Stopwatch t = Stopwatch.StartNew();
    foreach (KeyValuePair<uint, string> kv in l) {
      if (t.ElapsedMilliseconds > 8000) break;
      string nm = kv.Value; if (ImagePath.ContainsKey(nm)) continue;
      string path = null;
      try {
        IntPtr h = OpenProcess(0x1000, false, kv.Key);    // PROCESS_QUERY_LIMITED_INFORMATION (읽기 전용)
        if (h != IntPtr.Zero) {
          try { StringBuilder sb = new StringBuilder(1024); int sz = sb.Capacity; if (QueryFullProcessImageName(h, 0, sb, ref sz)) path = sb.ToString(0, sz); }
          finally { CloseHandle(h); }
        }
      }
      catch { }
      if (path == null) { try { Process p = Process.GetProcessById((int)kv.Key); try { path = p.MainModule.FileName; } finally { p.Dispose(); } } catch { } }
      if (string.IsNullOrEmpty(path)) continue;
      ImagePath[nm] = path;
      if (seenPath.ContainsKey(path)) continue; seenPath[path] = true;
      try {
        FileVersionInfo fv = FileVersionInfo.GetVersionInfo(path);
        if (!Company.ContainsKey(nm)) Company[nm] = fv.CompanyName ?? "";
        if (!Descr.ContainsKey(nm)) Descr[nm] = fv.FileDescription ?? "";
        if (!Version.ContainsKey(nm)) Version[nm] = fv.FileVersion ?? "";
      }
      catch { }
    }
  }

  static readonly Regex tmName = new Regex("^(trackman|tps)", RegexOptions.IgnoreCase);
  static readonly string[] ioNames = new string[] { "ComponentManager", "event_tracker", "event_fusion" };
  // 트랙맨 계열: 이름이 TrackMan/TPS 로 시작, 회사가 TrackMan A/S, 경로가 C:\ProgramData\TrackMan 아래(또는 \TrackMan 폴더),
  // 또는 트랙맨 iO 구성요소 이름(ComponentManager·event_tracker·event_fusion)인데 다른 회사 정보가 없는 경우
  public static bool IsFamily(string name) {
    if (string.IsNullOrEmpty(name)) return false;
    string b = name; int sl = b.IndexOf(" / ", StringComparison.Ordinal); if (sl > 0) b = b.Substring(0, sl);
    if (FamilyExtra.ContainsKey(b)) return true;
    if (tmName.IsMatch(b)) return true;
    string co, pa;
    Company.TryGetValue(b, out co); ImagePath.TryGetValue(b, out pa);
    if (!string.IsNullOrEmpty(co) && co.IndexOf("trackman", StringComparison.OrdinalIgnoreCase) >= 0) return true;
    if (!string.IsNullOrEmpty(pa) && (pa.StartsWith(@"C:\ProgramData\TrackMan", StringComparison.OrdinalIgnoreCase) || pa.IndexOf(@"\TrackMan", StringComparison.OrdinalIgnoreCase) >= 0)) return true;
    foreach (string k in ioNames) if (string.Equals(k, b, StringComparison.OrdinalIgnoreCase) && string.IsNullOrEmpty(co) && string.IsNullOrEmpty(pa)) return true;
    return false;
  }
  public static bool IsConsoleHost(string name) {
    return name != null && (name.Equals("OpenConsole", StringComparison.OrdinalIgnoreCase) || name.Equals("conhost", StringComparison.OrdinalIgnoreCase) || name.Equals("WindowsTerminal", StringComparison.OrdinalIgnoreCase));
  }
  static readonly Regex sysName = new Regex("^(System|dwm|csrss|smss|wininit|services|lsass|winlogon|Registry|Memory Compression|svchost|fontdrvhost|Idle|Secure System|MsMpEng|NisSrv|audiodg)$", RegexOptions.IgnoreCase);
  public static bool IsSystem(string name) { return name != null && sysName.IsMatch(name); }

  // 사람이 읽을 이름
  public static string Friendly(string n) {
    if (n == null) return "";
    switch (n.ToLowerInvariant()) {
      case "componentmanager": return "트랙맨 iO 영상처리(ComponentManager)";
      case "event_tracker": return "트랙맨 iO 구성요소(event_tracker)";
      case "event_fusion": return "트랙맨 iO 구성요소(event_fusion)";
      case "trackman.io.service": return "트랙맨 iO 통신 서비스(TrackMan.IO.Service)";
      case "trackman.gui.shell": return "TPS 화면(TrackMan.Gui.Shell)";
      case "trackman.cameracim": return "트랙맨 카메라 모듈(TrackMan.CameraCIM)";
      case "trackman.vmsprocess": return "트랙맨 영상 모듈(TrackMan.VmsProcess)";
      case "openconsole": return "콘솔 창(OpenConsole·윈도우 터미널)";
      case "conhost": return "콘솔 창(conhost)";
      case "windowsterminal": return "윈도우 터미널(WindowsTerminal)";
      case "dwm": return "윈도우 화면 합성(dwm)";
      case "system": return "윈도우 커널·드라이버(System)";
      case "msmpeng": return "윈도우 백신(MsMpEng)";
      case "node": return "타석 에이전트(node)";
    }
    if (IsFamily(n)) return "트랙맨 프로그램(" + n + ")";
    return n;
  }
  // 받침 있는 글자로 끝나면 '이', 아니면 '가' (괄호 앞 한글 기준)
  public static string Josa(string s, string withBatchim, string without) {
    if (string.IsNullOrEmpty(s)) return without;
    string b = s; int p = b.IndexOf('('); if (p > 0) b = b.Substring(0, p);
    b = b.TrimEnd();
    for (int i = b.Length - 1; i >= 0; i--) {
      char c = b[i];
      if (c >= 0xAC00 && c <= 0xD7A3) return ((c - 0xAC00) % 28 != 0) ? withBatchim : without;
      if (char.IsDigit(c)) return ("013678".IndexOf(c) >= 0) ? withBatchim : without;
      if (char.IsLetter(c)) return ("lmn".IndexOf(char.ToLowerInvariant(c)) >= 0) ? withBatchim : without;   // Timer·Manager 처럼 r 로 끝나면 받침 없음
    }
    return without;
  }

  // ---------- 프로세스 관계 (이름·pid·부모 이름만. 명령줄은 읽지 않음) ----------
  static bool TreeInteresting(string nm) {
    if (nm == null) return false;
    return IsFamily(nm) || IsConsoleHost(nm) || Regex.IsMatch(nm, "^(cmd|powershell|pwsh|node)$", RegexOptions.IgnoreCase);
  }
  public static List<string> ProcTree() {
    List<string> o = new List<string>();
    CultureInfo ci = CultureInfo.InvariantCulture;
    Dictionary<uint, List<uint>> kids = new Dictionary<uint, List<uint>>();
    foreach (KeyValuePair<uint, uint> kv in PidParent) { List<uint> l; if (!kids.TryGetValue(kv.Value, out l)) { l = new List<uint>(); kids[kv.Value] = l; } l.Add(kv.Key); }
    Dictionary<uint, bool> show = new Dictionary<uint, bool>();
    foreach (KeyValuePair<uint, string> kv in PidName) {
      if (!TreeInteresting(kv.Value)) continue;
      show[kv.Key] = true;
      List<uint> l; if (kids.TryGetValue(kv.Key, out l)) foreach (uint c in l) show[c] = true;
    }
    List<uint> pids = new List<uint>(show.Keys);
    pids.Sort(delegate(uint a, uint b) { int c = string.Compare(Nm(a), Nm(b), StringComparison.OrdinalIgnoreCase); return c != 0 ? c : a.CompareTo(b); });
    if (pids.Count > 120) pids = pids.GetRange(0, 120);
    foreach (uint p in pids) {
      uint pp; bool hp = PidParent.TryGetValue(p, out pp);
      double c; PidCpu.TryGetValue(p, out c);
      List<uint> l; int nk = kids.TryGetValue(p, out l) ? l.Count : 0;
      string tag = (p == (uint)SelfPid) ? " (진단 자신)" : "";
      o.Add(Nm(p) + tag + "\tpid=" + p.ToString(ci) + "\t부모=" + (hp ? (Nm(pp) + "(" + pp.ToString(ci) + ")") : "?") + "\tCPU=" + c.ToString("0", ci) + "ms\t자식=" + nk.ToString(ci)
        + (IsFamily(Nm(p)) ? "\t트랙맨계열" : ""));
    }
    return o;
  }
  static string Nm(uint pid) { string n; return PidName.TryGetValue(pid, out n) ? n : "?"; }
  // 콘솔 소속을 알아볼 후보 pid: 트랙맨 계열, 그 자식, 콘솔 호스트(conhost)의 부모, 터미널의 자식, 셸·node
  public static List<uint> ConsoleCandidates() {
    Dictionary<uint, bool> s = new Dictionary<uint, bool>();
    foreach (KeyValuePair<uint, string> kv in PidName) {
      string n = kv.Value;
      if (kv.Key == (uint)SelfPid || kv.Key <= 4) continue;
      if (IsFamily(n) || Regex.IsMatch(n, "^(cmd|powershell|pwsh|node|python|java)$", RegexOptions.IgnoreCase)) s[kv.Key] = true;
    }
    foreach (KeyValuePair<uint, uint> kv in PidParent) {
      string pn = Nm(kv.Value), cn = Nm(kv.Key);
      if (IsFamily(pn) || pn.Equals("WindowsTerminal", StringComparison.OrdinalIgnoreCase) || pn.Equals("OpenConsole", StringComparison.OrdinalIgnoreCase)) { if (!IsConsoleHost(cn)) s[kv.Key] = true; }
      if (cn.Equals("conhost", StringComparison.OrdinalIgnoreCase) && kv.Value > 4) s[kv.Value] = true;
    }
    s.Remove((uint)SelfPid);
    List<uint> o = new List<uint>(s.Keys); o.Sort(); if (o.Count > 150) o = o.GetRange(0, 150);
    return o;
  }

  // ---------- 화면(모니터)별 해상도·주사율 ----------
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct DISPLAY_DEVICE {
    public int cb;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string DeviceName;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceString;
    public int StateFlags;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceID;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceKey;
  }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct DEVMODE {
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmDeviceName;
    public short dmSpecVersion, dmDriverVersion, dmSize, dmDriverExtra;
    public int dmFields, dmPositionX, dmPositionY, dmDisplayOrientation, dmDisplayFixedOutput;
    public short dmColor, dmDuplex, dmYResolution, dmTTOption, dmCollate;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmFormName;
    public short dmLogPixels;
    public int dmBitsPerPel, dmPelsWidth, dmPelsHeight, dmDisplayFlags, dmDisplayFrequency;
    public int dmICMMethod, dmICMIntent, dmMediaType, dmDitherType, dmReserved1, dmReserved2, dmPanningWidth, dmPanningHeight;
  }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplayDevices(string dev, uint i, ref DISPLAY_DEVICE dd, uint flags);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplaySettings(string dev, int mode, ref DEVMODE dm);
  public static List<string> Displays() {
    List<string> o = new List<string>();
    try {
      for (uint i = 0; i < 16; i++) {
        DISPLAY_DEVICE dd = new DISPLAY_DEVICE(); dd.cb = Marshal.SizeOf(typeof(DISPLAY_DEVICE));
        if (!EnumDisplayDevices(null, i, ref dd, 0)) break;
        bool attached = (dd.StateFlags & 0x1) != 0, primary = (dd.StateFlags & 0x4) != 0, mirror = (dd.StateFlags & 0x8) != 0;
        string s = dd.DeviceName + "\t" + dd.DeviceString + "\t" + (attached ? "연결" : "꺼짐") + (primary ? "·주" : "") + (mirror ? "·미러드라이버" : "");
        if (attached) {
          DEVMODE dm = new DEVMODE(); dm.dmSize = (short)Marshal.SizeOf(typeof(DEVMODE));
          if (EnumDisplaySettings(dd.DeviceName, -1, ref dm)) s += "\t" + dm.dmPelsWidth + "x" + dm.dmPelsHeight + " @" + dm.dmDisplayFrequency + "Hz 위치 " + dm.dmPositionX + "," + dm.dmPositionY + " " + dm.dmBitsPerPel + "bit";
          DISPLAY_DEVICE mon = new DISPLAY_DEVICE(); mon.cb = Marshal.SizeOf(typeof(DISPLAY_DEVICE));
          if (EnumDisplayDevices(dd.DeviceName, 0, ref mon, 0)) s += "\t모니터: " + mon.DeviceString;
        }
        else if (!mirror && string.IsNullOrEmpty(dd.DeviceString)) continue;
        o.Add(s);
      }
    }
    catch (Exception e) { o.Add("화면 정보 읽기 실패: " + e.GetType().Name); }
    return o;
  }

  // ====================== 분석 (순수 계산) ======================
  public static double[] Smooth(double[] x, int w) {
    int n = x.Length; double[] y = new double[n]; if (w <= 1) { Array.Copy(x, y, n); return y; }
    double s = 0; int h = w / 2;
    double[] pre = new double[n + 1];
    for (int i = 0; i < n; i++) { s += x[i]; pre[i + 1] = s; }
    for (int i = 0; i < n; i++) { int a = Math.Max(0, i - h), b = Math.Min(n - 1, i + (w - 1 - h)); y[i] = (pre[b + 1] - pre[a]) / (b - a + 1); }
    return y;
  }

  // d[i] = (t[i-1], t[i]] 사이에 쌓인 양. 일정 간격 격자(dt)로 옮긴다.
  public static double[] Resample(double[] t, double[] d, int count, int n, double dt) {
    double[] g = new double[n];
    for (int i = 1; i < count; i++) {
      double v = d[i]; if (v == 0) continue;
      double a = t[i - 1], b = t[i]; if (b <= a) continue;
      int k0 = (int)(a / dt), k1 = (int)(b / dt);
      if (k0 >= n) continue; if (k1 >= n) k1 = n - 1;
      if (k0 == k1) { g[k0] += v; continue; }
      double span = b - a;
      for (int k = k0; k <= k1; k++) { double lo = Math.Max(a, k * dt), hi = Math.Min(b, (k + 1) * dt); if (hi > lo) g[k] += v * (hi - lo) / span; }
    }
    return g;
  }
  public static double[] BinEvents(List<double> times, int n, double dt) {
    double[] g = new double[n];
    for (int i = 0; i < times.Count; i++) { int k = (int)(times[i] / dt); if (k >= 0 && k < n) g[k] += 1; }
    return g;
  }

  // 일정한 주기로 되풀이되는지 찾는다(자기상관). strength: 0~1, 1에 가까울수록 시계처럼 규칙적.
  public static bool FindPeriod(double[] x0, double dtMs, double minMs, double maxMs, out double periodMs, out double strength) {
    periodMs = 0; strength = 0;
    int n = x0.Length; if (n < 200) return false;
    double[] xs = Smooth(x0, Math.Max(1, (int)Math.Round(100.0 / dtMs)));
    double[] tr = Smooth(xs, Math.Max(3, (int)Math.Round(maxMs * 1.5 / dtMs)));   // 느린 흐름 제거
    double[] x = new double[n]; double mean = 0;
    for (int i = 0; i < n; i++) { x[i] = xs[i] - tr[i]; mean += x[i]; }
    mean /= n; double var = 0;
    for (int i = 0; i < n; i++) { x[i] -= mean; var += x[i] * x[i]; }
    var /= n; if (var <= 1e-18) return false;
    int lmin = Math.Max(2, (int)(minMs / dtMs)), lmax = Math.Min((int)(maxMs / dtMs), n / 3);
    if (lmax <= lmin + 2) return false;
    double[] r = new double[lmax + 2];
    for (int lag = 1; lag <= lmax + 1; lag++) { double s = 0; int m = n - lag; for (int i = 0; i < m; i++) s += x[i] * x[i + lag]; r[lag] = s / (m * var); }
    double best = -1;
    for (int lag = lmin; lag <= lmax; lag++) if (r[lag] >= r[lag - 1] && r[lag] >= r[lag + 1] && r[lag] > best) best = r[lag];
    if (best < 0.30) return false;
    for (int lag = lmin; lag <= lmax; lag++) {
      if (!(r[lag] >= r[lag - 1] && r[lag] >= r[lag + 1] && r[lag] >= 0.75 * best)) continue;
      double lo = double.MaxValue; int a = Math.Max(1, lag / 3), b = Math.Max(a, lag * 2 / 3);
      for (int k = a; k <= b; k++) if (r[k] < lo) lo = r[k];
      if (lo > r[lag] - 0.20) continue;                       // 봉우리가 뚜렷하지 않으면(천천히 변하는 값) 주기로 보지 않는다
      double y0 = r[lag - 1], y1 = r[lag], y2 = r[lag + 1], den = y0 - 2 * y1 + y2, sh = 0;
      if (Math.Abs(den) > 1e-12) { sh = 0.5 * (y0 - y2) / den; if (sh > 1) sh = 1; if (sh < -1) sh = -1; }
      periodMs = (lag + sh) * dtMs; strength = r[lag]; return true;
    }
    return false;
  }

  public static int GridN; public static double GridDt; public static double MsPerCyc; public static double MaxLateMs;
  public static List<string> SeriesNames = new List<string>();
  public static List<double[]> SeriesData = new List<double[]>();
  static void Keep(string name, double[] g) { SeriesNames.Add(name); SeriesData.Add(g); }
  public static double[] GetSeries(string name) { int i = SeriesNames.IndexOf(name); return i >= 0 ? SeriesData[i] : null; }

  // TPS 응답 검사 요약
  public static int ProbeOver100, ProbeEpisodes; public static double ProbeMax, ProbeMedian, ProbeP99, ProbeStallMsPerMin;

  public static List<GptFinding> Analyze() {
    List<GptFinding> f = new List<GptFinding>();
    SeriesNames.Clear(); SeriesData.Clear();
    double dt = Math.Max(25, TickMs); GridDt = dt;
    int n = (int)(DurationMs / dt); GridN = n;
    ResetLock();
    if (Count < 50 || n < 200) return f;
    double minP = 400, maxP = 6000;
    // 사이클 → ms 환산 (사이클이 시간 누적값보다 훨씬 정밀하다)
    double totCyc = 0, totCpu = 0;
    for (int k = 0; k < Names.Count; k++) for (int i = 1; i < Count; i++) { totCyc += Cyc[k][i]; totCpu += Cpu[k][i]; }
    double msPerCyc = (totCyc > 0 && totCpu > 0) ? totCpu / totCyc : 0; MsPerCyc = msPerCyc; MaxLateMs = 0;
    double per, str;
    for (int k = 0; k < Names.Count; k++) {
      string nm = Names[k]; bool self = (nm == SelfTag);
      double[] src = Cpu[k];
      if (msPerCyc > 0) { src = new double[Count]; for (int i = 0; i < Count; i++) src[i] = Cyc[k][i] * msPerCyc; }
      double tot = 0; for (int i = 1; i < Count; i++) tot += src[i];
      if (tot >= 5) {
        double[] g = Resample(T, src, Count, n, dt); Keep("cpu:" + nm, g);
        if (!self && tot >= 15 && FindPeriod(g, dt, minP, maxP, out per, out str)) Add(f, "CPU", nm, per, str, tot);
      }
      double iot = 0; for (int i = 1; i < Count; i++) iot += Io[k][i];
      if (iot >= 20) {
        double[] g = Resample(T, Io[k], Count, n, dt); Keep("io:" + nm, g);
        if (!self && FindPeriod(g, dt, minP, maxP, out per, out str)) Add(f, "IO", nm, per, str, iot);
      }
      if (StartT[k].Count >= 4) {
        double[] g = BinEvents(StartT[k], n, dt); Keep("start:" + nm, g);
        if (FindPeriod(g, dt, minP, maxP, out per, out str)) Add(f, "START", nm, per, str, StartT[k].Count);
      }
    }
    // 시스템 전체: 드라이버(DPC·인터럽트), 측정 자체가 밀린 정도(=PC 전체가 멈칫)
    double dpcTot = 0; for (int i = 1; i < Count; i++) dpcTot += Dpc[i];
    if (Mode == "native") {
      double[] g = Resample(T, Dpc, Count, n, dt); Keep("sys:dpc", g);
      if (dpcTot >= 5 && FindPeriod(g, dt, minP, maxP, out per, out str)) Add(f, "SYS", "드라이버(DPC·인터럽트)", per, str, dpcTot);
      Keep("sys:busy", Resample(T, Busy, Count, n, dt));
    }
    double[] late = new double[Count]; double lateTot = 0;
    for (int i = 1; i < Count; i++) { double d = (T[i] - T[i - 1]) - TickMs - 2; if (d > 0) { late[i] = d; lateTot += d; if (d > MaxLateMs) MaxLateMs = d; } }
    { double[] g = Resample(T, late, Count, n, dt); Keep("sys:late", g);
      if (lateTot >= 100 && FindPeriod(g, dt, minP, maxP, out per, out str)) Add(f, "SYS", "PC 전체 멈칫(측정 지연)", per, str, lateTot); }
    // 앞창이 바뀐 순간
    List<double> fgc = new List<double>();
    for (int i = 1; i < Count; i++) if (Fg[i] != Fg[i - 1]) fgc.Add(T[i]);
    { double[] g = BinEvents(fgc, n, dt); Keep("sys:fgchange", g);
      if (fgc.Count >= 6 && FindPeriod(g, dt, minP, maxP, out per, out str)) Add(f, "SYS", "앞창이 바뀜(포커스 뺏김)", per, str, fgc.Count); }
    // 창 이벤트: 프로그램 + 이벤트 종류별
    Dictionary<string, List<double>> ev = new Dictionary<string, List<double>>();
    for (int i = 0; i < EvCount; i++) {
      string pn; if (!PidName.TryGetValue(EvPid[i], out pn)) pn = "?";
      string key = pn + " / " + EvName(EvId[i]);
      List<double> l; if (!ev.TryGetValue(key, out l)) { l = new List<double>(); ev[key] = l; }
      l.Add(EvT[i]);
    }
    foreach (KeyValuePair<string, List<double>> kv in ev) {
      if (kv.Value.Count < 6) continue;
      double[] g = BinEvents(kv.Value, n, dt); Keep("win:" + kv.Key, g);
      if (FindPeriod(g, dt, minP, maxP, out per, out str)) Add(f, "WIN", kv.Key, per, str, kv.Value.Count);
    }
    // TPS 화면 응답 검사: 각 검사가 걸린 시간만큼의 구간에 그 지연값(ms)을 채운다
    if (ProbeN > 0 && ProbeT != null) {
      double[] g = new double[n]; List<double> lat = new List<double>(); bool inEp = false;
      ProbeOver100 = 0; ProbeEpisodes = 0; ProbeMax = 0; double stall = 0;
      for (int k = 0; k < ProbeN; k++) {
        double ms = ProbeMs[k]; lat.Add(ms); if (ms > ProbeMax) ProbeMax = ms;
        if (ms > 100) { ProbeOver100++; if (!inEp) ProbeEpisodes++; inEp = true; stall += ms; } else inEp = false;
        int a = (int)(ProbeT[k] / dt), b = (int)((ProbeT[k] + ms) / dt);
        for (int j = Math.Max(0, a); j <= b && j < n; j++) if (ms > g[j]) g[j] = ms;
      }
      lat.Sort(); ProbeMedian = lat[lat.Count / 2]; ProbeP99 = lat[Math.Min(lat.Count - 1, (int)(lat.Count * 0.99))];
      ProbeStallMsPerMin = DurationMs > 0 ? stall * 60000.0 / DurationMs : 0;
      Keep("probe:tps_ui_ms", g);
      if (ProbeMax >= 30 && FindPeriod(g, dt, minP, maxP, out per, out str)) Add(f, "PROBE", "TPS 화면 응답 지연", per, str, ProbeOver100);
    }
    // GPU 엔진 사용률 (%): 트랙맨 계열 + dwm + 많이 쓰는 몇 개만
    if (GpuN > 1) {
      Dictionary<string, double[]> agg = new Dictionary<string, double[]>();
      for (int j = 0; j < GpuKeys.Count; j++) {
        string[] pe = GpuKeys[j].Split('|'); uint pid; if (!uint.TryParse(pe[0], out pid)) continue;
        string pn; if (!PidName.TryGetValue(pid, out pn)) pn = "pid" + pe[0];
        if (pid == (uint)SelfPid) pn = SelfTag;
        string key = pn + ":" + pe[1];
        double[] g = Resample(GpuT, GpuVals[j], GpuN, n, dt);
        double[] a; if (!agg.TryGetValue(key, out a)) { a = new double[n]; agg[key] = a; }
        for (int i = 0; i < n; i++) a[i] += g[i] * 100.0 / dt;
      }
      List<KeyValuePair<double, string>> rank = new List<KeyValuePair<double, string>>();
      foreach (KeyValuePair<string, double[]> kv in agg) { double s = 0; foreach (double v in kv.Value) s += v; rank.Add(new KeyValuePair<double, string>(s / n, kv.Key)); }
      rank.Sort(delegate(KeyValuePair<double, string> a, KeyValuePair<double, string> b) { return b.Key.CompareTo(a.Key); });
      int others = 0;
      foreach (KeyValuePair<double, string> kv in rank) {
        string pn = kv.Value.Substring(0, kv.Value.LastIndexOf(':'));
        bool keep = (IsFamily(pn) || pn.Equals("dwm", StringComparison.OrdinalIgnoreCase)) ? kv.Key >= 0.05 : (kv.Key >= 0.5 && others++ < 4);
        if (!keep) continue;
        Keep("gpu:" + kv.Value, agg[kv.Value]);
        if (kv.Key >= 1 && FindPeriod(agg[kv.Value], dt, minP, maxP, out per, out str)) Add(f, "GPU", kv.Value, per, str, kv.Key);
      }
    }
    try { AddLogSeries(n, dt); } catch (Exception e) { LogNote += " / 분석 오류 " + e.GetType().Name; }
    try { AddNvSeries(n, dt); } catch (Exception e) { NvNote += " / 분석 오류 " + e.GetType().Name; }
    f.Sort(delegate(GptFinding a, GptFinding b) { return b.Strength.CompareTo(a.Strength); });
    try { LockAnalyze(); } catch (Exception e) { LockError = e.GetType().Name + ": " + e.Message; }
    try { PidAnalyze(); } catch (Exception e) { PidError = e.GetType().Name + ": " + e.Message; }
    try { UiAnalyze(); } catch (Exception e) { UiNote = "분석 오류 " + e.GetType().Name; }
    try { LogAnalyze(); } catch (Exception e) { LogNote += " / 박자 분석 오류 " + e.GetType().Name; }
    return f;
  }
  static void Add(List<GptFinding> f, string kind, string name, double perMs, double str, double total) {
    GptFinding x = new GptFinding(); x.Kind = kind; x.Name = name; x.PeriodSec = perMs / 1000.0; x.Strength = str; x.Total = total;
    double cycles = DurationMs / perMs; x.PerCycle = cycles > 0 ? total / cycles : 0; f.Add(x);
  }

  // ====================== 기준 박자(P) 찾기 + 박자에 맞물린 프로그램 ======================
  public static double LockPeriodMs, LockStrength, AnchorMs; public static string LockSource = "", AnchorWhat = "", LockError = "", TpsName = "";
  public static int LockCycles;
  public static List<string> PeriodCands = new List<string>();
  public static List<GptLock> LockAll = new List<GptLock>();     // 모든 시계열의 박자 분석 결과
  public static List<GptLock> Locks = new List<GptLock>();       // 박자에 맞물린 것 (점수 순)
  public static GptLock TpsDip, ProbeStall, Culprit; public static bool TpsDipRelaxed;
  public const double LockMinP = 1500, LockMaxP = 3500;
  public static double VideoPeriodMs = 2270;     // 폰 영상(60fps)으로 잰 끊김 주기

  static void ResetLock() {
    LockPeriodMs = 0; LockStrength = 0; AnchorMs = 0; LockSource = ""; AnchorWhat = ""; LockError = ""; TpsName = ""; LockCycles = 0; TpsDipRelaxed = false;
    PeriodCands.Clear(); LockAll.Clear(); Locks.Clear(); TpsDip = null; ProbeStall = null; Culprit = null;
  }
  static string SeriesKind(string s) { int i = s.IndexOf(':'); return i > 0 ? s.Substring(0, i) : s; }
  static string SeriesProc(string s) {
    int i = s.IndexOf(':'); string r = i > 0 ? s.Substring(i + 1) : s;
    if (s.StartsWith("gpu:", StringComparison.Ordinal)) { int j = r.LastIndexOf(':'); if (j > 0) r = r.Substring(0, j); }
    if (s.StartsWith("probe:", StringComparison.Ordinal)) r = TpsName;
    return r;
  }

  // 측정 중 맨 앞에 가장 오래 있던 프로그램
  public static string ForegroundMajority(out double share) {
    share = 0; Dictionary<uint, int> c = new Dictionary<uint, int>();
    for (int i = 0; i < Count; i++) { int v; c.TryGetValue(Fg[i], out v); c[Fg[i]] = v + 1; }
    uint best = 0; int bc = 0; foreach (KeyValuePair<uint, int> kv in c) if (kv.Value > bc) { bc = kv.Value; best = kv.Key; }
    string nm; if (bc == 0 || !PidName.TryGetValue(best, out nm)) return "";
    share = Count > 0 ? (double)bc / Count : 0; return nm;
  }
  // TPS 화면 프로그램: 맨 앞 프로그램이 트랙맨 계열이면 그것, 아니면 TrackMan.Gui.Shell, 아니면 이름에 Gui/Studio/TPS 가 든 트랙맨 프로그램
  public static string ResolveTpsName() {
    double sh; string fg = ForegroundMajority(out sh);
    if (fg != "" && IsFamily(fg) && !IsConsoleHost(fg) && Names.Contains(fg)) return fg;
    foreach (string n in Names) if (n.Equals(TpsHint, StringComparison.OrdinalIgnoreCase)) return n;
    foreach (string n in Names) if (IsFamily(n) && Regex.IsMatch(n, "gui|studio|^tps", RegexOptions.IgnoreCase)) return n;
    return "";
  }

  static double PeriodWeight(string series) {
    string k = SeriesKind(series), p = SeriesProc(series);
    if (k == "probe") return 2.0;
    if (k == "sys" || k == "win" || k == "start" || k == "log" || k == "nv") return 0;   // 기록 파일·GPU 클럭은 박자를 고르는 데 쓰지 않는다 (접어 보기만)
    if (p == SelfTag) return 0;
    if (IsFamily(p) || IsConsoleHost(p)) return 1.5;
    return 1.0;
  }

  public static void LockAnalyze() {
    double dt = GridDt; int n = GridN;
    TpsName = ResolveTpsName();
    if (n < 200) return;
    // 1) 1.5~3.5초 안에서 되풀이되는 박자 후보: 시계열마다 자기상관 주기 → 서로 같은 주기끼리 묶어 가장 지지가 큰 주기
    List<string> cs = new List<string>(); List<double> cp = new List<double>(), cstr = new List<double>(), cw = new List<double>();
    for (int j = 0; j < SeriesNames.Count; j++) {
      string s = SeriesNames[j]; double w = PeriodWeight(s); if (w <= 0) continue;
      double[] x = SeriesData[j]; double tot = 0; for (int i = 0; i < n; i++) tot += x[i];
      string k = SeriesKind(s);
      if ((k == "cpu" && tot < 15) || (k == "io" && tot < 20) || (k == "gpu" && tot < 20) || tot <= 0) continue;
      double per, str;
      if (FindPeriod(x, dt, LockMinP, LockMaxP, out per, out str) && str >= 0.45) {
        // 더 빠른 박자(예: 1.01초 타이머)의 2·3배수로 보이는 것은 기준 박자 후보에서 뺀다 (배음)
        double f0, s0;
        if (FindPeriod(x, dt, 350, per / 1.8, out f0, out s0) && f0 > 0 && s0 >= 0.6 * str) {
          double hk = per / f0, kr = Math.Round(hk);
          if (kr >= 2 && Math.Abs(hk - kr) <= 0.04 * kr) { PeriodCands.Add(s + "\t" + per.ToString("0", CultureInfo.InvariantCulture) + "ms\t" + str.ToString("0.00", CultureInfo.InvariantCulture) + "\t(배음: " + f0.ToString("0", CultureInfo.InvariantCulture) + "ms x" + kr + ")"); continue; }
        }
        cs.Add(s); cp.Add(per); cstr.Add(str); cw.Add(w);
      }
    }
    if (cs.Count == 0) return;
    int bestI = -1; double bestSup = 0, bestOwn = 0;
    for (int a = 0; a < cs.Count; a++) {
      double sup = 0;
      for (int b = 0; b < cs.Count; b++) if (Math.Abs(cp[b] - cp[a]) <= 0.03 * cp[a]) sup += cstr[b] * cw[b];
      double own = cstr[a] * cw[a];
      if (sup > bestSup + 1e-9 || (Math.Abs(sup - bestSup) <= 1e-9 && own > bestOwn)) { bestSup = sup; bestOwn = own; bestI = a; }
    }
    // 묶음 안에서 가장 강한 시계열을 기준으로 삼는다
    int src = bestI;
    for (int b = 0; b < cs.Count; b++) if (Math.Abs(cp[b] - cp[bestI]) <= 0.03 * cp[bestI] && cstr[b] * cw[b] > cstr[src] * cw[src]) src = b;
    for (int b = 0; b < cs.Count; b++) PeriodCands.Add(cs[b] + "\t" + cp[b].ToString("0", CultureInfo.InvariantCulture) + "ms\t" + cstr[b].ToString("0.00", CultureInfo.InvariantCulture)
      + (Math.Abs(cp[b] - cp[bestI]) <= 0.03 * cp[bestI] ? "\t*" : ""));
    double[] xs = GetSeries(cs[src]);
    // 2) 박자를 1ms 단위로 다듬는다: 접었을 때(epoch folding) 모양이 가장 뚜렷한 주기
    double p0 = cp[src], bestP = p0, bestV = -1;
    for (double p = p0 * 0.98; p <= p0 * 1.02; p += 0.5) {
      double v = FoldContrast(xs, n, dt, p);
      if (v > bestV) { bestV = v; bestP = p; }
    }
    LockPeriodMs = bestP; LockStrength = cstr[src]; LockSource = cs[src];
    LockCycles = (int)(n * dt / bestP);
    if (LockCycles < 5) { LockPeriodMs = 0; return; }
    // 3) 모든 시계열을 이 박자로 접어서 맞물림을 잰다
    for (int j = 0; j < SeriesNames.Count; j++) {
      string s = SeriesNames[j], k = SeriesKind(s);
      if (k == "win" || k == "start") continue;
      double[] x = SeriesData[j]; double tot = 0; for (int i = 0; i < n; i++) tot += x[i];
      if (tot <= 0) continue;
      GptLock b = Measure(x, n, dt, LockPeriodMs, 1), d = Measure(x, n, dt, LockPeriodMs, -1);
      string p = SeriesProc(s);
      foreach (GptLock l in new GptLock[] { b, d }) { l.Series = s; l.Kind = k; l.Name = p; l.Family = IsFamily(p); Decide(l); }
      if (k == "cpu" && p == TpsName && TpsName != "") TpsDip = d;
      if (k == "probe") ProbeStall = b;
      GptLock pick;
      if (b.Locked != d.Locked) pick = b.Locked ? b : d;
      else pick = (b.Score >= d.Score) ? b : d;
      LockAll.Add(pick);
      if (pick.Locked && k != "sys" && k != "log" && k != "nv" && p != SelfTag) Locks.Add(pick);
    }
    // 3-1) TPS 화면 CPU 꺼짐은 "가장 강하게 맞물린 다른 프로그램이 움직일 때 TPS 가 꺼지는가" 라는 미리 정한 한 가지 질문이므로
    //      (여러 시계열 중에서 고르는 것이 아니므로) 잡음 기준을 조금 낮춰 본다. 단, 시작 시점이 그 프로그램과 0.15초 안에서 맞아야 한다.
    GptLock topOther = null;
    foreach (GptLock l in Locks) if (l.Name != TpsName && l.Kind != "probe" && (topOther == null || l.Score > topOther.Score)) topOther = l;
    if (TpsDip != null && !TpsDip.Locked && topOther != null) {
      GptLock d = TpsDip;
      bool near = Math.Abs(Wrap(d.OnsetMs - topOther.OnsetMs, LockPeriodMs)) <= 150;
      if (near && d.Cycles >= 5 && d.Consistency >= 0.55 && d.Corr >= 0.3 && d.Z >= 2.5 && d.Rel >= 0.25 && d.AmpPerSec >= 10) { d.Locked = true; d.Score = d.Consistency * Math.Min(d.Rel, 4) * Math.Min(d.Z, 20) / 20.0; TpsDipRelaxed = true; }
    }
    // 4) 기준점(끊김 순간): TPS 응답 멈춤 > TPS CPU 꺼짐 > 가장 강한 맞물림
    if (ProbeStall != null && ProbeStall.Locked) { AnchorMs = ProbeStall.OnsetMs; AnchorWhat = "TPS 응답 멈춤 시작"; }
    else if (TpsDip != null && TpsDip.Locked) { AnchorMs = TpsDip.OnsetMs; AnchorWhat = "TPS CPU 꺼짐 시작"; }
    else {
      GptLock top = null; foreach (GptLock l in Locks) if (top == null || l.Score > top.Score) top = l;
      if (top != null) { AnchorMs = top.OnsetMs; AnchorWhat = top.Name + " 시작"; }
    }
    double P = LockPeriodMs;
    foreach (GptLock l in LockAll) l.LagMs = Wrap(l.OnsetMs - AnchorMs, P);
    if (TpsDip != null) TpsDip.LagMs = Wrap(TpsDip.OnsetMs - AnchorMs, P);
    if (ProbeStall != null) ProbeStall.LagMs = Wrap(ProbeStall.OnsetMs - AnchorMs, P);
    // 5) 범인: TPS 가 멈추기 직전·동시에 "몰아서 일하는" 프로그램 (CPU 우선)
    bool tpsHit = (ProbeStall != null && ProbeStall.Locked) || (TpsDip != null && TpsDip.Locked);
    double bestC = 0;
    foreach (GptLock l in Locks) {
      if (!l.Burst || l.Kind == "probe" || l.Kind == "sys") continue;
      if (l.Name == TpsName || l.Name == SelfTag) continue;
      double sc = l.Consistency * Math.Min(l.Rel, 4) * Math.Log10(10 + l.AmpPerSec) * (l.Kind == "cpu" ? 1.0 : 0.6);
      if (tpsHit && (l.LagMs < -700 || l.LagMs > 150)) sc *= 0.3;     // TPS 멈춤과 시점이 안 맞으면 크게 깎는다
      if (sc > bestC) { bestC = sc; Culprit = l; }
    }
    Locks.Sort(delegate(GptLock a, GptLock c) {
      if (a == Culprit) return -1; if (c == Culprit) return 1;
      return c.Score.CompareTo(a.Score);
    });
  }
  public static double LockSec(double ms) { return Wrap(ms, LockPeriodMs); }   // 박자 안에서의 시차(ms)를 -P/2..P/2 로
  static double Wrap(double v, double P) { if (P <= 0) return v; while (v > P / 2) v -= P; while (v <= -P / 2) v += P; return v; }

  // 박자 P 로 접었을 때 칸별 평균의 분산 / 전체 분산 (클수록 박자에 잘 맞음)
  static double FoldContrast(double[] x, int n, double dt, double P) {
    int nb = Math.Max(4, (int)Math.Round(P / dt)); double[] s = new double[nb]; int[] c = new int[nb]; double m = 0;
    for (int i = 0; i < n; i++) { double t = i * dt + dt / 2; int b = (int)((t % P) / P * nb); if (b >= nb) b = nb - 1; s[b] += x[i]; c[b]++; m += x[i]; }
    m /= n; double vb = 0, vt = 0;
    for (int b = 0; b < nb; b++) if (c[b] > 0) { double u = s[b] / c[b] - m; vb += u * u * c[b]; }
    for (int i = 0; i < n; i++) { double u = x[i] - m; vt += u * u; }
    return vt > 0 ? vb / vt : 0;
  }
  // 접은 모양 (parity: -1 전체, 0 짝수 번째 박자만, 1 홀수 번째만), 앞뒤 1칸씩 원형 평활
  public static double[] Fold(double[] x, int n, double dt, double P, int nb, int parity) {
    double[] s = new double[nb]; int[] c = new int[nb];
    for (int i = 0; i < n; i++) {
      double t = i * dt + dt / 2; int cy = (int)(t / P); if (parity >= 0 && (cy & 1) != parity) continue;
      int b = (int)((t - cy * P) / P * nb); if (b >= nb) b = nb - 1; if (b < 0) b = 0;
      s[b] += x[i]; c[b]++;
    }
    double[] f = new double[nb]; double m = 0; int mc = 0;
    for (int b = 0; b < nb; b++) if (c[b] > 0) { f[b] = s[b] / c[b]; m += f[b]; mc++; }
    if (mc > 0) { m /= mc; for (int b = 0; b < nb; b++) if (c[b] == 0) f[b] = m; }
    double[] g = new double[nb];
    for (int b = 0; b < nb; b++) g[b] = (f[(b - 1 + nb) % nb] + f[b] + f[(b + 1) % nb]) / 3.0;
    return g;
  }
  static double Median(double[] a) { double[] c = (double[])a.Clone(); Array.Sort(c); int m = c.Length; if (m == 0) return 0; return (m & 1) == 1 ? c[m / 2] : (c[m / 2 - 1] + c[m / 2]) / 2; }
  static double Median(List<double> a) { return Median(a.ToArray()); }

  // sgn=+1: 치솟는 부분(몰아서 일함), sgn=-1: 꺼지는 부분(멈춤)
  public static GptLock Measure(double[] x, int n, double dt, double P, int sgn) {
    GptLock r = new GptLock(); r.Burst = sgn > 0;
    int nb = Math.Max(8, (int)Math.Round(P / dt)); double bw = P / nb;
    double[] f = Fold(x, n, dt, P, nb, -1), fa = Fold(x, n, dt, P, nb, 0), fb = Fold(x, n, dt, P, nb, 1);
    double med = Median(f), mean = 0; for (int i = 0; i < n; i++) mean += x[i]; mean /= Math.Max(1, n);
    // 여기 값은 1칸(25ms)당 값. 초당 값으로 바꾸는 것은 Decide 에서 종류(cpu·io)를 보고 한다.
    int e = 0; double amp = -1;
    for (int b = 0; b < nb; b++) { double v = sgn * (f[b] - med); if (v > amp) { amp = v; e = b; } }
    r.BasePerSec = (med > 0 ? med : mean);
    if (amp <= 0) { r.AmpPerSec = 0; return r; }
    // 꼭짓점 주변에서 절반 이상 벗어난 연속 구간
    bool[] inR = new bool[nb]; inR[e] = true; int lo = e, hi = e, cnt = 1;
    while (cnt < nb / 2) { int j = (hi + 1) % nb; if (sgn * (f[j] - med) > 0.5 * amp && !inR[j]) { inR[j] = true; hi = j; cnt++; } else break; }
    while (cnt < nb / 2) { int j = (lo - 1 + nb) % nb; if (sgn * (f[j] - med) > 0.5 * amp && !inR[j]) { inR[j] = true; lo = j; cnt++; } else break; }
    r.AmpPerSec = amp; r.WidthMs = cnt * bw; r.OnsetMs = lo * bw; r.PeakMs = e * bw;
    // 박자마다 같은 일이 되풀이됐는지 (몇 번 중 몇 번)
    int ncy = (int)((n * dt) / P) + 1;
    double[] sR = new double[ncy]; int[] cR = new int[ncy]; List<double>[] oth = new List<double>[ncy];
    for (int c = 0; c < ncy; c++) oth[c] = new List<double>();
    for (int i = 0; i < n; i++) {
      double t = i * dt + dt / 2; int cy = (int)(t / P); if (cy >= ncy) continue;
      int b = (int)((t - cy * P) / P * nb); if (b >= nb) b = nb - 1;
      if (inR[b]) { sR[cy] += x[i]; cR[cy]++; } else oth[cy].Add(x[i]);
    }
    int hits = 0, cycles = 0;
    for (int c = 0; c < ncy; c++) {
      if (cR[c] < Math.Max(1, (int)(cnt * 0.8)) || oth[c].Count < nb / 3) continue;
      cycles++;
      double a = sR[c] / cR[c], m = Median(oth[c]);
      if (sgn * (a - m) > 0.4 * amp) hits++;
    }
    r.Hits = hits; r.Cycles = cycles; r.Consistency = cycles > 0 ? (double)hits / cycles : 0;
    // 짝수 번째 박자와 홀수 번째 박자의 모양이 닮았는지 (우연이면 닮지 않는다)
    double ma = 0, mb = 0; for (int b = 0; b < nb; b++) { ma += fa[b]; mb += fb[b]; } ma /= nb; mb /= nb;
    double sab = 0, saa = 0, sbb = 0, sd = 0;
    for (int b = 0; b < nb; b++) { double u = fa[b] - ma, v = fb[b] - mb; sab += u * v; saa += u * u; sbb += v * v; double w = (fa[b] - fb[b]) - (ma - mb); sd += w * w; }
    r.Corr = (saa > 0 && sbb > 0) ? sab / Math.Sqrt(saa * sbb) : 0;
    double noise = Math.Sqrt(sd / nb) / 2;
    r.Z = amp / (noise + 1e-9 * (1 + Math.Abs(med)));
    double bas = med > 0 ? med : mean;
    r.Rel = bas > 0 ? amp / bas : (amp > 0 ? 99 : 0);
    if (r.Rel > 99) r.Rel = 99;
    return r;
  }
  // 단위 환산(1칸 25ms 값 → 초당 값)과 맞물림 판정
  public static void Decide(GptLock l) {
    double perSec = (l.Kind == "cpu" || l.Kind == "io" || l.Kind == "sys" || l.Kind == "log") ? 1000.0 / GridDt : 1.0;
    if (l.Series == "sys:late") perSec = 1000.0 / GridDt;
    l.AmpPerSec *= perSec; l.BasePerSec *= perSec;
    double minAbs = l.Kind == "cpu" ? 10 : l.Kind == "io" ? 20 : l.Kind == "gpu" ? 2 : l.Kind == "probe" ? 30 : l.Kind == "log" ? 2 : 10;
    l.Locked = l.Cycles >= 5 && l.Consistency >= 0.55 && l.Corr >= 0.4 && l.Z >= 4 && l.AmpPerSec >= minAbs && l.Rel >= 0.25;
    l.Score = l.Consistency * Math.Min(l.Rel, 4) * Math.Min(l.Z, 20) / 20.0 * (l.Locked ? 1 : 0.1);
  }

  // ---------- 결론 문장 (화면에 그대로 보여줌) ----------
  static string F2(double v) { return v.ToString("0.00", CultureInfo.InvariantCulture); }
  public static string LagText(double lag) {
    if (Math.Abs(lag) <= 50) return "동시";
    return lag < 0 ? ((-lag).ToString("0", CultureInfo.InvariantCulture) + "ms 먼저") : (lag.ToString("0", CultureInfo.InvariantCulture) + "ms 뒤");
  }
  public static string LockText(GptLock l) {
    CultureInfo ci = CultureInfo.InvariantCulture;
    string what;
    if (l.Kind == "probe") what = "응답 멈춤 +" + l.AmpPerSec.ToString("0", ci) + "ms";
    else if (l.Burst) {
      double mult = l.BasePerSec > 0 ? (l.BasePerSec + l.AmpPerSec) / l.BasePerSec : 0;
      what = "몰아서 일함" + (mult >= 1.05 && mult < 100 ? " (평소의 " + mult.ToString("0.0", ci) + "배)" : "");
    }
    else {
      double left = l.BasePerSec > 0 ? Math.Max(0, (l.BasePerSec - l.AmpPerSec) / l.BasePerSec) : 0;
      what = (left < 0.15 ? "멈춤" : "줄어듦") + " (평소의 " + (left * 100).ToString("0", ci) + "%)";
    }
    string unit = l.Kind == "io" ? " [디스크·네트워크]" : l.Kind == "gpu" ? " [그래픽]" : "";
    return what + unit + " · " + F2(l.WidthMs / 1000) + "초 동안 · " + LagText(l.LagMs) + " · " + l.Hits + "/" + l.Cycles + "번";
  }
  static string ShortWhat(GptLock l) {
    if (l.Burst) return "몰아서 일함";
    double left = l.BasePerSec > 0 ? Math.Max(0, (l.BasePerSec - l.AmpPerSec) / l.BasePerSec) : 0;
    return left < 0.15 ? "멈춤" : "줄어듦";
  }
  public static List<string> Verdict() {
    List<string> o = new List<string>();
    double P = LockPeriodMs;
    if (P <= 0) {
      o.Add("→ 1.5~3.5초 박자로 되풀이되는 것이 잡히지 않았습니다.");
      o.Add("   영상이 0.25배속으로 재생 중이었는지 확인하고 한 번 더 측정해 주세요.");
      return o;
    }
    string per = F2(P / 1000);
    bool probeHit = ProbeStall != null && ProbeStall.Locked, dipHit = TpsDip != null && TpsDip.Locked;
    bool sameAsVideo = Math.Abs(P - VideoPeriodMs) <= 0.05 * VideoPeriodMs;
    if (Culprit != null) {
      string nm = Friendly(Culprit.Name), ga = Josa(nm, "이", "가");
      bool sys = IsSystem(Culprit.Name);
      string w = F2(Culprit.WidthMs / 1000);
      string act = Culprit.Kind == "io" ? "디스크·네트워크 작업을 몰아서 하고" : Culprit.Kind == "gpu" ? "그래픽 작업을 몰아서 하고" : "몰아서 일하고";
      o.Add("→ " + nm + ga + " " + per + "초마다 " + w + "초 " + act + ((probeHit || dipHit) ? ", 그때 TPS 화면이 멈춥니다." : sameAsVideo ? ", 영상 끊김과 같은 박자입니다." : ", 영상 끊김(약 2.27초)과는 박자가 다릅니다."));
      List<string> ev = new List<string>();
      ev.Add(Culprit.Cycles + "번 중 " + Culprit.Hits + "번 같은 순간");
      if (probeHit) ev.Add("TPS 화면 응답이 매번 약 " + ProbeStall.AmpPerSec.ToString("0", CultureInfo.InvariantCulture) + "ms 늦어짐(" + ProbeStall.Hits + "/" + ProbeStall.Cycles + "번)");
      else if (dipHit) ev.Add("TPS 화면 CPU 가 그때 평소의 " + (Math.Max(0, 1 - TpsDip.AmpPerSec / Math.Max(1e-9, TpsDip.BasePerSec)) * 100).ToString("0", CultureInfo.InvariantCulture) + "%로 떨어짐(" + TpsDip.Hits + "/" + TpsDip.Cycles + "번)");
      o.Add("   근거: " + string.Join(" · ", ev.ToArray()));
      List<string> co = new List<string>();
      foreach (GptLock l in Locks) {
        if (l == Culprit || l.Name == TpsName || l.Kind == "probe") continue;
        string t = Friendly(l.Name) + " " + ShortWhat(l);
        if (!co.Contains(t)) co.Add(t);
        if (co.Count >= 3) break;
      }
      if (co.Count > 0) o.Add("   같은 순간 함께: " + string.Join(" · ", co.ToArray()));
      if (Culprit.Family) o.Add("   트랙맨 프로그램 쪽 문제로 보입니다. 끄지 말고 이 결과를 개발자에게 보내 주세요.");
      else if (sys) o.Add("   윈도우 구성요소입니다. 끄지 말고 이 결과를 개발자에게 보내 주세요.");
      else if (!(probeHit || dipHit) && !sameAsVideo) o.Add("   영상 끊김과 직접 관련은 확인되지 않았습니다. 아무것도 끄지 말고 이 결과를 개발자에게 보내 주세요.");
      else o.Add("   작업 관리자(Ctrl+Shift+Esc)에서 이 프로그램을 끄고 끊김이 사라지는지 보세요. 사라지면 원인 확정입니다.");
      return o;
    }
    if (probeHit || dipHit) {
      o.Add("→ TPS 화면이 " + per + "초마다 멈추는데, 그때 몰아서 일하는 다른 프로그램은 보이지 않습니다.");
      List<string> co = new List<string>();
      foreach (GptLock l in Locks) { if (l.Name == TpsName || l.Kind == "probe") continue; co.Add(Friendly(l.Name) + " " + ShortWhat(l)); if (co.Count >= 3) break; }
      if (co.Count > 0) o.Add("   같은 순간 함께: " + string.Join(" · ", co.ToArray()));
      o.Add("   트랙맨 내부나 그래픽 쪽 가능성이 큽니다. 이 결과를 개발자에게 보내 주세요.");
      return o;
    }
    o.Add("→ " + per + "초 박자(" + SeriesProc(LockSource) + ")가 잡혔지만 TPS 화면이 그 박자에 멈추는 것은 확인되지 않았습니다.");
    o.Add("   TPS 화면을 클릭해 맨 앞에 둔 채로 한 번 더 측정해 주세요. 그래도 같으면 이 결과를 개발자에게 보내 주세요.");
    return o;
  }
  // 개발자용 상세 표
  public static List<string> LockTable(int max) {
    CultureInfo ci = CultureInfo.InvariantCulture; List<string> o = new List<string>();
    List<GptLock> l = new List<GptLock>(LockAll);
    l.Sort(delegate(GptLock a, GptLock b) { return b.Score.CompareTo(a.Score); });
    if (TpsDip != null) { l.Remove(TpsDip); l.Insert(0, TpsDip); }
    foreach (GptLock x in l) {
      if (o.Count >= max) break;
      if (!x.Locked && x.Consistency < 0.4 && x.Corr < 0.4 && x != TpsDip) continue;
      o.Add((x == TpsDip ? (x.Locked ? (TpsDipRelaxed ? "TPS* " : "TPS  ") : "TPS- ") : x.Locked ? "LOCK " : "  -  ") + x.Series + "\t" + (x.Burst ? "burst" : "dip") + "\tamp=" + x.AmpPerSec.ToString("0.#", ci) + "/s base=" + x.BasePerSec.ToString("0.#", ci)
        + "/s rel=" + x.Rel.ToString("0.00", ci) + "\twidth=" + x.WidthMs.ToString("0", ci) + "ms onset=" + x.OnsetMs.ToString("0", ci) + " lag=" + x.LagMs.ToString("0", ci)
        + "ms\tcons=" + x.Hits + "/" + x.Cycles + " corr=" + x.Corr.ToString("0.00", ci) + " z=" + x.Z.ToString("0.0", ci) + (x.Family ? "\tTM" : ""));
    }
    return o;
  }

  // 프로그램별 합계: "이름<TAB>CPU ms<TAB>입출력 횟수<TAB>새로 실행된 횟수", CPU 큰 순
  public static List<string> Summary() {
    List<KeyValuePair<double, string>> l = new List<KeyValuePair<double, string>>();
    CultureInfo ci = CultureInfo.InvariantCulture;
    for (int k = 0; k < Names.Count; k++) {
      double c = 0, io = 0;
      for (int i = 1; i < Count; i++) { c += (MsPerCyc > 0 ? Cyc[k][i] * MsPerCyc : Cpu[k][i]); io += Io[k][i]; }
      if (c < 1 && io < 5 && StartT[k].Count == 0) continue;
      l.Add(new KeyValuePair<double, string>(c, Names[k] + "\t" + c.ToString("0", ci) + "\t" + io.ToString("0", ci) + "\t" + StartT[k].Count.ToString(ci)));
    }
    l.Sort(delegate(KeyValuePair<double, string> a, KeyValuePair<double, string> b) { return b.Key.CompareTo(a.Key); });
    List<string> o = new List<string>(); foreach (KeyValuePair<double, string> kv in l) o.Add(kv.Value);
    return o;
  }

  // ---------- 원자료 저장 (개발자 분석용) ----------
  public static void WriteCsv(string dir) {
    CultureInfo ci = CultureInfo.InvariantCulture;
    using (StreamWriter w = new StreamWriter(Path.Combine(dir, "series.csv"), false, new UTF8Encoding(true))) {
      StringBuilder sb = new StringBuilder("t_ms");
      for (int k = 0; k < SeriesNames.Count; k++) sb.Append(',').Append('"').Append(SeriesNames[k].Replace("\"", "'")).Append('"');
      w.WriteLine(sb.ToString());
      for (int i = 0; i < GridN; i++) {
        sb.Length = 0; sb.Append(((int)(i * GridDt)).ToString(ci));
        for (int k = 0; k < SeriesData.Count; k++) { double v = SeriesData[k][i]; sb.Append(','); if (v != 0) sb.Append(v.ToString("0.###", ci)); }
        w.WriteLine(sb.ToString());
      }
    }
    using (StreamWriter w = new StreamWriter(Path.Combine(dir, "events.csv"), false, new UTF8Encoding(true))) {
      w.WriteLine("t_ms,event,program,window_class");
      int lim = Math.Min(EvCount, 60000);
      for (int i = 0; i < lim; i++) {
        string pn; if (!PidName.TryGetValue(EvPid[i], out pn)) pn = "?";
        string cn; if (!HwndClass.TryGetValue(EvHwnd[i], out cn)) cn = "";
        w.WriteLine(((int)EvT[i]).ToString(ci) + "," + EvName(EvId[i]) + ",\"" + pn.Replace("\"", "'") + "\",\"" + cn.Replace("\"", "'") + "\"");
      }
    }
    if (ProbeN > 0) {
      using (StreamWriter w = new StreamWriter(Path.Combine(dir, "probe.csv"), false, new UTF8Encoding(true))) {
        w.WriteLine("t_ms,latency_ms,flag");
        for (int i = 0; i < ProbeN; i++) w.WriteLine(ProbeT[i].ToString("0.#", ci) + "," + ProbeMs[i].ToString("0.###", ci) + "," + ProbeFlag[i].ToString(ci));
      }
    }
    try { WriteCsvV3(dir); } catch { }
  }
  // ====================== v3: 트랙맨 계열 프로그램(pid)별 기록 ======================
  public static List<GptPid> PidSer = new List<GptPid>();
  public const int MaxPidSer = 160;
  static Dictionary<uint, bool> famPid = new Dictionary<uint, bool>();
  public static List<GptThr> Thr = new List<GptThr>();
  static Dictionary<long, int> thrIdx = new Dictionary<long, int>();
  public const int MaxThr = 6000, MaxThrEnt = 1000000;
  public static int[] ThrI; public static int[] ThrK; public static float[] ThrMs; public static int ThrN;
  public static bool ThreadsOk = true; public static string ThreadNote = "";
  static volatile uint UiPid, UiTid;
  public static byte[] UiState, UiWait, UiSeen;
  public static string PidError = "", UiNote = "";

  static void ResetV3(int seconds) {
    PidSer.Clear(); famPid.Clear(); Thr.Clear(); thrIdx.Clear(); ThrN = 0; ThreadsOk = true; ThreadNote = "";
    if (ThrI == null) { ThrI = new int[MaxThrEnt]; ThrK = new int[MaxThrEnt]; ThrMs = new float[MaxThrEnt]; }
    UiPid = 0; UiTid = 0; UiState = new byte[maxSamples]; UiWait = new byte[maxSamples]; UiSeen = new byte[maxSamples];
    PidError = ""; UiNote = ""; UiSummary.Clear(); UiStallN = 0; UiCalmN = 0;
    PidSeriesNames.Clear(); PidSeriesData.Clear(); PidLocksAll.Clear(); StepPids.Clear(); StepThreads.Clear(); StepRefWhat = ""; StepRefMs = 0;
    LogFiles.Clear(); LogLines.Clear(); LogNote = ""; LogBytesTotal = 0; LogScanned = 0; LogPollN = 0; LogPollCostMs = 0; LogDirs.Clear(); logKnown.Clear();
    logPollMax = seconds * 10 + 64; LogPollT = new double[logPollMax]; LogBursts.Clear(); LogSamples.Clear();
    lock (nvLock) { NvRaw.Clear(); NvRawT.Clear(); }
    NvNote = ""; NvT.Clear(); NvP.Clear(); NvGr.Clear(); NvMem.Clear(); NvUtil.Clear(); NvPow.Clear(); NvPMin = -1; NvPMax = -1; NvChanges = 0; NvDrops = 0; NvGrMin = 0; NvGrMax = 0; NvGrMed = 0;
  }

  // 측정 전에 한 번: 실행 파일이 트랙맨 폴더에 있는 프로그램 번호 (이름만으로 모르는 트랙맨 프로그램도 pid 별로 기록하려고)
  static void PrescanFamily() {
    famPid.Clear();
    if (IntPtr.Size != 8) return;
    Stopwatch t = Stopwatch.StartNew();
    Process[] all = new Process[0];
    try { all = Process.GetProcesses(); } catch { return; }
    bool apiOk = true;
    foreach (Process p in all) {
      try {
        if (!apiOk || t.ElapsedMilliseconds > 2000) continue;
        string path = null;
        try {
          IntPtr h = OpenProcess(0x1000, false, (uint)p.Id);
          if (h != IntPtr.Zero) {
            try { StringBuilder sb = new StringBuilder(1024); int sz = sb.Capacity; if (QueryFullProcessImageName(h, 0, sb, ref sz)) path = sb.ToString(0, sz); }
            finally { CloseHandle(h); }
          }
        }
        catch (DllNotFoundException) { apiOk = false; }
        catch (EntryPointNotFoundException) { apiOk = false; }
        if (path != null && (path.StartsWith(@"C:\ProgramData\TrackMan", StringComparison.OrdinalIgnoreCase) || path.IndexOf(@"\TrackMan", StringComparison.OrdinalIgnoreCase) >= 0)) famPid[(uint)p.Id] = true;
      }
      catch { }
      finally { try { p.Dispose(); } catch { } }
    }
  }
  public static bool TrackPid(string nm, uint pid) {
    if (string.IsNullOrEmpty(nm)) return false;
    if (famPid.ContainsKey(pid) || FamilyExtra.ContainsKey(nm) || tmName.IsMatch(nm)) return true;
    foreach (string k in ioNames) if (string.Equals(k, nm, StringComparison.OrdinalIgnoreCase)) return true;
    return false;
  }
  // 스레드까지 보는 프로그램: iO 영상처리(ComponentManager)와 TPS 화면
  public static bool ThreadName(string nm) {
    return nm != null && (nm.Equals("ComponentManager", StringComparison.OrdinalIgnoreCase) || nm.Equals(TpsHint, StringComparison.OrdinalIgnoreCase));
  }

  // SYSTEM_THREAD_INFORMATION (64비트, 80바이트, 프로세스 항목 +256 부터): +0 Kernel, +8 User, +0x28 프로세스 id, +0x30 스레드 id,
  //   +0x40 문맥 전환 수, +0x44 상태, +0x48 기다리는 이유
  static void SampleThreads(IntPtr p, long entryLen, int nt, uint pid, int i) {
    if (nt <= 0 || nt > 4096) return;
    if (256L + nt * 80L > entryLen) return;
    long b0 = p.ToInt64() + 256;
    uint uiTid = UiPid == pid ? UiTid : 0;
    for (int t = 0; t < nt; t++) {
      IntPtr tp = new IntPtr(b0 + t * 80L);
      long upid = Marshal.ReadInt64(tp, 0x28);
      if (upid != pid) { ThreadsOk = false; ThreadNote = "스레드 정보 구조가 예상과 달라 그만 봄"; return; }
      uint tid = (uint)Marshal.ReadInt64(tp, 0x30);
      double ms = (Marshal.ReadInt64(tp, 0) + Marshal.ReadInt64(tp, 8)) / 10000.0;
      if (uiTid != 0 && tid == uiTid) { UiState[i] = (byte)Math.Min(255, Marshal.ReadInt32(tp, 0x44)); UiWait[i] = (byte)Math.Min(255, Marshal.ReadInt32(tp, 0x48)); UiSeen[i] = 1; }
      long key = ((long)pid << 32) | tid;
      int ti;
      if (!thrIdx.TryGetValue(key, out ti)) {
        if (Thr.Count >= MaxThr) continue;
        GptThr th = new GptThr(); th.Pid = pid; th.Tid = tid; th.Last = ms; thrIdx[key] = Thr.Count; Thr.Add(th);
        continue;
      }
      GptThr x = Thr[ti]; double d = ms - x.Last; x.Last = ms;
      if (d > 0) { x.Tot += d; if (ThrN < MaxThrEnt) { ThrI[ThrN] = i; ThrK[ThrN] = ti; ThrMs[ThrN] = (float)d; ThrN++; } }
    }
  }

  // ---------- pid 별 분석 ----------
  public static List<string> PidSeriesNames = new List<string>();
  public static List<double[]> PidSeriesData = new List<double[]>();
  public static List<GptLock> PidLocksAll = new List<GptLock>();
  public static List<GptLock> StepPids = new List<GptLock>();       // 박자에 맞춰 몰아서 일하는 트랙맨 프로그램(pid), 큰 순
  public static List<GptLock> StepThreads = new List<GptLock>();    // 그 안의 스레드
  public static string StepRefWhat = ""; public static double StepRefMs;
  public static bool IsTpsName(string nm) {
    return !string.IsNullOrEmpty(nm) && (nm.Equals(TpsHint, StringComparison.OrdinalIgnoreCase) || (TpsName != "" && nm.Equals(TpsName, StringComparison.OrdinalIgnoreCase)));
  }
  static string StripPid(string s) { int h = s.LastIndexOf('#'); return h > 0 ? s.Substring(0, h) : s; }
  public static GptPid FindPid(uint pid) { foreach (GptPid g in PidSer) if (g.Pid == pid) return g; return null; }
  public static uint SeriesPid(string series) {
    int h = series.LastIndexOf('#'); if (h < 0) return 0;
    int e = h + 1; while (e < series.Length && char.IsDigit(series[e])) e++;
    uint v; return uint.TryParse(series.Substring(h + 1, e - h - 1), out v) ? v : 0;
  }
  static string PrefixKind(string s) {
    if (s.StartsWith("pcpu:", StringComparison.Ordinal) || s.StartsWith("thr:", StringComparison.Ordinal)) return "cpu";
    if (s.StartsWith("pio:", StringComparison.Ordinal)) return "io";
    if (s.StartsWith("pgpu:", StringComparison.Ordinal)) return "gpu";
    return SeriesKind(s);
  }
  // 여러 시계열을 박자 P 로 접어 "몰아서 일함" 판정 (순수 계산)
  public static List<GptLock> FoldSet(List<string> names, List<double[]> data, double dt, double P) {
    List<GptLock> o = new List<GptLock>();
    if (P <= 0) return o;
    for (int j = 0; j < names.Count; j++) {
      double[] x = data[j]; double tot = 0; for (int i = 0; i < x.Length; i++) tot += x[i];
      if (tot <= 0) continue;
      GptLock l = Measure(x, x.Length, dt, P, 1);
      l.Series = names[j]; l.Kind = PrefixKind(names[j]);
      int c = names[j].IndexOf(':'); l.Name = c > 0 ? names[j].Substring(c + 1) : names[j];
      if (l.Kind == "gpu") { int k = l.Name.LastIndexOf(':'); if (k > 0) l.Name = l.Name.Substring(0, k); }
      l.Family = true; Decide(l); o.Add(l);
    }
    return o;
  }
  // 기준 시점(refMs)과 0.2초 안에서 같이 시작하는 "몰아서 일함" 만 골라 큰 순으로 (prefix: pcpu: 등)
  public static List<GptLock> PickStep(List<GptLock> all, string prefix, double refMs, bool useRef, double P, double tolMs) {
    List<GptLock> o = new List<GptLock>();
    foreach (GptLock l in all) {
      if (!l.Locked || !l.Burst || !l.Series.StartsWith(prefix, StringComparison.Ordinal)) continue;
      if (useRef && Math.Abs(Wrap(l.OnsetMs - refMs, P)) > tolMs) continue;
      l.LagMs = useRef ? Wrap(l.OnsetMs - refMs, P) : 0;
      o.Add(l);
    }
    o.Sort(delegate(GptLock a, GptLock b) { return b.AmpPerSec.CompareTo(a.AmpPerSec); });
    return o;
  }
  static void PidAnalyze() {
    double dt = GridDt; int n = GridN;
    if (n < 200 || Count < 50) return;
    foreach (GptPid g in PidSer) {
      double[] src = new double[Count]; double tot = 0, iot = 0;
      for (int i = 1; i < Count; i++) { src[i] = MsPerCyc > 0 ? g.Cyc[i] * MsPerCyc : g.Cpu[i]; tot += src[i]; iot += g.Io[i]; }
      g.TotMs = tot; g.TotIo = iot;
      if (tot >= 5) { PidSeriesNames.Add("pcpu:" + g.Name + "#" + g.Pid); PidSeriesData.Add(Resample(T, src, Count, n, dt)); }
      if (iot >= 20) { PidSeriesNames.Add("pio:" + g.Name + "#" + g.Pid); PidSeriesData.Add(Resample(T, g.Io, Count, n, dt)); }
    }
    // GPU 엔진(3D·Compute·Cuda·VideoDecode·Copy ...)도 트랙맨 프로그램은 pid 별로
    if (GpuN > 1) {
      for (int j = 0; j < GpuKeys.Count; j++) {
        string[] pe = GpuKeys[j].Split('|'); uint pid; if (!uint.TryParse(pe[0], out pid)) continue;
        GptPid g = FindPid(pid); if (g == null) continue;
        double[] r = Resample(GpuT, GpuVals[j], GpuN, n, dt); double s = 0;
        for (int i = 0; i < n; i++) { r[i] = r[i] * 100.0 / dt; s += r[i]; }
        if (s / n < 0.05) continue;
        PidSeriesNames.Add("pgpu:" + g.Name + "#" + g.Pid + ":" + pe[1]); PidSeriesData.Add(r);
      }
    }
    if (LockPeriodMs <= 0) return;
    // 기준 시점: ComponentManager 합계가 몰아서 일하기 시작하는 순간 > 범인 > TPS 멈춤
    GptLock cmL = null; foreach (GptLock l in LockAll) if (l.Series == "cpu:ComponentManager") cmL = l;
    bool useRef = true;
    if (cmL != null && cmL.Locked && cmL.Burst) { StepRefMs = cmL.OnsetMs; StepRefWhat = "ComponentManager 합계 시작"; }
    else if (Culprit != null) { StepRefMs = Culprit.OnsetMs; StepRefWhat = Culprit.Series + " 시작"; }
    else if (AnchorWhat != "") { StepRefMs = AnchorMs; StepRefWhat = AnchorWhat; }
    else useRef = false;
    PidLocksAll = FoldSet(PidSeriesNames, PidSeriesData, dt, LockPeriodMs);
    foreach (GptLock l in PidLocksAll) l.LagMs = useRef ? Wrap(l.OnsetMs - StepRefMs, LockPeriodMs) : 0;
    StepPids = PickStep(PidLocksAll, "pcpu:", StepRefMs, useRef, LockPeriodMs, 200);
    // TPS 는 멈추는 쪽(피해자)이다: 멈춘 뒤 밀린 일을 몰아서 하는 것이 "박자 만드는 프로그램"으로 잡히지 않게 뺀다
    StepPids.RemoveAll(delegate(GptLock l) { return IsTpsName(l.Name == null ? "" : StripPid(l.Name)); });
    AnchorLags();
    // 박자를 만드는 프로그램 안에서 어느 스레드인지 (상위 3개 프로그램만)
    Dictionary<int, double[]> per = new Dictionary<int, double[]>();
    for (int s = 0; s < StepPids.Count && s < 3; s++) {
      uint pid = SeriesPid(StepPids[s].Series);
      for (int k = 0; k < Thr.Count; k++) if (Thr[k].Pid == pid && Thr[k].Tot >= 10) per[k] = new double[Count];
    }
    if (per.Count == 0) return;
    for (int e = 0; e < ThrN; e++) { double[] a; if (per.TryGetValue(ThrK[e], out a) && ThrI[e] < Count) a[ThrI[e]] += ThrMs[e]; }
    List<string> tn = new List<string>(); List<double[]> td = new List<double[]>();
    foreach (KeyValuePair<int, double[]> kv in per) { GptThr th = Thr[kv.Key]; tn.Add("thr:" + Nm(th.Pid) + "#" + th.Pid + "/" + th.Tid); td.Add(Resample(T, kv.Value, Count, n, dt)); }
    StepThreads = PickStep(FoldSet(tn, td, dt, LockPeriodMs), "thr:", StepRefMs, useRef, LockPeriodMs, 250);
    AnchorLags();
  }
  // 화면의 [1] 목록과 같게: 시차는 TPS 멈춤 시작(기준점) 기준으로
  static void AnchorLags() {
    if (AnchorWhat == "" || LockPeriodMs <= 0) return;
    foreach (GptLock l in PidLocksAll) l.LagMs = Wrap(l.OnsetMs - AnchorMs, LockPeriodMs);
    foreach (GptLock l in StepThreads) l.LagMs = Wrap(l.OnsetMs - AnchorMs, LockPeriodMs);
  }
  public static string UiTidText() { return UiTid != 0 ? ("#" + UiTid.ToString(CultureInfo.InvariantCulture) + " / TPS #" + UiPid.ToString(CultureInfo.InvariantCulture)) : "못 찾음"; }
  public static uint ThreadTid(string series) { int s = series.LastIndexOf('/'); uint v; return (s > 0 && uint.TryParse(series.Substring(s + 1), out v)) ? v : 0; }
  // 박자 프로그램 설명 (화면용): "ComponentManager #1234 (스레드 90개)"
  public static string PidLabel(uint pid) {
    GptPid g = FindPid(pid); string nm = g != null ? g.Name : Nm(pid);
    return nm + " #" + pid.ToString(CultureInfo.InvariantCulture) + (g != null && g.ThreadsMax > 0 ? " (스레드 " + g.ThreadsMax.ToString(CultureInfo.InvariantCulture) + "개)" : "");
  }
  public static List<string> PidTable(int max) {
    CultureInfo ci = CultureInfo.InvariantCulture; List<string> o = new List<string>();
    List<GptPid> l = new List<GptPid>(PidSer);
    l.Sort(delegate(GptPid a, GptPid b) { int c = string.Compare(a.Name, b.Name, StringComparison.OrdinalIgnoreCase); return c != 0 ? c : b.TotMs.CompareTo(a.TotMs); });
    Dictionary<uint, GptLock> lk = new Dictionary<uint, GptLock>();
    foreach (GptLock x in PidLocksAll) if (x.Series.StartsWith("pcpu:", StringComparison.Ordinal)) lk[SeriesPid(x.Series)] = x;
    foreach (GptPid g in l) {
      if (o.Count >= max) break;
      uint pp; bool hp = PidParent.TryGetValue(g.Pid, out pp);
      GptLock x; string fold = "";
      if (lk.TryGetValue(g.Pid, out x)) fold = "\tfold=" + (x.Locked ? "LOCK" : "-") + " amp=" + x.AmpPerSec.ToString("0", ci) + "/s base=" + x.BasePerSec.ToString("0", ci) + "/s width=" + x.WidthMs.ToString("0", ci) + "ms lag=" + x.LagMs.ToString("0", ci) + "ms cons=" + x.Hits + "/" + x.Cycles + " z=" + x.Z.ToString("0.0", ci);
      o.Add(g.Name + "\tpid=" + g.Pid.ToString(ci) + "\t부모=" + (hp ? Nm(pp) + "(" + pp.ToString(ci) + ")" : "?") + "\tCPU=" + g.TotMs.ToString("0", ci) + "ms\tIO=" + g.TotIo.ToString("0", ci)
        + "\t스레드=" + g.Threads.ToString(ci) + "(최대 " + g.ThreadsMax.ToString(ci) + ")\t핸들=" + g.Handles.ToString(ci) + "\t전용메모리=" + g.PrivMB.ToString("0", ci) + "MB"
        + (g.StartMs >= 0 ? "\t측정중시작=" + g.StartMs.ToString("0", ci) + "ms" : "") + fold);
    }
    return o;
  }

  // ---------- TPS 화면 스레드 상태 ----------
  public static List<string> UiSummary = new List<string>(); public static int UiStallN, UiCalmN;
  public static Dictionary<string, int> UiStallHist = new Dictionary<string, int>(), UiCalmHist = new Dictionary<string, int>();
  static readonly string[] waitNames = new string[] { "Executive", "FreePage", "PageIn", "PoolAllocation", "DelayExecution", "Suspended", "UserRequest", "WrExecutive", "WrFreePage", "WrPageIn",
    "WrPoolAllocation", "WrDelayExecution", "WrSuspended", "WrUserRequest", "WrEventPair", "WrQueue", "WrLpcReceive", "WrLpcReply", "WrVirtualMemory", "WrPageOut", "WrRendezvous", "WrKeyedEvent",
    "WrTerminated", "WrProcessInSwap", "WrCpuRateControl", "WrCalloutStack", "WrKernel", "WrResource", "WrPushLock", "WrMutex", "WrQuantumEnd", "WrDispatchInt", "WrPreempted", "WrYieldExecution",
    "WrFastMutex", "WrGuardedMutex", "WrRundown", "WrAlertByThreadId", "WrDeferredPreempt", "WrPhysicalFault", "WrIoRing", "WrMdlCache" };
  // (상태, 기다리는 이유) → 쉬운 말 [원래 이름]
  public static string ThreadStateName(int state, int wait) {
    if (state == 2) return "실행 중 [Running]";
    if (state == 1 || state == 3 || state == 7) return "CPU 차례 기다림 [Ready]";
    if (state != 5) return "기타 [state " + state + "]";
    string w = wait >= 0 && wait < waitNames.Length ? waitNames[wait] : ("wait" + wait);
    switch (wait) {
      case 6: case 13: return "무엇인가를 기다림(이벤트·메시지·다른 스레드) [" + w + "]";
      case 4: case 11: return "잠깐 쉬는 중(Sleep) [" + w + "]";
      case 21: case 37: return "프로그램 안 잠금 기다림(다른 스레드가 쥔 잠금) [" + w + "]";
      case 15: return "작업 대기열 기다림 [" + w + "]";
      case 16: case 17: return "다른 프로그램 응답 기다림 [" + w + "]";
      case 0: case 7: case 27: case 28: case 29: case 34: case 35: case 26: return "윈도우 내부 잠금 기다림 [" + w + "]";
      case 1: case 2: case 8: case 9: case 18: case 19: case 39: return "메모리 기다림 [" + w + "]";
      case 30: case 32: case 31: case 38: case 24: return "CPU 차례 기다림 [" + w + "]";
    }
    return "기다림 [" + w + "]";
  }
  static void UiAnalyze() {
    UiStallHist.Clear(); UiCalmHist.Clear(); UiSummary.Clear(); UiStallN = 0; UiCalmN = 0;
    double[] g = GetSeries("probe:tps_ui_ms"); if (g == null) { UiNote = "응답 검사 없음"; return; }
    int seen = 0;
    for (int i = 1; i < Count; i++) {
      if (UiSeen[i] == 0) continue; seen++;
      int k = (int)(T[i] / GridDt); if (k < 0 || k >= g.Length) continue;
      string nm = ThreadStateName(UiState[i], UiWait[i]);
      Dictionary<string, int> h = g[k] > 100 ? UiStallHist : (g[k] < 20 ? UiCalmHist : null);
      if (h == null) continue;
      int v; h.TryGetValue(nm, out v); h[nm] = v + 1;
      if (h == UiStallHist) UiStallN++; else UiCalmN++;
    }
    if (seen == 0) { UiNote = ThreadNote != "" ? ThreadNote : "TPS 화면 스레드를 못 찾음"; return; }
    UiSummary.Add("멈춘 동안(" + UiStallN + "번): " + HistText(UiStallHist, UiStallN, 4));
    UiSummary.Add("평소(" + UiCalmN + "번): " + HistText(UiCalmHist, UiCalmN, 4));
  }
  public static string HistText(Dictionary<string, int> h, int tot, int max) {
    List<KeyValuePair<string, int>> l = new List<KeyValuePair<string, int>>(h);
    l.Sort(delegate(KeyValuePair<string, int> a, KeyValuePair<string, int> b) { return b.Value.CompareTo(a.Value); });
    List<string> o = new List<string>();
    for (int i = 0; i < l.Count && i < max; i++) o.Add(l[i].Key + " " + (tot > 0 ? (100.0 * l[i].Value / tot).ToString("0", CultureInfo.InvariantCulture) : "0") + "%");
    return o.Count > 0 ? string.Join(" · ", o.ToArray()) : "(없음)";
  }
  public static string UiTopStall() {
    string best = ""; int bv = 0; foreach (KeyValuePair<string, int> kv in UiStallHist) if (kv.Value > bv) { bv = kv.Value; best = kv.Key; }
    if (bv == 0 || UiStallN < 5) return "";
    int b = best.IndexOf(" ["); return (b > 0 ? best.Substring(0, b) : best) + " " + (100.0 * bv / UiStallN).ToString("0", CultureInfo.InvariantCulture) + "%";
  }

  // ====================== v3: 기록(로그) 파일 ======================
  // 측정 시작 때의 파일 끝 위치부터, 측정 중에 새로 붙은 줄만 읽는다(전체 20MB, 파일당 5MB 까지). 0.1초마다 크기만 보고(파일을 열지 않음),
  // 커졌을 때만 잠깐 열어(다른 프로그램의 쓰기를 막지 않는 공유 모드) 새 줄을 센다. 줄 내용은 가려서 짧은 표본만 남긴다.
  public static bool LogEnabled = true;
  public static List<string> LogRoots = new List<string>();
  public static List<GptLogFile> LogFiles = new List<GptLogFile>();
  public static List<GptLogLine> LogLines = new List<GptLogLine>();
  public static List<string> LogDirs = new List<string>();
  static Dictionary<string, bool> logKnown = new Dictionary<string, bool>(StringComparer.OrdinalIgnoreCase);
  public static string LogNote = ""; public static long LogBytesTotal; public static int LogScanned, LogPollN; public static double LogPollCostMs;
  public static double[] LogPollT; static int logPollMax;
  public static DateTime RunStartLocal = DateTime.Now;
  public const long LogCapBytes = 20L * 1024 * 1024, LogFileCapBytes = 5L * 1024 * 1024;
  public const int MaxLogFiles = 40, MaxLogLines = 30000;
  static readonly Regex logNameRx = new Regex(@"(\.log(\.\d+)?|\.txt|\.jsonl)$|\.log[._-]", RegexOptions.IgnoreCase);
  static readonly Regex skipDirRx = new Regex(@"^(VideoManagement|Videos?|Cache|Temp|Pose|Media|Recordings?|Images?|Thumbnails?|Courses?|Assets?|Textures?|Maps?|Models?|Backup|Swings?|Clips?)$", RegexOptions.IgnoreCase);
  static readonly Regex sensitiveRx = new Regex(@"player|customer|member|account|booking|payment|profile|golfer|email|contact|reserv|user|login|auth|credential|session|lesson|student|회원|고객|예약|레슨", RegexOptions.IgnoreCase);
  public static bool IsLogName(string fileName) { return fileName != null && logNameRx.IsMatch(fileName); }
  // 개인 정보가 들어 있을 수 있는 기록(선수·회원·세션 등): 줄 수만 세고 내용은 남기지 않는다
  public static bool IsSensitiveLog(string relPath) { return relPath != null && sensitiveRx.IsMatch(relPath); }

  static void LogDiscover() {
    Stopwatch t = Stopwatch.StartNew();
    List<KeyValuePair<DateTime, string>> cand = new List<KeyValuePair<DateTime, string>>();
    Dictionary<string, string> rootOf = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
    Dictionary<string, bool> dirSeen = new Dictionary<string, bool>(StringComparer.OrdinalIgnoreCase);
    DateTime since = DateTime.Now.AddDays(-3);
    foreach (string root in LogRoots) {
      if (string.IsNullOrEmpty(root) || !Directory.Exists(root)) continue;
      Stack<KeyValuePair<string, int>> st2 = new Stack<KeyValuePair<string, int>>(); st2.Push(new KeyValuePair<string, int>(root, 0));
      while (st2.Count > 0 && t.ElapsedMilliseconds < 3000 && LogScanned < 40000) {
        KeyValuePair<string, int> d = st2.Pop();
        bool any = false;
        try {
          foreach (FileInfo f in new DirectoryInfo(d.Key).GetFiles()) {
            LogScanned++;
            if (!IsLogName(f.Name)) continue;
            logKnown[f.FullName] = true;
            if (f.LastWriteTime < since) continue;
            any = true; cand.Add(new KeyValuePair<DateTime, string>(f.LastWriteTime, f.FullName)); rootOf[f.FullName] = root;
          }
        }
        catch { }
        if (any && !dirSeen.ContainsKey(d.Key)) { dirSeen[d.Key] = true; LogDirs.Add(d.Key); }
        if (d.Value < 8) {
          try { foreach (DirectoryInfo s in new DirectoryInfo(d.Key).GetDirectories()) { if ((s.Attributes & FileAttributes.ReparsePoint) != 0 || skipDirRx.IsMatch(s.Name)) continue; st2.Push(new KeyValuePair<string, int>(s.FullName, d.Value + 1)); } } catch { }
        }
      }
    }
    // 정확한 크기·시각은 파일 자체에 물어본다(디렉터리 목록의 값은 쓰는 중인 파일이면 늦을 수 있음)
    List<KeyValuePair<DateTime, string>> fresh = new List<KeyValuePair<DateTime, string>>();
    foreach (KeyValuePair<DateTime, string> c in cand) { try { FileInfo fi = new FileInfo(c.Value); fi.Refresh(); fresh.Add(new KeyValuePair<DateTime, string>(fi.LastWriteTime, c.Value)); } catch { } if (fresh.Count >= 400) break; }
    fresh.Sort(delegate(KeyValuePair<DateTime, string> a, KeyValuePair<DateTime, string> b) { return b.Key.CompareTo(a.Key); });
    foreach (KeyValuePair<DateTime, string> c in fresh) { if (LogFiles.Count >= MaxLogFiles) break; string r; rootOf.TryGetValue(c.Value, out r); AddLogFile(c.Value, r, false); }
    if (LogDirs.Count > 12) LogDirs.RemoveRange(12, LogDirs.Count - 12);
    LogNote = "찾은 기록 파일 " + LogFiles.Count + "개 (살펴본 파일 " + LogScanned + "개, " + t.ElapsedMilliseconds + "ms)";
  }
  static void AddLogFile(string path, string root, bool isNew) {
    GptLogFile f = new GptLogFile(); f.Path = path; f.Base = Path.GetFileName(path); f.New = isNew;
    string rel = path; if (!string.IsNullOrEmpty(root) && path.StartsWith(root, StringComparison.OrdinalIgnoreCase)) rel = path.Substring(root.Length);
    f.Sensitive = IsSensitiveLog(rel);
    f.Shown = f.Sensitive ? ("(가린 파일 " + (LogFiles.Count + 1) + ")") : SafeFileName(f.Base);
    f.PollCnt = new double[logPollMax];
    try { f.Pos = isNew ? 0 : new FileInfo(path).Length; } catch { f.Pos = 0; }
    f.Started = isNew;
    LogFiles.Add(f); logKnown[path] = true;
  }
  public static string SafeFileName(string b) {
    if (b == null) return "";
    string s = Redact(b); s = s.Replace("\"", "'").Replace(",", "_");
    return s.Length > 80 ? s.Substring(0, 80) : s;
  }
  static void LogSampler() {
    try {
      Thread.CurrentThread.Priority = ThreadPriority.BelowNormal;
      double next = 0, nextScan = 5000; Stopwatch cost = new Stopwatch(); int polls = 0;
      // 시작 순간의 끝 위치로 다시 맞춘다 (찾는 동안 붙은 줄은 측정 밖)
      foreach (GptLogFile f in LogFiles) { try { if (!f.New) f.Pos = new FileInfo(f.Path).Length; } catch { } f.Started = true; }
      while (!stop && LogPollN < logPollMax) {
        double now = sw.Elapsed.TotalMilliseconds;
        if (now < next) { Thread.Sleep(5); continue; }
        next = now + 100;
        cost.Reset(); cost.Start();
        int k = LogPollN;
        for (int j = 0; j < LogFiles.Count; j++) PollLog(LogFiles[j], k, now);
        if (now >= nextScan) { nextScan = now + 5000; RescanLogDirs(); }
        cost.Stop(); polls++; LogPollCostMs += cost.Elapsed.TotalMilliseconds;
        LogPollT[k] = sw.Elapsed.TotalMilliseconds; LogPollN = k + 1;
        if (polls >= 20 && LogPollCostMs / polls > 30) { LogNote += " / 확인 비용이 커서 중단"; break; }
      }
      if (polls > 0) LogPollCostMs /= polls;
    }
    catch (Exception e) { LogNote += " / 중단 (" + e.GetType().Name + ")"; }
  }
  static void RescanLogDirs() {
    foreach (string d in LogDirs) {
      if (LogFiles.Count >= MaxLogFiles) return;
      try {
        foreach (string p in Directory.GetFiles(d)) {
          if (logKnown.ContainsKey(p) || !IsLogName(Path.GetFileName(p))) continue;
          string root = ""; foreach (string r in LogRoots) if (!string.IsNullOrEmpty(r) && p.StartsWith(r, StringComparison.OrdinalIgnoreCase)) root = r;
          AddLogFile(p, root, true);      // 측정 중 새로 생긴 기록 파일(돌려쓰기 등): 처음부터 읽는다
          if (LogFiles.Count >= MaxLogFiles) return;
        }
      }
      catch { }
    }
  }
  static void PollLog(GptLogFile f, int k, double now) {
    if (f.Capped || f.Err != "") return;
    long len;
    try { FileInfo fi = new FileInfo(f.Path); if (!fi.Exists) return; len = fi.Length; } catch { return; }
    if (len < f.Pos) { f.Pos = 0; f.Partial = ""; }        // 파일을 새로 시작함(돌려쓰기)
    if (len == f.Pos) return;
    long want = Math.Min(len - f.Pos, Math.Min(LogFileCapBytes - f.Bytes, LogCapBytes - LogBytesTotal));
    if (want > 1048576) want = 1048576;
    if (want <= 0) { f.Capped = true; return; }
    byte[] b = new byte[want]; int got = 0;
    try {
      using (FileStream fs = new FileStream(f.Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete, 4096)) {
        fs.Seek(f.Pos, SeekOrigin.Begin);
        while (got < want) { int r = fs.Read(b, got, (int)want - got); if (r <= 0) break; got += r; }
      }
    }
    catch { f.OpenFails++; if (f.OpenFails >= 20) f.Err = "열 수 없음"; return; }
    if (got <= 0) return;
    // 첫 읽기에서 UTF-16 인지 본다 (이미 있던 파일의 중간부터 읽을 때도: 0 바이트가 많으면 UTF-16. 아니면 글자 사이가 띄어져 가리기가 안 먹힌다)
    if (f.Reads == 0) { int z = 0; for (int i = 0; i < Math.Min(got, 400); i++) if (b[i] == 0) z++; f.Utf16 = (f.Pos == 0 && got >= 2 && b[0] == 0xFF && b[1] == 0xFE) || z * 4 > Math.Min(got, 400); }
    if (f.Utf16 && (got & 1) == 1) got--;
    f.Pos += got; f.Bytes += got; LogBytesTotal += got; f.Reads++;
    string text = f.Utf16 ? Encoding.Unicode.GetString(b, 0, got) : Encoding.UTF8.GetString(b, 0, got);
    text = f.Partial + text.TrimStart('\uFEFF');
    int start = 0, cnt = 0;
    for (int i = 0; i < text.Length; i++) {
      if (text[i] != '\n') continue;
      string line = text.Substring(start, i - start).TrimEnd('\r'); start = i + 1;
      if (line.Length == 0) continue;
      cnt++; LogLine(f, line, now);
    }
    f.Partial = start < text.Length ? text.Substring(start) : "";
    if (f.Partial.Length > 4000) { cnt++; LogLine(f, f.Partial, now); f.Partial = ""; }
    f.PollCnt[k] += cnt; f.Lines += cnt;
  }
  static void LogLine(GptLogFile f, string line, double now) {
    DateTime ts; double tms = double.NaN;
    if (ParseLogTime(line, RunStartLocal, out ts)) { tms = (ts - RunStartLocal).TotalMilliseconds; f.Parsed++; if (f.Diff.Count < 3000) f.Diff.Add(tms - now); if (f.TsMs.Count < 200000) f.TsMs.Add(tms); }
    if (f.Sensitive || LogLines.Count >= MaxLogLines) return;
    GptLogLine l = new GptLogLine(); l.File = LogFiles.IndexOf(f); l.TArr = now; l.TTs = tms;
    l.Text = Redact(StripLeadingTime(line)); l.Tmpl = Template(l.Text); LogLines.Add(l); f.Kept++;
  }

  // 줄 앞쪽(40자 안)의 시각: 2026-12-04 11:47:58.123 / 2026-12-04T11:47:58,123Z / 2026/12/04 11:47:58 / [11:47:58.123]
  static readonly Regex tsFull = new Regex(@"(?<!\d)(\d{4})[-/.](\d{2})[-/.](\d{2})[ T_](\d{2}):(\d{2}):(\d{2})(?:[.,](\d{1,7}))?\s?(Z|[+-]\d{2}:?\d{2})?");
  static readonly Regex tsTime = new Regex(@"(?<![\d:])(\d{2}):(\d{2}):(\d{2})[.,](\d{3,7})(?![\d])");
  public static bool ParseLogTime(string line, DateTime day, out DateTime ts) {
    ts = DateTime.MinValue;
    if (string.IsNullOrEmpty(line)) return false;
    string head = line.Length > 48 ? line.Substring(0, 48) : line;
    Match m = tsFull.Match(head);
    try {
      if (m.Success && m.Index <= 40) {
        int y = int.Parse(m.Groups[1].Value), mo = int.Parse(m.Groups[2].Value), d = int.Parse(m.Groups[3].Value);
        int h = int.Parse(m.Groups[4].Value), mi = int.Parse(m.Groups[5].Value), s = int.Parse(m.Groups[6].Value);
        if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 60) return false;
        double frac = m.Groups[7].Success ? double.Parse("0." + m.Groups[7].Value, CultureInfo.InvariantCulture) : 0;
        DateTime t = new DateTime(y, mo, d, h, mi, Math.Min(s, 59)).AddMilliseconds(frac * 1000);
        string z = m.Groups[8].Success ? m.Groups[8].Value : "";
        if (z == "Z") t = DateTime.SpecifyKind(t, DateTimeKind.Utc).ToLocalTime();
        else if (z.Length > 0) {
          int sg = z[0] == '-' ? -1 : 1; string zz = z.Substring(1).Replace(":", "");
          int oh = int.Parse(zz.Substring(0, 2)), om = int.Parse(zz.Substring(2, 2));
          t = DateTime.SpecifyKind(t.AddMinutes(-sg * (oh * 60 + om)), DateTimeKind.Utc).ToLocalTime();
        }
        ts = DateTime.SpecifyKind(t, DateTimeKind.Local); return true;
      }
      Match q = tsTime.Match(head);
      if (q.Success && q.Index <= 40) {
        int h = int.Parse(q.Groups[1].Value), mi = int.Parse(q.Groups[2].Value), s = int.Parse(q.Groups[3].Value);
        if (h > 23 || mi > 59 || s > 59) return false;
        double frac = double.Parse("0." + q.Groups[4].Value, CultureInfo.InvariantCulture);
        DateTime t = day.Date.AddHours(h).AddMinutes(mi).AddSeconds(s).AddMilliseconds(frac * 1000);
        // 자정 넘김: 기준 시각과 12시간 넘게 차이 나면 하루 앞/뒤
        if ((t - day).TotalHours > 12) t = t.AddDays(-1); else if ((day - t).TotalHours > 12) t = t.AddDays(1);
        ts = t; return true;
      }
    }
    catch { }
    return false;
  }
  static string StripLeadingTime(string line) {
    string head = line.Length > 48 ? line.Substring(0, 48) : line;
    Match m = tsFull.Match(head); if (!m.Success || m.Index > 40) m = tsTime.Match(head);
    if (m.Success && m.Index <= 40) line = line.Substring(0, m.Index) + "<t>" + line.Substring(m.Index + m.Length);
    return line;
  }

  // ---------- 가리기 (개인 정보처럼 보이는 것은 모두) ----------
  static readonly Regex rxEmail = new Regex(@"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}");
  static readonly Regex rxUrlQ = new Regex(@"(https?://[^\s?#""'<>]+)[?#][^\s""'<>]*", RegexOptions.IgnoreCase);
  static readonly Regex rxUrlUser = new Regex(@"(https?://)[^/\s:@]+(:[^/\s@]*)?@", RegexOptions.IgnoreCase);
  static readonly Regex rxWinUser = new Regex(@"(?i)([A-Z]:\\(?:Users|Documents and Settings)\\)[^\\/\s""'<>|:*?]+");
  static readonly Regex rxUnixUser = new Regex(@"(/(?:home|Users)/)[^/\s""'<>]+");
  static readonly Regex rxGuid = new Regex(@"\b([0-9a-fA-F]{8})-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b");
  static readonly Regex rxIp = new Regex(@"(?<![\d.])(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(:\d{1,5})?(?![\d.])");
  static readonly Regex rxKv = new Regex(@"(?i)([""']?)\b((?:first|last|full|display|user|nick|player|customer|member|golfer|owner|account|login|contact|guest|student|coach|instructor)[ _-]?name|name|user(?:id)?|username|player(?:id)?|customer(?:id)?|member(?:id)?|golfer|owner|account|login|e-?mail|phone|mobile|tel|address|birth\w*|password|passwd|pwd|pin|token|secret|api[_-]?key|apikey|auth\w*|cookie|session(?:id)?|card)\1\s*[:=]\s*(""[^""]*""|'[^']*'|[^,;|}\]\)\r\n]{1,40})");
  static readonly Regex rxPhoneKr = new Regex(@"(?<!\d)(?:\+?82[-\s.]?)?0?1[016789][-\s.]?\d{3,4}[-\s.]?\d{4}(?!\d)");
  static readonly Regex rxPhone = new Regex(@"(?<!\d)\+?\d{2,4}[-\s.]\d{3,4}[-\s.]\d{4}(?!\d)");
  static readonly Regex rxHangul = new Regex(@"[\uAC00-\uD7A3\u3131-\u318E]+");
  static readonly Regex rxTok = new Regex(@"[A-Za-z0-9+/=-]{24,}");
  static readonly Regex rxDigits = new Regex(@"\d{6,}");
  static readonly Regex rxCtl = new Regex(@"[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]");
  public static string Redact(string s) {
    if (s == null) return "";
    if (s.Length > 600) s = s.Substring(0, 600);
    s = rxCtl.Replace(s, " ").Replace('\t', ' ');
    s = rxHangul.Replace(s, "<KO>");      // 한글(이름일 수 있음)은 먼저 통째로 가린다
    s = rxEmail.Replace(s, "<email>");
    s = rxUrlUser.Replace(s, "$1<user>@");
    s = rxUrlQ.Replace(s, "$1?<q>");
    s = rxWinUser.Replace(s, "$1<user>");
    s = rxUnixUser.Replace(s, "$1<user>");
    s = rxKv.Replace(s, delegate(Match m) { return m.Groups[1].Value + m.Groups[2].Value + m.Groups[1].Value + "=<가림>"; });
    s = rxGuid.Replace(s, "$1-…");
    s = rxIp.Replace(s, delegate(Match m) {
      int a = int.Parse(m.Groups[1].Value), b = int.Parse(m.Groups[2].Value), c = int.Parse(m.Groups[3].Value), d = int.Parse(m.Groups[4].Value);
      if (a > 255 || b > 255 || c > 255 || d > 255) return m.Value;
      if ((a == 192 && b == 168) || (a == 127 && b == 0 && c == 0 && d == 1)) return m.Value;
      return "<ip>" + m.Groups[5].Value;
    });
    s = rxPhoneKr.Replace(s, "<phone>");
    s = rxPhone.Replace(s, "<phone>");
    s = rxTok.Replace(s, delegate(Match m) {
      bool dg = false, al = false; foreach (char c in m.Value) { if (char.IsDigit(c)) dg = true; else if (char.IsLetter(c)) al = true; }
      return (dg && al) ? "<tok>" : m.Value;
    });
    s = rxDigits.Replace(s, "<n>");
    s = Regex.Replace(s, @"\s{2,}", " ").Trim();
    if (s.Length > 160) s = s.Substring(0, 157) + "...";
    return s;
  }
  // 같은 종류의 줄인지 보려고: 숫자는 #, 앞 80자
  public static string Template(string s) {
    if (s == null) return "";
    string t = Regex.Replace(s, @"\d+", "#");
    return t.Length > 80 ? t.Substring(0, 80) : t;
  }
  // 줄이 나온 시각(ms) → 100ms 칸으로 센 뒤 격자(dt)에 고르게 나눠 담는다 (순수 계산)
  public static double[] LogBinCounts(List<double> times, int n, double dt, double binMs) {
    double[] g = new double[n]; if (n <= 0 || dt <= 0) return g;
    int per = Math.Max(1, (int)Math.Round(binMs / dt));
    int nb = (n + per - 1) / per; double[] bins = new double[nb];
    foreach (double t in times) { if (double.IsNaN(t) || t < 0) continue; int b = (int)(t / (per * dt)); if (b >= 0 && b < nb) bins[b] += 1; }
    for (int b = 0; b < nb; b++) { if (bins[b] == 0) continue; int a = b * per, e = Math.Min(n, a + per); double v = bins[b] / (e - a); for (int i = a; i < e; i++) g[i] += v; }
    return g;
  }
  // 파일 시각과 실제로 붙은 시각의 차이(중앙값)로 시계 차이를 고친다: 3초 안이면 그대로, 30분 단위 시간대 차이면 그만큼 빼기
  public static bool LogClockFix(List<double> diffs, out double offsetMs) {
    offsetMs = 0; if (diffs == null || diffs.Count < 5) return false;
    double med = Median(diffs);
    if (Math.Abs(med) <= 3000) { offsetMs = 0; return true; }
    double half = Math.Round(med / 1800000.0) * 1800000.0;
    if (half != 0 && Math.Abs(med - half) <= 3000) { offsetMs = half; return true; }
    return false;
  }
  static void AddLogSeries(int n, double dt) {
    Dictionary<string, int> used = new Dictionary<string, int>();
    for (int j = 0; j < LogFiles.Count; j++) {
      GptLogFile f = LogFiles[j];
      if (f.Lines < 6) continue;
      double off; f.UseTs = f.Parsed >= 0.7 * f.Lines && LogClockFix(f.Diff, out off); f.OffsetMs = f.UseTs ? 0 : double.NaN;
      double[] g;
      if (f.UseTs) {
        LogClockFix(f.Diff, out off); f.OffsetMs = off;
        List<double> tt = new List<double>(f.TsMs.Count); foreach (double v in f.TsMs) tt.Add(v - off);
        g = LogBinCounts(tt, n, dt, 100);
      }
      else g = Resample(LogPollT, f.PollCnt, LogPollN, n, dt);
      string nm = f.Shown; int u; used.TryGetValue(nm, out u); used[nm] = u + 1; if (u > 0) nm += "#" + (u + 1);
      Keep("log:" + nm, g);
    }
    // 저장된 줄의 시각도 같은 기준으로
    foreach (GptLogLine l in LogLines) {
      GptLogFile f = l.File >= 0 && l.File < LogFiles.Count ? LogFiles[l.File] : null;
      if (f != null && f.UseTs && !double.IsNaN(l.TTs)) l.TTs -= f.OffsetMs; else l.TTs = double.NaN;
    }
  }
  public static List<GptLock> LogBursts = new List<GptLock>();
  public static List<string> LogSamples = new List<string>();
  static void LogAnalyze() {
    LogBursts.Clear(); LogSamples.Clear();
    double P = LockPeriodMs; if (P <= 0) return;
    double refMs = StepRefWhat != "" ? StepRefMs : AnchorMs;
    foreach (GptLock l in LockAll) {
      if (l.Kind != "log" || !l.Locked || !l.Burst) continue;
      if (Math.Abs(Wrap(l.OnsetMs - refMs, P)) > 400) continue;
      l.LagMs = Wrap(l.OnsetMs - refMs, P); LogBursts.Add(l);
    }
    LogBursts.Sort(delegate(GptLock a, GptLock b) { return b.Score.CompareTo(a.Score); });
    LogSamples = PickLogSamples(LogLines, LogFiles, P, refMs, 300, 60);
  }
  // 박자 순간(refMs + k·P) 앞뒤 ±winMs 안의 줄만, 같은 종류는 한 번, 파일을 번갈아 가며 max 줄 (순수 계산)
  public static List<string> PickLogSamples(List<GptLogLine> lines, List<GptLogFile> files, double P, double refMs, double winMs, int max) {
    List<string> o = new List<string>(); if (P <= 0) return o;
    Dictionary<int, List<string>> byFile = new Dictionary<int, List<string>>(); List<int> order = new List<int>();
    Dictionary<string, bool> seen = new Dictionary<string, bool>();
    foreach (GptLogLine l in lines) {
      double t = !double.IsNaN(l.TTs) ? l.TTs : l.TArr;
      double d = Wrap(t - refMs, P); if (Math.Abs(d) > winMs) continue;
      if (l.File < 0 || l.File >= files.Count || files[l.File].Sensitive) continue;
      string key = l.File + "|" + l.Tmpl; if (seen.ContainsKey(key)) continue; seen[key] = true;
      List<string> b; if (!byFile.TryGetValue(l.File, out b)) { b = new List<string>(); byFile[l.File] = b; order.Add(l.File); }
      b.Add(files[l.File].Shown + " | " + (d >= 0 ? "+" : "") + d.ToString("0", CultureInfo.InvariantCulture) + "ms" + (double.IsNaN(l.TTs) ? "(도착)" : "") + " | " + l.Text);
    }
    int idx = 0; bool more = true;
    while (o.Count < max && more) { more = false; foreach (int f in order) { List<string> b = byFile[f]; if (idx < b.Count) { o.Add(b[idx]); more = true; if (o.Count >= max) break; } } idx++; }
    return o;
  }
  public static List<string> LogTable() {
    CultureInfo ci = CultureInfo.InvariantCulture; List<string> o = new List<string>();
    foreach (GptLogFile f in LogFiles) {
      if (f.Lines == 0 && f.Reads == 0) continue;
      o.Add(f.Shown + "\t줄=" + f.Lines.ToString(ci) + "\t시각읽힘=" + f.Parsed.ToString(ci) + (f.UseTs ? "(시각 기준, 보정 " + f.OffsetMs.ToString("0", ci) + "ms)" : "(도착 기준)") + "\t읽은=" + (f.Bytes / 1024.0).ToString("0", ci) + "KB"
        + (f.Sensitive ? "\t내용 안 남김(개인정보 가능)" : "\t표본후보=" + f.Kept.ToString(ci)) + (f.New ? "\t측정중 새 파일" : "") + (f.Capped ? "\t읽기 한도 도달" : "") + (f.Err != "" ? "\t" + f.Err : ""));
    }
    return o;
  }

  // ====================== v3: nvidia-smi (GPU 단계·클럭) ======================
  public static bool NvEnabled = true; public static string NvNote = "", NvPath = "";
  public static List<string> NvRaw = new List<string>(); public static List<double> NvRawT = new List<double>();
  static readonly object nvLock = new object();
  public static List<double> NvT = new List<double>(), NvGr = new List<double>(), NvMem = new List<double>(), NvUtil = new List<double>(), NvPow = new List<double>();
  public static List<int> NvP = new List<int>();
  public static int NvPMin = -1, NvPMax = -1, NvChanges, NvDrops; public static double NvGrMin, NvGrMax, NvGrMed;
  static Process nvProc; static IntPtr nvJob = IntPtr.Zero;
  [StructLayout(LayoutKind.Sequential)] struct JOBOBJECT_BASIC_LIMIT_INFORMATION { public long PerProcessUserTimeLimit; public long PerJobUserTimeLimit; public uint LimitFlags; public UIntPtr MinimumWorkingSetSize; public UIntPtr MaximumWorkingSetSize; public uint ActiveProcessLimit; public UIntPtr Affinity; public uint PriorityClass; public uint SchedulingClass; }
  [StructLayout(LayoutKind.Sequential)] struct IO_COUNTERS { public ulong a, b, c, d, e, f; }
  [StructLayout(LayoutKind.Sequential)] struct JOBOBJECT_EXTENDED_LIMIT_INFORMATION { public JOBOBJECT_BASIC_LIMIT_INFORMATION Basic; public IO_COUNTERS Io; public UIntPtr ProcessMemoryLimit, JobMemoryLimit, PeakProcessMemoryUsed, PeakJobMemoryUsed; }
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr attr, string name);
  [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr job, int cls, ref JOBOBJECT_EXTENDED_LIMIT_INFORMATION info, uint size);
  [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr proc);
  public static string FindNvSmi() {
    if (Environment.OSVersion.Platform != PlatformID.Win32NT) return "";
    string[] c = new string[] { Path.Combine(Environment.SystemDirectory, "nvidia-smi.exe"),
      Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"NVIDIA Corporation\NVSMI\nvidia-smi.exe") };
    foreach (string p in c) { try { if (File.Exists(p)) return p; } catch { } }
    return "";
  }
  // 0.5초마다 GPU 단계(P-state)·클럭을 적는 nvidia-smi 를 따로 띄운다. 이 진단 창이 닫히면 윈도우가 같이 끄도록 '작업 묶음(job)'에 넣는다.
  static void NvStart() {
    NvPath = FindNvSmi();
    if (NvPath == "") { NvNote = Environment.OSVersion.Platform == PlatformID.Win32NT ? "nvidia-smi 없음 (생략)" : "윈도우가 아니라 생략"; return; }
    if (IntPtr.Size != 8) { NvNote = "32비트라 생략"; return; }
    nvJob = CreateJobObject(IntPtr.Zero, null);
    if (nvJob == IntPtr.Zero) { NvNote = "작업 묶음을 못 만들어 생략"; return; }
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION info = new JOBOBJECT_EXTENDED_LIMIT_INFORMATION(); info.Basic.LimitFlags = 0x2000;   // 묶음 핸들이 닫히면 안의 프로그램을 끈다
    if (!SetInformationJobObject(nvJob, 9, ref info, (uint)Marshal.SizeOf(typeof(JOBOBJECT_EXTENDED_LIMIT_INFORMATION)))) { CloseHandle(nvJob); nvJob = IntPtr.Zero; NvNote = "작업 묶음 설정 실패로 생략"; return; }
    ProcessStartInfo si = new ProcessStartInfo(NvPath, "--query-gpu=timestamp,pstate,clocks.gr,clocks.mem,utilization.gpu,power.draw --format=csv,noheader,nounits -lms 500");
    si.UseShellExecute = false; si.CreateNoWindow = true; si.RedirectStandardOutput = true; si.RedirectStandardError = true;
    Process p = new Process(); p.StartInfo = si;
    p.OutputDataReceived += delegate(object o, DataReceivedEventArgs e) {
      if (e.Data == null) return;
      lock (nvLock) { if (NvRaw.Count < 2000) { NvRaw.Add(e.Data); NvRawT.Add(sw != null ? sw.Elapsed.TotalMilliseconds : 0); } }
    };
    p.ErrorDataReceived += delegate(object o, DataReceivedEventArgs e) { };
    p.Start(); nvProc = p;
    if (!AssignProcessToJobObject(nvJob, p.Handle)) { NvKill(); NvNote = "작업 묶음에 넣지 못해 바로 끔(생략)"; return; }
    p.BeginOutputReadLine(); p.BeginErrorReadLine();
    NvNote = "켬 (0.5초마다)";
  }
  public static void NvKill() {
    try { if (nvProc != null && !nvProc.HasExited) { nvProc.Kill(); nvProc.WaitForExit(2000); } } catch { }
    try { if (nvProc != null) nvProc.Dispose(); } catch { }
    nvProc = null;
    try { if (nvJob != IntPtr.Zero) CloseHandle(nvJob); } catch { }
    nvJob = IntPtr.Zero;
  }
  // "2026/12/09 17:13:05.123, P2, 2520, 10501, 31, 45.12" (단위 없음) (순수 계산)
  public static bool ParseNvLine(string line, out DateTime ts, out int pstate, out double gr, out double mem, out double util, out double pow) {
    ts = DateTime.MinValue; pstate = -1; gr = mem = util = pow = double.NaN;
    if (string.IsNullOrEmpty(line)) return false;
    string[] f = line.Split(','); if (f.Length < 5) return false;
    CultureInfo ci = CultureInfo.InvariantCulture;
    if (!DateTime.TryParseExact(f[0].Trim(), new string[] { "yyyy/MM/dd HH:mm:ss.fff", "yyyy/MM/dd HH:mm:ss" }, ci, DateTimeStyles.AssumeLocal, out ts)) return false;
    string ps = f[1].Trim(); if (ps.Length >= 2 && (ps[0] == 'P' || ps[0] == 'p')) { int v; if (int.TryParse(ps.Substring(1), out v)) pstate = v; }
    double x;
    if (double.TryParse(f[2].Trim(), NumberStyles.Float, ci, out x)) gr = x;
    if (double.TryParse(f[3].Trim(), NumberStyles.Float, ci, out x)) mem = x;
    if (double.TryParse(f[4].Trim(), NumberStyles.Float, ci, out x)) util = x;
    if (f.Length > 5 && double.TryParse(f[5].Trim(), NumberStyles.Float, ci, out x)) pow = x;
    return pstate >= 0 || !double.IsNaN(gr);
  }
  static void AddNvSeries(int n, double dt) {
    List<string> raw; List<double> rawT;
    lock (nvLock) { raw = new List<string>(NvRaw); rawT = new List<double>(NvRawT); }
    NvT.Clear(); NvP.Clear(); NvGr.Clear(); NvMem.Clear(); NvUtil.Clear(); NvPow.Clear();
    for (int i = 0; i < raw.Count; i++) {
      DateTime ts; int p; double gr, mem, ut, pw;
      if (!ParseNvLine(raw[i], out ts, out p, out gr, out mem, out ut, out pw)) continue;
      double t = (ts - RunStartLocal).TotalMilliseconds; if (Math.Abs(t - rawT[i]) > 5000) t = rawT[i];
      NvT.Add(t); NvP.Add(p); NvGr.Add(gr); NvMem.Add(mem); NvUtil.Add(ut); NvPow.Add(pw);
    }
    NvSummarize(NvP, NvGr, out NvPMin, out NvPMax, out NvChanges, out NvDrops, out NvGrMin, out NvGrMax, out NvGrMed);
    if (NvT.Count < 4 || n <= 0) return;
    Keep("nv:clock_gr", Hold(NvT, NvGr, n, dt)); Keep("nv:util", Hold(NvT, NvUtil, n, dt));
    List<double> pd = new List<double>(); foreach (int v in NvP) pd.Add(v); Keep("nv:pstate", Hold(NvT, pd, n, dt));
  }
  // 띄엄띄엄 읽은 값을 격자에 "마지막 값 유지"로 (순수 계산)
  public static double[] Hold(List<double> t, List<double> v, int n, double dt) {
    double[] g = new double[n]; int j = 0; double cur = v.Count > 0 && !double.IsNaN(v[0]) ? v[0] : 0;
    for (int i = 0; i < n; i++) { double tc = i * dt + dt / 2; while (j < t.Count && t[j] <= tc) { if (!double.IsNaN(v[j])) cur = v[j]; j++; } g[i] = cur; }
    return g;
  }
  // P-state: 숫자가 클수록 절전. drops = 더 깊은 절전으로 내려간 횟수
  public static void NvSummarize(List<int> p, List<double> gr, out int pmin, out int pmax, out int changes, out int drops, out double grMin, out double grMax, out double grMed) {
    pmin = -1; pmax = -1; changes = 0; drops = 0; grMin = 0; grMax = 0; grMed = 0;
    int last = -1;
    foreach (int v in p) { if (v < 0) continue; if (pmin < 0 || v < pmin) pmin = v; if (v > pmax) pmax = v; if (last >= 0 && v != last) { changes++; if (v > last) drops++; } last = v; }
    List<double> g = new List<double>(); foreach (double v in gr) if (!double.IsNaN(v)) g.Add(v);
    if (g.Count > 0) { g.Sort(); grMin = g[0]; grMax = g[g.Count - 1]; grMed = g[g.Count / 2]; }
  }
  // 윈도우 드라이버 버전(32.0.16.1692) → NVIDIA 버전(616.92) (순수 계산)
  public static string NvVersionFromWin(string v) {
    if (string.IsNullOrEmpty(v)) return "";
    StringBuilder d = new StringBuilder(); foreach (char c in v) if (char.IsDigit(c)) d.Append(c);
    if (d.Length < 5 || v.Split('.').Length != 4) return "";
    string s = d.ToString(); s = s.Substring(s.Length - 5);
    return s.Substring(0, 3).TrimStart('0') + "." + s.Substring(3);
  }

  // ====================== v3: 네트워크(이더넷) 설정 판단 (순수 계산) ======================
  // IPv4 주소 → 사설망(192.168.x / 10.x)이면 망 주소/길이, 아니면 가림
  public static string SubnetText(string ip, int prefix) {
    if (string.IsNullOrEmpty(ip)) return "";
    string[] p = ip.Split('.'); if (p.Length != 4) return "(가림)";
    int[] b = new int[4]; for (int i = 0; i < 4; i++) { if (!int.TryParse(p[i], out b[i]) || b[i] < 0 || b[i] > 255) return "(가림)"; }
    if (!((b[0] == 192 && b[1] == 168) || b[0] == 10)) return b[0] == 169 && b[1] == 254 ? "자동주소(169.254.x)" : "(가림)";
    if (prefix < 0 || prefix > 32) prefix = 24;
    uint a = ((uint)b[0] << 24) | ((uint)b[1] << 16) | ((uint)b[2] << 8) | (uint)b[3];
    uint m = prefix == 0 ? 0 : 0xFFFFFFFFu << (32 - prefix); a &= m;
    return ((a >> 24) & 255) + "." + ((a >> 16) & 255) + "." + ((a >> 8) & 255) + "." + (a & 255) + "/" + prefix;
  }
  public static bool IsIoAddress(string ip) { return ip != null && ip.StartsWith("192.168.3.", StringComparison.Ordinal); }
  // 볼 고급 설정 (드라이버 공통 이름 RegistryKeyword 기준 - 윈도우 언어와 무관)
  static readonly Regex nicKw = new Regex(@"^\*?(JumboPacket|JumboFrame|EEE|EEELinkAdvertisement|AdvancedEEE|EnableGreenEthernet|GreenEthernet|PowerSavingMode|EnablePowerManagement|ULPMode|SelectiveSuspend|InterruptModeration|InterruptModerationRate|ITR|ReceiveBuffers|TransmitBuffers|NumRxBuffers|NumTxBuffers|SpeedDuplex|FlowControl|RSS|LsoV2IPv4|WakeOnMagicPacket|EnablePME|ReduceSpeedOnPowerDown|WaitAutoNegComplete)$", RegexOptions.IgnoreCase);
  public static bool NicKeywordWanted(string kw, string displayName) {
    if (!string.IsNullOrEmpty(kw) && nicKw.IsMatch(kw)) return true;
    return displayName != null && Regex.IsMatch(displayName, "jumbo|energy|eee|green|interrupt|buffer|speed|duplex|power|절전|점보|에너지|인터럽트|버퍼|속도", RegexOptions.IgnoreCase);
  }
  // 한 설정값을 보고 고칠 점(없으면 "")
  public static string NicPropAdvice(string kw, string regValue, string displayValue, bool io) {
    string k = (kw ?? "").TrimStart('*').ToLowerInvariant(); string rv = (regValue ?? "").Trim(); string dv = (displayValue ?? "").Trim();
    long n; bool num = long.TryParse(rv, out n);
    if (k == "eee" || k == "eeelinkadvertisement" || k == "advancedeee" || k == "enablegreenethernet" || k == "greenethernet")
      return (num && n != 0) ? "절전 이더넷(EEE/Green) 켜짐 → '사용 안 함' 권장 (" + dv + ")" : "";
    if (k == "jumbopacket" || k == "jumboframe") {
      if (!io) return "";
      if (num && n >= 9000) return "";
      return "점보 패킷이 꺼져 있음(" + dv + ") → 트랙맨 안내값 9014 바이트";
    }
    if (k == "powersavingmode" || k == "ulpmode" || k == "selectivesuspend" || k == "reducespeedonpowerdown")
      return (num && n != 0) ? "절전 기능 켜짐(" + dv + ") → '사용 안 함' 권장" : "";
    if (k == "speedduplex") {
      if (!io || !num) return "";
      if (n == 0 || n == 6) return "";   // 0 = 자동, 6 = 1Gbps 전이중
      return "속도가 고정돼 있음(" + dv + ") → '1.0 Gbps 전이중' 또는 자동";
    }
    if ((k == "receivebuffers" || k == "numrxbuffers") && io && num && n < 512) return "받기 버퍼가 작음(" + dv + ") → 최대값(예: 2048) 권장";
    return "";
  }
  public static string NicSpeedAdvice(double bps, bool io) {
    if (!io || bps <= 0) return "";
    if (bps < 9.5e8) return "연결 속도가 " + (bps >= 1e9 ? (bps / 1e9).ToString("0.#", CultureInfo.InvariantCulture) + " Gbps" : (bps / 1e6).ToString("0", CultureInfo.InvariantCulture) + " Mbps") + " → 1 Gbps 가 나와야 함 (선·포트 확인)";
    return "";
  }
  public static string NicCounterAdvice(double dDiscard, double dError, bool io) {
    List<string> o = new List<string>();
    if (dError > 0) o.Add("측정 중 오류 패킷 +" + dError.ToString("0", CultureInfo.InvariantCulture));
    if (dDiscard > 0) o.Add("측정 중 버려진 패킷 +" + dDiscard.ToString("0", CultureInfo.InvariantCulture));
    if (o.Count == 0) return "";
    return string.Join(" · ", o.ToArray()) + (io ? " (iO 연결 - 선·허브·설정 확인)" : "");
  }

  // ====================== v3: 구간별 비교 (실험 전·중·후) ======================
  public static GptSeg SegStats(string name, double t0, double t1, double Pref) {
    GptSeg s = new GptSeg(); s.Name = name; s.T0 = Math.Max(0, t0); s.T1 = Math.Min(t1, DurationMs);
    double min = (s.T1 - s.T0) / 60000.0;
    int pn = 0, over = 0, ep = 0; double mx = 0, stall = 0; bool inEp = false;
    for (int k = 0; k < ProbeN; k++) {
      if (ProbeT[k] < s.T0 || ProbeT[k] >= s.T1) continue;
      pn++; double ms = ProbeMs[k]; if (ms > mx) mx = ms;
      if (ms > 100) { over++; if (!inEp) ep++; inEp = true; stall += ms; } else inEp = false;
    }
    s.ProbeN = pn; s.Over100 = over; s.Episodes = ep; s.ProbeMax = mx;
    s.StallMsPerMin = min > 0 ? stall / min : 0; s.EpisodesPerMin = min > 0 ? ep / min : 0;
    double dt = GridDt; int a = (int)(s.T0 / dt), b = Math.Min(GridN, (int)(s.T1 / dt));
    if (TpsName != "") { double[] tp = GetSeries("cpu:" + TpsName); if (tp != null && b > a) { double sum = 0; for (int i = a; i < b; i++) sum += tp[i]; s.TpsCpu = sum / (b - a) * 1000.0 / dt; } }
    double[] x = GetSeries("cpu:ComponentManager");
    if (x != null && Pref > 0 && b - a >= 200) {
      double[] y = new double[b - a]; Array.Copy(x, a, y, 0, b - a);
      GptLock l = StepAt(y, dt, Pref);
      s.HasStep = true; s.StepAmp = l.AmpPerSec; s.StepBase = l.BasePerSec; s.StepWidth = l.WidthMs; s.StepHits = l.Hits; s.StepCycles = l.Cycles; s.StepLocked = l.Locked; s.StepP = stepAtP;
    }
    return s;
  }
  static double stepAtP;
  // 박자 근처(±2%)에서 가장 뚜렷한 주기로 접어 "몰아서 일함" 크기를 잰다
  public static GptLock StepAt(double[] y, double dt, double Pref) {
    double bestP = Pref, bestV = -1;
    for (double p = Pref * 0.98; p <= Pref * 1.02; p += 1.0) { double v = FoldContrast(y, y.Length, dt, p); if (v > bestV) { bestV = v; bestP = p; } }
    stepAtP = bestP;
    GptLock l = Measure(y, y.Length, dt, bestP, 1); l.Kind = "cpu"; l.Series = "cpu:ComponentManager"; Decide(l);
    if (!l.Locked) l.AmpPerSec = Math.Min(l.AmpPerSec, l.AmpPerSec * Math.Max(0, l.Consistency));   // 박자가 안 잡히면 우연한 크기는 깎는다
    return l;
  }
  // 줄어듦 / 그대로 / 나빠짐 (minAbs: 이만큼은 달라져야 변화로 본다)
  public static string AbLabel(double before, double after, double minAbs) {
    double d = after - before;
    if (Math.Abs(d) < minAbs) return "그대로";
    if (d < 0 && after <= before * 0.6) return "줄어듦";
    if (d > 0 && after >= before * 1.4) return "나빠짐";
    return "그대로";
  }
  public static string Num(double v) { return Math.Round(v).ToString("#,0", CultureInfo.InvariantCulture); }
  // 실험 결론 (화면용 한국어)
  public static List<string> AbVerdict(string exp, GptSeg a, GptSeg b, GptSeg c) {
    List<string> o = new List<string>();
    bool probe = a.ProbeN > 20 && b.ProbeN > 20;
    string main = "";
    if (probe) {
      main = AbLabel(a.StallMsPerMin, b.StallMsPerMin, 150);
      string back = c != null && c.ProbeN > 20 ? AbLabel(b.StallMsPerMin, c.StallMsPerMin, 150) : "";
      o.Add("→ TPS 화면 멈춤(1분당): 바꾸기 전 " + Num(a.StallMsPerMin) + "ms → 바꾼 뒤 " + Num(b.StallMsPerMin) + "ms : " + main
        + (c != null && c.ProbeN > 20 ? " · 되돌린 뒤 " + Num(c.StallMsPerMin) + "ms" + (main == "줄어듦" && back == "나빠짐" ? " (다시 늘어남 = 효과 확인)" : "") : ""));
      o.Add("   0.1초 넘는 멈춤: " + Num(a.EpisodesPerMin) + "번 → " + Num(b.EpisodesPerMin) + "번 (1분당) · 가장 길게 " + Num(a.ProbeMax) + "ms → " + Num(b.ProbeMax) + "ms");
    }
    string stepL = "";
    if (a.HasStep && b.HasStep) {
      stepL = AbLabel(a.StepAmp, b.StepAmp, 150);
      o.Add("   ComponentManager 박자 일: " + Num(a.StepAmp) + " → " + Num(b.StepAmp) + " (CPU ms/초) : " + stepL + (c != null && c.HasStep ? " · 되돌린 뒤 " + Num(c.StepAmp) : ""));
    }
    if (!probe) { main = stepL; o.Insert(0, "→ TPS 화면 응답 검사가 안 돼 ComponentManager 박자로만 판단합니다: " + (stepL == "" ? "판단 불가" : stepL)); }
    if (main == "줄어듦") o.Add("   이 설정이 효과가 있습니다. 지금은 원래대로 되돌려 두었습니다. 계속 쓰려면 이 결과를 개발자에게 보내 주세요.");
    else if (main == "나빠짐") o.Add("   오히려 나빠졌습니다. 원래대로 되돌렸습니다. 이 설정은 쓰지 마세요.");
    else if (main == "그대로") o.Add("   이 설정으로는 달라지지 않았습니다. 원래대로 되돌렸습니다.");
    return o;
  }
  public static string SegLine(GptSeg s) {
    CultureInfo ci = CultureInfo.InvariantCulture;
    return s.Name + "\t" + (s.T0 / 1000).ToString("0", ci) + "~" + (s.T1 / 1000).ToString("0", ci) + "s\tprobe=" + s.ProbeN.ToString("0", ci) + " over100=" + s.Over100.ToString("0", ci) + " episodes=" + s.Episodes.ToString("0", ci)
      + " stallMsPerMin=" + s.StallMsPerMin.ToString("0", ci) + " max=" + s.ProbeMax.ToString("0", ci) + "ms\tstep=" + (s.HasStep ? s.StepAmp.ToString("0", ci) + "/s base=" + s.StepBase.ToString("0", ci) + " width=" + s.StepWidth.ToString("0", ci) + "ms P=" + s.StepP.ToString("0.0", ci) + " " + s.StepHits + "/" + s.StepCycles + (s.StepLocked ? " LOCK" : "") : "-")
      + "\ttpsCpu=" + s.TpsCpu.ToString("0", ci) + "ms/s";
  }

  // ====================== v3: 실험 (직접 고른 경우만. 우선순위·CPU 배정만, 끝나면 되돌림) ======================
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetLogicalProcessorInformationEx(int rel, IntPtr buf, ref uint len);
  // SYSTEM_LOGICAL_PROCESSOR_INFORMATION_EX (RelationProcessorCore=0): +0 관계, +4 크기, +8 Flags, +9 EfficiencyClass, +30 GroupCount, +32 GROUP_AFFINITY[](Mask 8바이트, Group 2바이트, 16바이트씩)
  // EfficiencyClass 가 가장 큰 코어 = 성능(P) 코어, 나머지 = 효율(E) 코어 (순수 계산)
  public static bool ParseCoreMasks(byte[] b, int len, out ulong pMask, out ulong eMask, out string note) {
    pMask = 0; eMask = 0; note = "";
    List<KeyValuePair<int, ulong>> cores = new List<KeyValuePair<int, ulong>>();
    int off = 0; bool multi = false;
    while (off + 8 <= len) {
      int rel = BitConverter.ToInt32(b, off); int size = BitConverter.ToInt32(b, off + 4);
      if (size <= 0 || off + size > len) break;
      if (rel == 0 && size >= 48) {
        int cls = b[off + 9]; int gc = BitConverter.ToUInt16(b, off + 30); ulong m = 0;
        for (int g = 0; g < gc; g++) {
          int go = off + 32 + g * 16; if (go + 16 > off + size) break;
          ulong mk = BitConverter.ToUInt64(b, go); int grp = BitConverter.ToUInt16(b, go + 8);
          if (grp != 0) { multi = true; continue; }
          m |= mk;
        }
        if (m != 0) cores.Add(new KeyValuePair<int, ulong>(cls, m));
      }
      off += size;
    }
    if (cores.Count == 0) { note = "코어 정보를 못 읽음"; return false; }
    int mx = -1, mn = 999; foreach (KeyValuePair<int, ulong> c in cores) { if (c.Key > mx) mx = c.Key; if (c.Key < mn) mn = c.Key; }
    if (mx == mn) { note = "P/E 코어 구분이 없는 CPU"; return false; }
    foreach (KeyValuePair<int, ulong> c in cores) { if (c.Key == mx) pMask |= c.Value; else eMask |= c.Value; }
    if (multi) note = "프로세서 그룹 0 만 사용";
    return pMask != 0 && eMask != 0;
  }
  public static ulong CoreP, CoreE; public static string CoreNote = "";
  public static bool GetCoreMasks() {
    CoreP = 0; CoreE = 0; CoreNote = "";
    try {
      uint len = 0; GetLogicalProcessorInformationEx(0, IntPtr.Zero, ref len);
      if (len == 0 || len > (1 << 22)) { CoreNote = "코어 정보 크기 이상"; return false; }
      IntPtr p = Marshal.AllocHGlobal((int)len);
      try {
        if (!GetLogicalProcessorInformationEx(0, p, ref len)) { CoreNote = "코어 정보 읽기 실패"; return false; }
        byte[] b = new byte[len]; Marshal.Copy(p, b, 0, (int)len);
        return ParseCoreMasks(b, (int)len, out CoreP, out CoreE, out CoreNote);
      }
      finally { Marshal.FreeHGlobal(p); }
    }
    catch (Exception e) { CoreNote = "코어 정보를 못 읽음 (" + e.GetType().Name + ")"; return false; }
  }
  public static int BitCount(ulong m) { int c = 0; while (m != 0) { c += (int)(m & 1); m >>= 1; } return c; }

  public static List<GptExpItem> ExpItems = new List<GptExpItem>();
  public static readonly string[] ExpNames = new string[] { "tps_priority", "cm_priority", "tps_pcores", "cm_ecores" };
  public static bool ExpKnown(string kind) { foreach (string s in ExpNames) if (s == kind) return true; return false; }
  static long StartTicksOf(Process p) { try { return p.StartTime.ToUniversalTime().Ticks; } catch { return 0; } }
  // 같은 프로그램인지: 시작 시각이 2초 안 (이름도 따로 확인). 번호(pid)가 다른 프로그램에 다시 쓰였으면 건드리지 않는다
  public static bool SameStart(long a, long b) { return a != 0 && b != 0 && Math.Abs(a - b) <= 20000000L; }
  // 바꾸기 전 값을 기록만 한다 (아직 바꾸지 않음). 오류 문장 또는 ""
  public static string ExpPlan(string kind, int[] pids) {
    ExpItems.Clear();
    if (!ExpKnown(kind)) return "모르는 실험 이름: " + kind;
    if ((kind == "tps_pcores" || kind == "cm_ecores") && (CoreP == 0 || CoreE == 0)) return "P/E 코어를 구분할 수 없어 이 실험은 생략합니다 (" + CoreNote + ")";
    foreach (int pid in pids) {
      GptExpItem it = new GptExpItem(); it.Pid = pid;
      try {
        Process p = Process.GetProcessById(pid);
        try {
          it.Name = p.ProcessName; it.StartTicks = StartTicksOf(p);
          // 실험 이름이 말하는 프로그램만 건드린다 (cm_* = ComponentManager, tps_* = TPS 화면 TrackMan.Gui.Shell)
          bool want = kind.StartsWith("cm_", StringComparison.Ordinal) ? it.Name.Equals("ComponentManager", StringComparison.OrdinalIgnoreCase) : it.Name.Equals(TpsHint, StringComparison.OrdinalIgnoreCase);
          if (!want) { it.Err = "대상이 아님(" + it.Name + ") - 건드리지 않음"; ExpItems.Add(it); continue; }
          // 시작 시각을 못 읽으면 나중에 같은 프로그램인지 확인할 수 없으므로 건드리지 않는다
          if (it.StartTicks == 0) { it.Err = "시작 시각을 못 읽음 - 건드리지 않음"; ExpItems.Add(it); continue; }
          if (kind == "tps_priority" || kind == "cm_priority") { it.What = "priority"; it.Orig = p.PriorityClass.ToString(); it.New = kind == "tps_priority" ? "AboveNormal" : "BelowNormal"; }
          else { it.What = "affinity"; it.Orig = ((long)p.ProcessorAffinity).ToString(CultureInfo.InvariantCulture); it.New = ((long)(kind == "tps_pcores" ? CoreP : CoreE)).ToString(CultureInfo.InvariantCulture); }
        }
        finally { p.Dispose(); }
      }
      catch (Exception e) { it.Err = "값을 못 읽음 (" + e.GetType().Name + ")"; }
      ExpItems.Add(it);
    }
    int ok = 0; foreach (GptExpItem it in ExpItems) if (it.Err == "") ok++;
    return ok == 0 ? "바꿀 대상의 현재 값을 읽지 못했습니다 (관리자 권한이 필요할 수 있음)" : "";
  }
  static string SetValue(int pid, long startTicks, string what, string val) {
    Process p;
    try { p = Process.GetProcessById(pid); } catch { return "없어짐"; }
    try {
      if (!SameStart(StartTicksOf(p), startTicks)) return "다른 프로그램(번호 재사용) - 건드리지 않음";
      if (what == "priority") p.PriorityClass = (ProcessPriorityClass)Enum.Parse(typeof(ProcessPriorityClass), val);
      else if (what == "affinity") { long m = long.Parse(val, CultureInfo.InvariantCulture); if (m == 0) return "잘못된 값"; p.ProcessorAffinity = new IntPtr(m); }
      else return "모르는 항목";
      return "";
    }
    catch (Exception e) { return "실패 (" + e.GetType().Name + ")"; }
    finally { try { p.Dispose(); } catch { } }
  }
  public static string ExpApply() {
    List<string> o = new List<string>();
    foreach (GptExpItem it in ExpItems) {
      if (it.Err != "") continue;
      string r = SetValue(it.Pid, it.StartTicks, it.What, it.New);
      if (r == "") it.Applied = true; else { it.Err = r; o.Add(it.Name + "#" + it.Pid + ": " + r); }
    }
    return string.Join(" / ", o.ToArray());
  }
  public static string ExpRevert() {
    List<string> o = new List<string>();
    foreach (GptExpItem it in ExpItems) {
      if (!it.Applied || it.Reverted) continue;
      string r = SetValue(it.Pid, it.StartTicks, it.What, it.Orig);
      if (r == "" || r == "없어짐") it.Reverted = true; else o.Add(it.Name + "#" + it.Pid + ": " + r);
    }
    return string.Join(" / ", o.ToArray());
  }
  public static bool ExpAllReverted() { foreach (GptExpItem it in ExpItems) if (it.Applied && !it.Reverted) return false; return true; }
  // -RevertAll: 저장해 둔 원래 값으로 (같은 프로그램일 때만)
  public static string ExpRestore(int pid, string name, long startTicks, string what, string orig) {
    try { Process p = Process.GetProcessById(pid); try { if (!string.Equals(p.ProcessName, name, StringComparison.OrdinalIgnoreCase)) return "없어짐"; } finally { p.Dispose(); } } catch { return "없어짐"; }
    return SetValue(pid, startTicks, what, orig);
  }

  // ---------- v3 원자료 ----------
  static void WriteCsvV3(string dir) {
    CultureInfo ci = CultureInfo.InvariantCulture;
    if (PidSeriesNames.Count > 0) {
      using (StreamWriter w = new StreamWriter(Path.Combine(dir, "pid_series.csv"), false, new UTF8Encoding(true))) {
        StringBuilder sb = new StringBuilder("t_ms");
        for (int k = 0; k < PidSeriesNames.Count; k++) sb.Append(',').Append('"').Append(PidSeriesNames[k].Replace("\"", "'")).Append('"');
        w.WriteLine(sb.ToString());
        for (int i = 0; i < GridN; i++) {
          sb.Length = 0; sb.Append(((int)(i * GridDt)).ToString(ci));
          for (int k = 0; k < PidSeriesData.Count; k++) { double v = i < PidSeriesData[k].Length ? PidSeriesData[k][i] : 0; sb.Append(','); if (v != 0) sb.Append(v.ToString("0.###", ci)); }
          w.WriteLine(sb.ToString());
        }
      }
    }
    if (NvT.Count > 0) {
      using (StreamWriter w = new StreamWriter(Path.Combine(dir, "gpu_clock.csv"), false, new UTF8Encoding(true))) {
        w.WriteLine("t_ms,pstate,clock_gr_mhz,clock_mem_mhz,util_pct,power_w");
        for (int i = 0; i < NvT.Count; i++) w.WriteLine(NvT[i].ToString("0", ci) + "," + NvP[i].ToString(ci) + "," + NvGr[i].ToString("0", ci) + "," + NvMem[i].ToString("0", ci) + "," + NvUtil[i].ToString("0", ci) + "," + (double.IsNaN(NvPow[i]) ? "" : NvPow[i].ToString("0.0", ci)));
      }
    }
    if (UiSeen != null && Count > 0) {
      bool any = false; for (int i = 0; i < Count; i++) if (UiSeen[i] != 0) { any = true; break; }
      if (any) {
        using (StreamWriter w = new StreamWriter(Path.Combine(dir, "tps_ui_thread.csv"), false, new UTF8Encoding(true))) {
          w.WriteLine("t_ms,state,wait_reason");
          for (int i = 0; i < Count; i++) if (UiSeen[i] != 0) w.WriteLine(T[i].ToString("0", ci) + "," + UiState[i].ToString(ci) + "," + UiWait[i].ToString(ci));
        }
      }
    }
  }
}
'@
if (-not ('GptStutter' -as [type])) {
  try { Add-Type -TypeDefinition $src -IgnoreWarnings -ErrorAction Stop }
  catch {
    Write-Host ''
    Write-Host ' 진단 프로그램을 준비하지 못했습니다. 이 화면을 찍어 개발자에게 보내 주세요.' -ForegroundColor Red
    Write-Host (' ' + $_.Exception.Message)
    if (-not $NoWait) { [void](Read-Host ' 엔터를 누르면 닫힙니다') }
    exit 1
  }
}

# ---------------- 결과 폴더 · 실험 되돌리기 기록 ----------------
function Get-OutRoots {
  $o = @(); $seen = @{}
  foreach ($cand in @('C:\golfpt-sync\diag', $(if ($env:LOCALAPPDATA) { Join-Path $env:LOCALAPPDATA 'golfpt-diag' }), $env:TEMP, [IO.Path]::GetTempPath())) {
    if (-not $cand) { continue }
    if (-not $IsWin -and $cand -like 'C:\*') { continue }
    $k = ([string]$cand).TrimEnd('\', '/').ToLower(); if (-not $k -or $seen.ContainsKey($k)) { continue }; $seen[$k] = 1
    $o += ([string]$cand).TrimEnd('\', '/')
  }
  return $o
}
function Get-OutRoot {
  foreach ($cand in (Get-OutRoots)) {
    try { if (-not (Test-Path $cand)) { New-Item -ItemType Directory -Path $cand -Force -ErrorAction SilentlyContinue | Out-Null }; if (Test-Path $cand) { return $cand } } catch {}
  }
  return (Get-Location).Path
}
$restoreName = 'experiment-restore.json'
function Find-RestoreFiles { $o = @(); foreach ($r in (Get-OutRoots)) { $f = Join-Path $r $restoreName; if (Test-Path $f) { $o += $f } }; return $o }
# 저장해 둔 원래 값으로 되돌린다 (같은 프로그램일 때만. 이미 꺼졌거나 다시 켜졌으면 되돌릴 필요 없음)
function Invoke-RevertFile([string]$path) {
  $doc = $null
  try { $doc = Get-Content $path -Raw -Encoding UTF8 | ConvertFrom-Json } catch { Write-Host ('  기록 파일을 읽지 못했습니다: ' + $path) -ForegroundColor Red; return $false }
  $allOk = $true
  foreach ($it in @($doc.items)) {
    $ticks = [long]0; [void][long]::TryParse([string]$it.startTicks, [ref]$ticks)
    $r = [GptStutter]::ExpRestore([int]$it.pid, [string]$it.name, $ticks, [string]$it.what, [string]$it.orig)
    $who = [string]$it.name + ' #' + [string]$it.pid + ' ' + $(if ($it.what -eq 'priority') { '우선순위' } else { 'CPU 배정' })
    if ($r -eq '') { Write-Host ('  되돌림: ' + $who + ' → ' + [string]$it.orig) -ForegroundColor Green }
    elseif ($r -eq '없어짐') { Write-Host ('  ' + $who + ': 이미 꺼졌거나 다시 켜짐 → 되돌릴 필요 없음') -ForegroundColor DarkGray }
    else { $allOk = $false; Write-Host ('  ' + $who + ': ' + $r) -ForegroundColor Red }
  }
  if ($allOk) { try { Remove-Item $path -Force -ErrorAction Stop } catch {} }
  return $allOk
}
function Write-ManualRevert {
  Write-Host '  직접 되돌리는 방법 (둘 중 하나):' -ForegroundColor Yellow
  Write-Host '   ① TPS 를 완전히 껐다가 다시 켜기 (트랙맨 프로그램이 원래 설정으로 다시 뜹니다)' -ForegroundColor Yellow
  Write-Host '   ② 작업 관리자(Ctrl+Shift+Esc) → 세부 정보 → 해당 프로그램 오른쪽 클릭 → "우선 순위 설정 = 보통" 또는 "선호도 설정 = 모든 프로세서"' -ForegroundColor Yellow
  Write-Host '   또는 이 진단을 같은 명령 끝에 -RevertAll 을 붙여 다시 실행' -ForegroundColor Yellow
}
if ($RevertAll) {
  Write-Host ''
  Write-Host '  지난 실험을 원래대로 되돌립니다 ...' -ForegroundColor Cyan
  $rf = @(Find-RestoreFiles)
  if ($rf.Count -eq 0) { Write-Host '  되돌릴 실험 기록이 없습니다 (이미 되돌렸거나 실험한 적 없음).' -ForegroundColor Green }
  $ok = $true; foreach ($f in $rf) { if (-not (Invoke-RevertFile $f)) { $ok = $false } }
  if (-not $ok) { Write-ManualRevert }
  Write-Host ''
  if (-not $NoWait) { [void](Read-Host '  엔터를 누르면 창이 닫힙니다') }
  exit 0
}
if ($IsWin) {
  $rf = @(Find-RestoreFiles)
  if ($rf.Count -gt 0) { Write-Host ''; Write-Host '  ※ 지난 실험이 끝까지 되돌려지지 않았을 수 있습니다. 끝난 뒤 같은 명령에 -RevertAll 을 붙여 실행하거나 TPS 를 껐다 켜 주세요.' -ForegroundColor Yellow }
}

# ---------------- 실험 확인 (직접 고른 경우만) ----------------
$expDesc = @{
  'tps_priority' = 'TPS 화면 프로그램(TrackMan.Gui.Shell)의 우선순위를 "보통 초과(AboveNormal)"로 잠깐 올립니다.'
  'cm_priority' = '박자를 만드는 ComponentManager 의 우선순위를 "보통 미만(BelowNormal)"으로 잠깐 내립니다.'
  'tps_pcores' = 'TPS 화면 프로그램을 성능 코어(P코어)에서만 돌게 잠깐 바꿉니다.'
  'cm_ecores' = '박자를 만드는 ComponentManager 를 효율 코어(E코어)에서만 돌게 잠깐 바꿉니다.'
}
if ($Experiment) {
  if ([IntPtr]::Size -ne 8) { Write-Host '  64비트 PowerShell 에서만 실험할 수 있습니다. (아무것도 바꾸지 않았습니다)' -ForegroundColor Yellow; exit 2 }
  if ($Experiment -match 'cores$') {
    if (-not [GptStutter]::GetCoreMasks()) { Write-Host ('  이 PC 는 성능/효율 코어 구분을 읽을 수 없어 이 실험은 할 수 없습니다: ' + [GptStutter]::CoreNote + ' (아무것도 바꾸지 않았습니다)') -ForegroundColor Yellow; exit 2 }
  }
  Write-Host ''
  Write-Host ' ================= 실험 모드 =================' -ForegroundColor Magenta
  Write-Host ('  ' + $expDesc[$Experiment]) -ForegroundColor Magenta
  if ($Experiment -match 'cores$') { Write-Host ('  (이 PC: 성능 코어 쪽 논리 CPU ' + [GptStutter]::BitCount([GptStutter]::CoreP) + '개, 효율 코어 쪽 ' + [GptStutter]::BitCount([GptStutter]::CoreE) + '개)') }
  Write-Host '  순서: 기준 40초 측정 → 바꿈 → 40초 측정 → 원래대로 되돌림 → 20초 확인 (약 2분 + 정리 시간)'
  Write-Host '  ※ 반드시 영업이 끝난 뒤, 손님이 없을 때, 한 타석에서만 하세요. 측정 중에는 공을 치지 마세요.' -ForegroundColor Yellow
  if ($Experiment -like 'cm_*') { Write-Host '  ※ 공 추적 프로그램(ComponentManager)을 건드립니다. 측정 중 공 추적이 느려지거나 멈출 수 있습니다. 영업 중에는 절대 하지 마세요.' -ForegroundColor Red }
  Write-Host '  ※ 바뀌는 것은 지금 켜져 있는 프로그램의 설정뿐입니다(재부팅·레지스트리·파일 변경 없음). 끝나면 자동으로 원래대로 되돌립니다.'
  Write-Host '  ※ 도중에 창을 강제로 닫으면 되돌리지 못할 수 있습니다. 그때는 TPS 를 껐다 켜거나, 같은 명령 끝에 -RevertAll 을 붙여 실행하세요.'
  Write-Host ''
  $ans = Read-Host '  계속하려면 Y 를 누르고 엔터 (다른 키 = 취소)'
  if ([string]$ans -notmatch '^\s*[Yy]\s*$') { Write-Host '  취소했습니다. 아무것도 바꾸지 않았습니다.' -ForegroundColor Green; if (-not $NoWait) { [void](Read-Host '  엔터를 누르면 창이 닫힙니다') }; exit 0 }
}

# ---------------- 화면 출력 도우미 ----------------
# 한글은 화면에서 2칸을 차지한다. 창 너비보다 긴 줄은 미리 접어서 찍는다
# (창 끝에 딱 맞거나 넘치는 줄은 윈도우 터미널이 창 크기를 바꾸는 순간 글자가 겹쳐 보이는 일이 있다).
$lines = New-Object System.Collections.Generic.List[string]
$ScreenW = 100
function ScreenWidth { $w = 100; try { $w = [int][Console]::WindowWidth } catch {}; if ($w -lt 40) { $w = 100 }; return $w }
function CellW([string]$s) {
  $w = 0
  foreach ($ch in $s.ToCharArray()) {
    $c = [int]$ch
    if (($c -ge 0x1100 -and $c -le 0x115F) -or ($c -ge 0x2E80 -and $c -le 0xA4CF) -or ($c -ge 0xAC00 -and $c -le 0xD7A3) -or ($c -ge 0xF900 -and $c -le 0xFAFF) -or ($c -ge 0xFE30 -and $c -le 0xFE4F) -or ($c -ge 0xFF00 -and $c -le 0xFF60) -or ($c -ge 0xFFE0 -and $c -le 0xFFE6) -or $c -eq 0x00B7 -or $c -eq 0x203B -or ($c -ge 0x2190 -and $c -le 0x21FF) -or ($c -ge 0x2460 -and $c -le 0x24FF) -or ($c -ge 0x25A0 -and $c -le 0x26FF)) { $w += 2 } else { $w += 1 }
  }
  return $w
}
function WrapLine([string]$s, [int]$max) {
  $out = New-Object System.Collections.Generic.List[string]
  if ((CellW $s) -le $max) { [void]$out.Add($s); return ,$out.ToArray() }
  $ind = ''; if ($s -match '^(\s*)') { $ind = $Matches[1] }
  $pad = $ind + '    '
  $cur = ''
  foreach ($tok in ($s.TrimStart() -split ' ')) {
    $try = $(if ($cur) { $cur + ' ' + $tok } else { $(if ($out.Count -eq 0) { $ind } else { $pad }) + $tok })
    if ((CellW $try) -le $max -or -not $cur) { $cur = $try } else { [void]$out.Add($cur); $cur = $pad + $tok }
  }
  if ($cur) { [void]$out.Add($cur) }
  return ,$out.ToArray()
}
function W($s, $c) {
  foreach ($ln in (WrapLine ([string]$s) ($ScreenW - 2))) { if ($c) { Write-Host $ln -ForegroundColor $c } else { Write-Host $ln } }
  [void]$lines.Add([string]$s)
}
function L($s) { [void]$lines.Add([string]$s) }   # 파일에만 기록
# 최소화했던 창을 다시 띄운 직후에는 터미널이 창 크기를 맞추는 중일 수 있다 → 크기가 0.45초 동안 그대로일 때까지(최대 3초) 기다린다
function WaitConsoleSettle {
  if (-not $IsWin) { return }
  $last = ''; $same = 0; $t0 = [Diagnostics.Stopwatch]::StartNew()
  while ($t0.ElapsedMilliseconds -lt 3000) {
    $cur = ''; try { $cur = '' + [Console]::WindowWidth + 'x' + [Console]::WindowHeight + '/' + [Console]::BufferWidth } catch { return }
    if ($cur -eq $last) { $same++ } else { $same = 0; $last = $cur }
    if ($same -ge 3) { break }
    Start-Sleep -Milliseconds 150
  }
  Start-Sleep -Milliseconds 300
}

# ---------------- 콘솔 소속 검사 ----------------
# 별도의 짧은 PowerShell(창 없음, 결과는 임시 파일로)이 후보 프로그램의 콘솔에 잠깐 붙어서(AttachConsole)
# 그 콘솔에 붙어 있는 프로그램 번호 목록(GetConsoleProcessList)과 콘솔 창의 주인(OpenConsole/conhost)만 읽고 바로 떨어진다.
# 신호(Ctrl+C 등)를 보내지 않고, 글자를 쓰거나 읽지 않는다. 이 진단 창 자신의 콘솔은 건드리지 않는다(별도 프로세스).
$conHelper = @'
param([string]$Pids, [string]$Out)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
public static class GptCon {
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool AttachConsole(uint pid);
  [DllImport("kernel32.dll")] static extern bool FreeConsole();
  [DllImport("kernel32.dll", SetLastError = true)] static extern uint GetConsoleProcessList(uint[] list, uint count);
  [DllImport("kernel32.dll")] static extern IntPtr GetConsoleWindow();
  [DllImport("kernel32.dll")] static extern bool SetConsoleCtrlHandler(IntPtr h, bool add);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder sb, int max);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  public static string[] Probe(uint[] pids, int budgetMs) {
    List<string> o = new List<string>();
    uint self = (uint)Process.GetCurrentProcess().Id;
    Stopwatch sw = Stopwatch.StartNew();
    FreeConsole();
    SetConsoleCtrlHandler(IntPtr.Zero, true);
    foreach (uint p in pids) {
      if (sw.ElapsedMilliseconds > budgetMs) { o.Add("#시간초과"); break; }
      if (p == self || p <= 4) continue;
      if (!AttachConsole(p)) continue;
      try {
        uint[] l = new uint[512]; uint c = GetConsoleProcessList(l, 512);
        IntPtr w = GetConsoleWindow(); uint owner = 0; string cls = ""; bool vis = false;
        if (w != IntPtr.Zero) { GetWindowThreadProcessId(w, out owner); StringBuilder sb = new StringBuilder(64); GetClassName(w, sb, 64); cls = sb.ToString(); vis = IsWindowVisible(w); }
        List<string> m = new List<string>();
        for (int i = 0; i < c && i < 512; i++) if (l[i] != self) m.Add(l[i].ToString());
        m.Sort();
        o.Add(p + "\t" + string.Join(",", m.ToArray()) + "\t" + owner + "\t" + cls + "\t" + (vis ? "1" : "0"));
      }
      finally { FreeConsole(); }
    }
    return o.ToArray();
  }
}
"@
$list = @($Pids -split ',' | Where-Object { $_ } | ForEach-Object { [uint32]$_ })
$r = [GptCon]::Probe([uint32[]]$list, 8000)
[IO.File]::WriteAllLines($Out, [string[]]$r)
'@
function Get-ConsoleGroups {
  $res = @{ note = ''; groups = @() }
  if (-not $IsWin) { $res.note = '윈도우가 아니라 생략'; return $res }
  if ($NoConsoleCheck) { $res.note = '끔(-NoConsoleCheck)'; return $res }
  $cand = @()
  try { $cand = @([GptStutter]::ConsoleCandidates()) } catch {}
  if ($cand.Count -eq 0) { $res.note = '후보 없음'; return $res }
  $tag = [guid]::NewGuid().ToString('N').Substring(0, 8)
  $tmp = [IO.Path]::GetTempPath()
  $ps1 = Join-Path $tmp ('golfpt-con-' + $tag + '.ps1'); $out = Join-Path $tmp ('golfpt-con-' + $tag + '.txt')
  $o1 = Join-Path $tmp ('golfpt-con-' + $tag + '.o.txt'); $o2 = Join-Path $tmp ('golfpt-con-' + $tag + '.e.txt')
  try {
    [IO.File]::WriteAllText($ps1, $conHelper, (New-Object System.Text.UTF8Encoding($true)))
    $exe = (Get-Process -Id $PID).Path
    if (-not $exe) { $exe = Join-Path $PSHOME 'powershell.exe' }
    $argl = @('-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', ('"' + $ps1 + '"'), '-Pids', ($cand -join ','), '-Out', ('"' + $out + '"'))
    $p = Start-Process -FilePath $exe -ArgumentList $argl -NoNewWindow -PassThru -RedirectStandardOutput $o1 -RedirectStandardError $o2
    if (-not $p.WaitForExit(25000)) { try { $p.Kill() } catch {}; $res.note = '시간 초과로 중단' }
    $raw = @(); if (Test-Path $out) { $raw = @(Get-Content $out -Encoding UTF8) }
    if ($raw.Count -eq 0 -and -not $res.note) { $e = ''; if (Test-Path $o2) { $e = ((Get-Content $o2 -Raw) -replace '\s+', ' ') }; if ($e.Length -gt 160) { $e = $e.Substring(0, 160) }; $res.note = '결과 없음 ' + $e }
    $seen = @{}
    foreach ($r in $raw) {
      if ($r -like '#*') { $res.note = $r.Substring(1); continue }
      $f = $r -split "`t"; if ($f.Count -lt 5) { continue }
      if ($seen.ContainsKey($f[1])) { continue }; $seen[$f[1]] = 1
      $owner = [uint32]0; [void][uint32]::TryParse($f[2], [ref]$owner)
      $on = ''; if ($owner -gt 0) { [void][GptStutter]::PidName.TryGetValue($owner, [ref]$on); if (-not $on) { try { $on = (Get-Process -Id $owner -ErrorAction Stop).ProcessName } catch { $on = '?' } } }
      $mem = @()
      foreach ($m in ($f[1] -split ',')) {
        if (-not $m) { continue }
        $mn = ''; [void][GptStutter]::PidName.TryGetValue([uint32]$m, [ref]$mn)
        if (-not $mn) { try { $mn = (Get-Process -Id ([int]$m) -ErrorAction Stop).ProcessName } catch { $mn = '?' } }
        if ([uint32]$m -eq [uint32]$PID) { $mn = $mn + '(진단 자신)' }
        $mem += ($mn + '(' + $m + ')')
      }
      $res.groups += ,@{ owner = $on; ownerPid = $owner; cls = $f[3]; visible = ($f[4] -eq '1'); members = $mem; memberNames = @($mem | ForEach-Object { ($_ -replace '\(.*$', '') }) }
    }
  } catch { $res.note = '검사 실패: ' + $_.Exception.Message }
  finally { foreach ($x in @($ps1, $out, $o1, $o2)) { try { if (Test-Path $x) { Remove-Item $x -Force -ErrorAction SilentlyContinue } } catch {} } }
  return $res
}

# ---------------- 네트워크(랜카드) 설정·오류 수 (읽기만) ----------------
function MaskLen([string]$m) { $n = 0; foreach ($o in ($m -split '\.')) { $b = 0; [void][int]::TryParse($o, [ref]$b); while ($b -gt 0) { $n += ($b -band 1); $b = $b -shr 1 } }; return $n }
function NormName([string]$s) { return ([string]$s -replace '[^A-Za-z0-9]', '').ToLower() }
function SpeedTxt([double]$bps) { if ($bps -ge 1e9) { return ('{0:0.#} Gbps' -f ($bps / 1e9)) } elseif ($bps -gt 0) { return ('{0:0} Mbps' -f ($bps / 1e6)) } else { return '속도 모름' } }
function Get-NicInfo {
  $r = @{ note = ''; list = @() }
  if (-not $IsWin) { $r.note = '윈도우가 아니라 생략'; return $r }
  if ($NoNic) { $r.note = '끔(-NoNic)'; return $r }
  $ads = $null
  try { $ads = @(Get-NetAdapter -ErrorAction Stop) } catch { $r.note = 'Get-NetAdapter 안 됨 → WMI 로 대신'; $ads = $null }
  if ($null -ne $ads) {
    foreach ($a in $ads) {
      $up = ([string]$a.Status -eq 'Up')
      if (-not $up -and [bool]$a.Virtual) { continue }
      $e = @{ name = [string]$a.Name; desc = [string]$a.InterfaceDescription; status = [string]$a.Status; bps = [double]0; ips = @(); io = $false; props = @(); pm = ''; virt = [bool]$a.Virtual }
      try { $e.bps = [double]$a.ReceiveLinkSpeed } catch {}
      if ($e.bps -le 0) { try { $e.bps = [double]$a.Speed } catch {} }
      try { foreach ($ip in @(Get-NetIPAddress -InterfaceIndex $a.ifIndex -AddressFamily IPv4 -ErrorAction Stop)) { $e.ips += [GptStutter]::SubnetText([string]$ip.IPAddress, [int]$ip.PrefixLength); if ([GptStutter]::IsIoAddress([string]$ip.IPAddress)) { $e.io = $true } } } catch {}
      try {
        foreach ($pp in @(Get-NetAdapterAdvancedProperty -Name $a.Name -ErrorAction Stop)) {
          $kw = [string]$pp.RegistryKeyword; $dn = [string]$pp.DisplayName
          if (-not [GptStutter]::NicKeywordWanted($kw, $dn)) { continue }
          $e.props += ,@{ kw = $kw; dn = $dn; dv = [string]$pp.DisplayValue; rv = (@($pp.RegistryValue) -join ',') }
        }
      } catch {}
      try { $pm = Get-NetAdapterPowerManagement -Name $a.Name -ErrorAction Stop; $e.pm = [string]$pm.AllowComputerToTurnOffDevice } catch {}
      $r.list += ,$e
    }
  } else {
    try {
      $cfgs = @{}; foreach ($c in @(Get-CimInstance Win32_NetworkAdapterConfiguration -Filter 'IPEnabled=True' -ErrorAction Stop)) { $cfgs[[int]$c.Index] = $c }
      foreach ($a in @(Get-CimInstance Win32_NetworkAdapter -Filter 'NetEnabled=True' -ErrorAction Stop)) {
        $e = @{ name = [string]$a.NetConnectionID; desc = [string]$a.Name; status = 'Up'; bps = [double]0; ips = @(); io = $false; props = @(); pm = ''; virt = $false }
        try { $e.bps = [double]$a.Speed } catch {}
        $c = $cfgs[[int]$a.Index]
        if ($c) {
          $ipl = @($c.IPAddress); $msk = @($c.IPSubnet)
          for ($k = 0; $k -lt $ipl.Count; $k++) {
            if ([string]$ipl[$k] -notmatch '^\d+\.\d+\.\d+\.\d+$') { continue }
            $pl = 24; if ($k -lt $msk.Count) { $pl = MaskLen ([string]$msk[$k]) }
            $e.ips += [GptStutter]::SubnetText([string]$ipl[$k], $pl); if ([GptStutter]::IsIoAddress([string]$ipl[$k])) { $e.io = $true }
          }
        }
        $r.list += ,$e
      }
    } catch { $r.note += ' / WMI 도 실패' }
  }
  return $r
}
function Get-NicCounters($info) {
  $c = @{}
  if (-not $IsWin -or $NoNic -or -not $info) { return $c }
  foreach ($e in $info.list) {
    if (-not $e.name) { continue }
    try { $st = Get-NetAdapterStatistics -Name $e.name -ErrorAction Stop; $c[$e.name] = @{ disc = [double]$st.ReceivedDiscardedPackets + [double]$st.OutboundDiscardedPackets; err = [double]$st.ReceivedPacketErrors + [double]$st.OutboundPacketErrors; rx = [double]$st.ReceivedBytes; tx = [double]$st.SentBytes } } catch {}
  }
  if ($c.Count -eq 0 -and $info.list.Count -gt 0) {
    try {
      foreach ($pr in @(Get-CimInstance Win32_PerfRawData_Tcpip_NetworkInterface -ErrorAction Stop)) {
        $key = NormName $pr.Name
        foreach ($e in $info.list) { if ($e.name -and (NormName $e.desc) -eq $key) { $c[$e.name] = @{ disc = [double]$pr.PacketsReceivedDiscarded + [double]$pr.PacketsOutboundDiscarded; err = [double]$pr.PacketsReceivedErrors + [double]$pr.PacketsOutboundErrors; rx = [double]$pr.BytesReceivedPersec; tx = [double]$pr.BytesSentPersec } } }
      }
    } catch {}
  }
  return $c
}
# 화면용 경고 + 파일용 상세
function Get-NicReport($info, $c0, $c1) {
  $o = @{ screen = @(); file = @(); ioFound = $false }
  if (-not $info) { return $o }
  if ($info.note) { $o.file += ('  메모: ' + $info.note) }
  foreach ($e in $info.list) {
    $warn = @()
    $sa = [GptStutter]::NicSpeedAdvice($e.bps, $e.io); if ($sa) { $warn += $sa }
    foreach ($pp in $e.props) { $adv = [GptStutter]::NicPropAdvice($pp.kw, $pp.rv, $pp.dv, $e.io); if ($adv) { $warn += $adv } }
    if ($e.io -and $e.pm -eq 'Enabled') { $warn += '윈도우가 절전하려고 이 랜카드를 끌 수 있음 → 장치 관리자 > 전원 관리 탭에서 체크 해제 권장' }
    $cnt = ''
    if ($c0.ContainsKey($e.name) -and $c1.ContainsKey($e.name)) {
      $dd = $c1[$e.name].disc - $c0[$e.name].disc; $de = $c1[$e.name].err - $c0[$e.name].err
      $ca = [GptStutter]::NicCounterAdvice($dd, $de, $e.io); if ($ca) { $warn += $ca }
      $cnt = ' · 측정 중 받은 ' + ('{0:0.0}' -f (($c1[$e.name].rx - $c0[$e.name].rx) / 1MB)) + 'MB · 버림 +' + $dd + ' · 오류 +' + $de + ' (누적 버림 ' + $c1[$e.name].disc + ', 오류 ' + $c1[$e.name].err + ')'
    }
    $ipt = $(if ($e.ips.Count -gt 0) { ($e.ips -join ', ') } else { 'IPv4 없음' })
    $o.file += ('  ' + $e.name + ' / ' + $e.desc + ' / ' + $e.status + ' / ' + (SpeedTxt $e.bps) + ' / ' + $ipt + $(if ($e.io) { ' / ★ iO 연결(192.168.3.x)' } else { '' }) + $(if ($e.virt) { ' / 가상' } else { '' }) + ' / 절전으로 끄기 허용=' + $e.pm + $cnt)
    foreach ($pp in $e.props) { $o.file += ('      ' + $pp.dn + ' = ' + $pp.dv + '   [' + $pp.kw + '=' + $pp.rv + ']') }
    foreach ($w0 in $warn) { $o.file += ('      ! ' + $w0) }
    if ($e.io) {
      $o.ioFound = $true
      $o.screen += ,@(('  [iO 네트워크] ' + $e.name + ' (' + $ipt + ', ' + (SpeedTxt $e.bps) + ')' + $(if ($warn.Count -gt 0) { ': ' + ($warn -join ' · ') } else { ' 설정·오류 정상' })), $(if ($warn.Count -gt 0) { 'Yellow' } else { $null }))
    } elseif ($warn.Count -gt 0 -and $e.status -eq 'Up' -and $cnt -and ($warn -join ' ') -match '패킷') {
      $o.screen += ,@(('  [네트워크] ' + $e.name + ': ' + ($warn -join ' · ')), 'DarkGray')
    }
  }
  if (-not $o.ioFound -and $info.list.Count -gt 0) { $o.screen += ,@('  [iO 네트워크] 192.168.3.x 에 연결된 랜카드를 찾지 못했습니다 (iO 선이 빠졌거나 주소가 다름)', 'Yellow') }
  return $o
}

# ---------------- 안내 + 카운트다운 ----------------
Write-Host ''
Write-Host ' ==============================================' -ForegroundColor Cyan
Write-Host ('  Golf PT - 트랙맨 영상 끊김 진단 (3차)' + $(if ($Experiment) { ' · 실험 ' + $Experiment } else { '' })) -ForegroundColor Cyan
Write-Host ' ==============================================' -ForegroundColor Cyan
Write-Host '  1) TPS 에서 스윙 영상을 0.25배속으로 재생해 두세요 (끊기는 그 상태 그대로).'
Write-Host ('  2) ' + $Delay + '초 뒤 측정을 시작합니다. 그 전에 TPS 화면을 한 번 클릭해 주세요.')
Write-Host ('  3) ' + $Seconds + '초 동안 마우스·키보드를 만지지 마세요. 끝나면 "삐빅" 소리가 나고 결과가 뜹니다.')
Write-Host '  ※ 읽기만 합니다. 화면 내용·회원 정보는 읽지 않고, 프로그램 이름과 사용량 수치만 잽니다.' -ForegroundColor DarkGray
Write-Host ''
$remote = $false
try { if (@(Get-NetTCPConnection -LocalPort 5900 -State Established -ErrorAction SilentlyContinue).Count -gt 0) { $remote = $true } } catch {}
if ($remote) { Write-Host '  ※ 지금 원격 접속(VNC) 중입니다. 원격 접속 자체가 화면을 끊기게 할 수 있어, 가능하면 타석 PC 앞에서 직접 실행하세요.' -ForegroundColor Yellow; Write-Host '' }
$nicInfo = $null; $nic0 = @{}
if ($IsWin -and -not $NoNic) { Write-Host '  네트워크 설정을 읽는 중 ...' -ForegroundColor DarkGray; try { $nicInfo = Get-NicInfo; $nic0 = Get-NicCounters $nicInfo } catch {} }
for ($i = $Delay; $i -ge 1; $i--) { Write-Host ("`r  측정 시작까지 " + $i + '초 ...   ') -NoNewline; Start-Sleep -Seconds 1 }
Write-Host ("`r  측정 중 ... " + $Seconds + '초 (이 창은 잠시 내려갑니다)          ')
$startAt = Get-Date

# ---------------- 측정 ----------------
#<MEASURE>
[GptStutter]::ProbeEnabled = (-not $NoProbe)
[GptStutter]::GpuEnabled = (-not $NoGpu)
[GptStutter]::NvEnabled = (-not $NoNvSmi)
[GptStutter]::LogEnabled = (-not $NoLogs)
[GptStutter]::LogRoots.Clear()
if ($IsWin) { foreach ($r0 in @('C:\ProgramData\TrackMan', $(if ($env:LOCALAPPDATA) { Join-Path $env:LOCALAPPDATA 'TrackMan' }), $(if ($env:APPDATA) { Join-Path $env:APPDATA 'TrackMan' }))) { if ($r0) { [GptStutter]::LogRoots.Add($r0) } } }
[GptStutter]::ConsoleWindow(6, $false)
$runErr = ''
try { [GptStutter]::Run($Seconds, 25) } catch { $runErr = $_.Exception.Message }
try { [GptStutter]::CollectProcInfo() } catch {}
[GptStutter]::ConsoleWindow(9, $true)
try { [Console]::Beep(880, 180); [Console]::Beep(1175, 280) } catch {}
#</MEASURE>
Write-Host '  측정 끝. 결과를 정리하는 중입니다 (10~20초). 창을 닫지 말고 기다려 주세요 ...'
$nic1 = @{}; if ($nicInfo) { try { $nic1 = Get-NicCounters $nicInfo } catch {} }

# 간이 방식(부모 정보 없음)이면 윈도우 관리 정보에서 프로그램 번호·부모 번호·이름만 가져온다 (명령줄은 가져오지 않음)
if ([GptStutter]::PidParent.Count -eq 0 -and $IsWin) {
  try {
    foreach ($p in @(Get-CimInstance -ClassName Win32_Process -Property ProcessId, ParentProcessId, Name -ErrorAction Stop)) {
      $pp = [uint32]$p.ProcessId
      [GptStutter]::PidParent[$pp] = [uint32]$p.ParentProcessId
      if (-not [GptStutter]::PidName.ContainsKey($pp)) { [GptStutter]::PidName[$pp] = ([string]$p.Name -replace '(?i)\.exe$', '') }
    }
  } catch {}
}
$found = @()
try { $found = @([GptStutter]::Analyze()) } catch { $runErr = ($runErr + ' / 분석: ' + $_.Exception.Message) }
$con = Get-ConsoleGroups

$cnt = [GptStutter]::Count
$dur = [math]::Round([GptStutter]::DurationMs / 1000.0, 1)
$mode = [GptStutter]::Mode
$mainShare = 0.0
$mainName = [GptStutter]::ForegroundMajority([ref]$mainShare)
$mainShare = [math]::Round(100.0 * $mainShare)
$shellRx = '(?i)^(powershell|pwsh|cmd|conhost|WindowsTerminal|OpenConsole|explorer|Taskmgr)$'
$LockP = [double][GptStutter]::LockPeriodMs
$tps = [string][GptStutter]::TpsName
$VideoPeriodMs = 2270.0     # 폰 영상(60fps)으로 잰 끊김 주기

$kindKo = @{ 'CPU' = 'CPU 사용'; 'IO' = '디스크·네트워크'; 'START' = '매번 새로 실행됨'; 'WIN' = '창 변화'; 'SYS' = '시스템'; 'PROBE' = 'TPS 응답'; 'GPU' = '그래픽' }
$hint = @{
  'WmiPrvSE' = '어떤 프로그램이 주기적으로 PC 정보를 조회(WMI)하는 중'
  'node' = '저희 타석 에이전트'
  'tvnserver' = '원격 접속 프로그램(TightVNC)'
  'MsMpEng' = '윈도우 기본 백신'
  'dwm' = '윈도우 화면 합성 - 원인이 아니라 결과일 수 있음'
  'HPosControlServer64' = '레슨 예약·POS 프로그램'
}
function FmtFinding($x) {
  $per = '{0:0.00}' -f $x.PeriodSec; $st = [math]::Round(100 * $x.Strength)
  $amt = ''
  if ($x.Kind -eq 'IO') { $amt = ' · 1회 약 ' + ('{0:0}' -f $x.PerCycle) + '건' }
  $k = $kindKo[$x.Kind]; if (-not $k) { $k = $x.Kind }
  $s = ('{0}  [{1}]  주기 {2}초 · 규칙성 {3}%{4}' -f $x.Name, $k, $per, $st, $amt)
  $base = ([string]$x.Name -split ' / ')[0]
  if ($hint.ContainsKey($base)) { $s += ('  ← ' + $hint[$base]) }
  return $s
}

# ---------------- 결과 화면 ----------------
$stamp = $startAt.ToString('yyyyMMdd-HHmmss')
$code = $stamp + '-' + ('{0:x6}' -f (Get-Random -Maximum 16777216))
WaitConsoleSettle
if ($IsWin) { try { Clear-Host } catch {} }
$ScreenW = ScreenWidth
Write-Host ''
W (' ================= 끊김 진단 결과 (3차) =================' + $(if ($Experiment) { ' (실험 전 기준 측정)' } else { '' })) Cyan
W ('  측정: ' + $startAt.ToString('yyyy-MM-dd HH:mm') + ' · ' + $dur + '초 · 표본 ' + $cnt + '개 · 방식 ' + $mode + $(if ($Label) { ' · 구분 ' + $Label } else { '' }))
W ('  측정 중 맨 앞 화면: ' + $(if ($mainName) { $mainName + ' (' + $mainShare + '%)' } else { '확인 못 함' }))
if ($runErr) { W ('  ! 오류: ' + $runErr) Red }
if ($mode -ne 'native') { W '  ! 정밀 측정이 안 되는 PC 라 간이 방식으로 쟀습니다 (0.1초 간격).' Yellow }
if ($mainName -and ($mainName -match $shellRx -or -not [GptStutter]::IsFamily($mainName))) { W '  ! 측정 중 TPS 가 맨 앞에 있지 않았습니다. TPS 화면을 클릭해 둔 뒤 다시 측정해 주세요.' Yellow }
W ''
if ($LockP -gt 0) {
  $same = ([math]::Abs($LockP - $VideoPeriodMs) / $VideoPeriodMs) -le 0.05
  W ('  [박자] ' + ('{0:0.00}' -f ($LockP / 1000)) + '초마다 되풀이되는 것이 잡혔습니다. (영상으로 잰 끊김: 약 2.27초 → ' + $(if ($same) { '같은 박자' } else { '다른 박자' }) + ')') Green
} else {
  W '  [박자] 1.5~3.5초 박자로 되풀이되는 것이 잡히지 않았습니다. (영상으로 잰 끊김: 약 2.27초)' Yellow
}
# TPS 화면: 응답 검사 + CPU
$probeLock = [GptStutter]::ProbeStall; $td = [GptStutter]::TpsDip
if ([GptStutter]::ProbeN -gt 0) {
  $s = '  [TPS 화면 응답] 0.1초 넘게 멈춤 ' + [GptStutter]::ProbeEpisodes + '번 / ' + $dur + '초 · 가장 길게 ' + ('{0:0.00}' -f ([GptStutter]::ProbeMax / 1000)) + '초'
  if ($probeLock -and $probeLock.Locked) { $s += ' · ' + ('{0:0.00}' -f ($LockP / 1000)) + '초마다 되풀이 (' + $probeLock.Hits + "/" + $probeLock.Cycles + '번)'; W $s Green }
  else { W $s }
} else {
  $why = [string][GptStutter]::ProbeNote; if (-not $why) { $why = '측정 안 됨' }
  W ('  [TPS 화면 응답] 검사 못 함 (' + $why + ')') DarkGray
}
if ($td -and $LockP -gt 0) {
  $left = 0; if ($td.BasePerSec -gt 0) { $left = [math]::Max(0, [math]::Round(100 * (1 - $td.AmpPerSec / $td.BasePerSec))) }
  $s = '  [TPS 화면 CPU] 이 박자에 ' + ('{0:0.00}' -f ($td.WidthMs / 1000)) + '초 동안 평소의 ' + $left + '%로 떨어짐 (' + $td.Hits + '/' + $td.Cycles + '번)'
  if ($td.Locked) { W $s Green } else { W ($s + ' - 뚜렷하지 않음') DarkGray }
}
W ''
$locks = @([GptStutter]::Locks | Where-Object { $_.Name -ne $tps -and $_.Kind -ne 'probe' })
if ($LockP -gt 0) {
  W ('  [1] 이 박자에 맞물려 움직이는 프로그램 (TPS 가 멈추는 순간 기준)') White
  if ($locks.Count -eq 0) { W '      (없음)' DarkGray }
  foreach ($l in ($locks | Select-Object -First 8)) {
    $mark = $(if ($l -eq [GptStutter]::Culprit) { '    ★ ' } elseif ($l.Burst) { '    ▲ ' } else { '    ▼ ' })
    W ($mark + [GptStutter]::Friendly($l.Name) + '  ' + [GptStutter]::LockText($l)) $(if ($l -eq [GptStutter]::Culprit) { 'Yellow' } else { $null })
  }
}
$lockedNames = @{}; foreach ($l in [GptStutter]::Locks) { $lockedNames[$l.Name] = 1 }
$others = @($found | Where-Object { $_.Strength -ge 0.5 -and -not $lockedNames.ContainsKey((([string]$_.Name -split ' / ')[0])) -and $_.Kind -ne 'PROBE' })
if ($others.Count -gt 0) {
  W '  [2] 그 밖에 주기적으로 움직이는 것 (참고)' White
  foreach ($x in ($others | Select-Object -First 5)) { W ('      ' + (FmtFinding $x)) DarkGray }
}
# 콘솔 소속: 기준 박자에 맞물린 콘솔 창(OpenConsole/conhost)에 어느 프로그램이 붙어 있는지
$conLine = ''; $conOwner = ''
foreach ($g in $con.groups) {
  $who = @($g.memberNames | Where-Object { $_ -and $_ -ne '?' -and $_ -notmatch '진단 자신' -and $_ -notmatch '^(cmd|powershell|pwsh|conhost|OpenConsole)$' })
  if (-not ($g.owner -match '(?i)^(OpenConsole|conhost)$')) { continue }
  $hostLocked = $lockedNames.ContainsKey($g.owner)
  $hasTm = @($who | Where-Object { [GptStutter]::IsFamily($_) }).Count -gt 0
  if ($hostLocked -or $hasTm) {
    $conOwner = $g.owner; $conWho = @($who | Select-Object -Unique)
    $conLine = '  [콘솔 창] ' + $g.owner + ' 에 붙은 프로그램: ' + $(if ($who.Count -gt 0) { ($who | Select-Object -Unique) -join ', ' } else { '(셸만)' }) + $(if (-not $g.visible) { ' (창 숨김)' } else { '' })
    break
  }
}
if ($conLine) { W $conLine }
# [v3] 박자를 만드는 트랙맨 프로그램(pid) + 그 안의 스레드 + 콘솔 묶음·부모·연결
function Get-Peers([uint32]$procId) {
  $lo = 0; $lan = @(); $oth = 0
  if (-not $IsWin) { return @{ lo = 0; lan = @(); oth = 0; ok = $false } }
  try {
    foreach ($c in @(Get-NetTCPConnection -OwningProcess $procId -State Established -ErrorAction SilentlyContinue)) {
      $ra = [string]$c.RemoteAddress
      if ($ra -eq '127.0.0.1' -or $ra -eq '::1') { $lo++ } elseif ($ra -like '192.168.*' -or $ra -like '10.*') { $lan += ($ra + ':' + $c.RemotePort) } else { $oth++ }
    }
  } catch {}
  return @{ lo = $lo; lan = @($lan | Select-Object -Unique); oth = $oth; ok = $true }
}
function Get-ConGroupOf([uint32]$procId) {
  $gi = 0
  foreach ($g in $con.groups) { $gi++; foreach ($m in $g.members) { if ($m -match ('\(' + $procId + '\)$')) { return @{ idx = $gi; n = @($g.members).Count; owner = $g.owner; visible = $g.visible } } } }
  return $null
}
$stepPids = @([GptStutter]::StepPids); $stepThr = @([GptStutter]::StepThreads)
$stepInfo = @()
foreach ($sp in ($stepPids | Select-Object -First 4)) {
  $spPid = [uint32][GptStutter]::SeriesPid($sp.Series)
  $par = [uint32]0; $hasPar = [GptStutter]::PidParent.TryGetValue($spPid, [ref]$par)
  $parTxt = $(if ($hasPar) { $pn = ''; [void][GptStutter]::PidName.TryGetValue($par, [ref]$pn); $pn + ' #' + $par } else { '?' })
  $cg = Get-ConGroupOf $spPid; $peers = Get-Peers $spPid
  $gpuL = @([GptStutter]::PidLocksAll | Where-Object { $_.Series -like ('pgpu:*#' + $spPid + ':*') -and $_.Locked -and $_.Burst })
  $stepInfo += ,@{ pid = $spPid; lock = $sp; parent = $parTxt; con = $cg; peers = $peers; gpu = $gpuL }
}
if ($LockP -gt 0 -and $stepInfo.Count -gt 0) {
  $si = $stepInfo[0]
  W ('  [박자 만드는 프로그램] ' + [GptStutter]::PidLabel($si.pid) + '  ' + [GptStutter]::LockText($si.lock)) Yellow
  $more = @()
  if ($stepPids.Count -gt 1) { $more += ('같이 움직이는 트랙맨 프로그램: ' + (($stepPids | Select-Object -Skip 1 -First 4 | ForEach-Object { ([string]$_.Name -replace '#\d+$', '') + ' #' + [GptStutter]::SeriesPid($_.Series) }) -join ', ')) }
  $tOfPid = @($stepThr | Where-Object { [GptStutter]::SeriesPid($_.Series) -eq $si.pid })
  if ($tOfPid.Count -gt 0) {
    $t0 = $tOfPid[0]
    $more += ('그 안의 스레드 #' + [GptStutter]::ThreadTid($t0.Series) + $(if ($tOfPid.Count -eq 1) { ' 하나가' } else { ' 외 ' + ($tOfPid.Count - 1) + '개가' }) + ' 박자마다 CPU 코어 ' + ('{0:0.0}' -f (($t0.AmpPerSec + $t0.BasePerSec) / 1000.0)) + '개분을 씀')
  }
  if ($si.gpu.Count -gt 0) { $g0 = $si.gpu[0]; $more += ('그래픽(' + ($g0.Series -replace '^.*:', '') + ') 도 같은 박자로 몰아서 씀 · ' + [GptStutter]::LagText($g0.LagMs)) }
  foreach ($m in $more) { W ('     ' + $m) }
  $ctx = @()
  if ($si.con) { $ctx += ('콘솔 묶음' + $si.con.idx + '(프로그램 ' + $si.con.n + '개' + $(if (-not $si.con.visible) { ', 창 숨김' } else { '' }) + ')') }
  $ctx += ('부모 ' + $si.parent)
  if ($si.peers.ok) { $ctx += ('연결: 내부(127.0.0.1) ' + $si.peers.lo + '개' + $(if ($si.peers.lan.Count -gt 0) { ', ' + ($si.peers.lan -join ', ') } else { '' }) + $(if ($si.peers.oth -gt 0) { ', 외부 ' + $si.peers.oth + '개' } else { '' })) }
  W ('     ' + ($ctx -join ' · ')) DarkGray
} elseif ($LockP -gt 0 -and [GptStutter]::PidSer.Count -gt 0 -and [GptStutter]::Culprit -and [GptStutter]::Culprit.Name -eq 'ComponentManager') {
  W '  [박자 만드는 프로그램] ComponentManager 합계로는 잡히지만, 어느 하나(pid)로 좁혀지지 않았습니다 (여러 개가 나눠서 하는 듯).' DarkGray
}
# [v3] 기록(로그) 파일이 박자에 맞춰 몰아서 쓰이는지
$logBursts = @([GptStutter]::LogBursts)
$logActive = @([GptStutter]::LogFiles | Where-Object { $_.Lines -gt 0 }).Count
if ($logBursts.Count -gt 0) {
  $lb = $logBursts[0]
  W ('  [iO 기록 파일] ' + ('{0:0.00}' -f ($LockP / 1000)) + '초마다 몰아서 기록: ' + $lb.Name + ' (' + $lb.Hits + '/' + $lb.Cycles + '번 · ' + [GptStutter]::LagText($lb.LagMs) + ')' + $(if ($logBursts.Count -gt 1) { ' 외 ' + ($logBursts.Count - 1) + '개' } else { '' })) Green
} elseif ([GptStutter]::LogEnabled -and $IsWin) {
  W ('  [기록 파일] 측정 중 새로 쓰인 트랙맨 기록 파일 ' + $logActive + '개' + $(if ($LockP -gt 0 -and $logActive -gt 0) { ' · 박자에 맞춰 몰아 쓰는 것은 없음' } else { '' })) DarkGray
}
# [v3] TPS 화면 스레드가 멈춘 동안 무엇을 했는지
$uiTop = [string][GptStutter]::UiTopStall()
if ($uiTop) { W ('  [TPS 화면 스레드] 멈춘 동안: ' + $uiTop) }
# [v3] 네트워크 (iO 연결)
$nicRep = Get-NicReport $nicInfo $nic0 $nic1
foreach ($x in $nicRep.screen) { W $x[0] $x[1] }
W ''
# 화면 주사율: TPS 를 비추는 화면이 60Hz 미만이면 영상이 늘 뚝뚝 끊겨 보인다 (2.3초 박자 끊김과는 별개)
$hzList = @()
if ($IsWin) { try { foreach ($d in [GptStutter]::Displays()) { if ($d -match '\t연결' -and $d -match ' @(\d+)Hz') { $hzList += [int]$Matches[1] } } } catch {} }
if ($hzList.Count -gt 0) {
  $lowHz = @($hzList | Where-Object { $_ -gt 0 -and $_ -lt 50 })
  $hzTxt = ($hzList | ForEach-Object { [string]$_ + 'Hz' }) -join ', '
  if ($lowHz.Count -gt 0) { W ('  [화면 주사율] ' + $hzTxt + '  ← 60Hz 미만인 화면이 있습니다. 화면이 늘 뚝뚝 끊겨 보일 수 있어 60Hz 로 바꾸는 것을 권합니다.') Yellow }
  else { W ('  [화면 주사율] ' + $hzTxt + '  (정상)') }
}
# [v3] 그래픽: HAGS · 드라이버 · GPU 단계(P-state)
$hagsVal = $null; $gpuDrv = ''; $nvVer = ''
if ($IsWin) {
  try { $hagsVal = (Get-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\GraphicsDrivers' -Name HwSchMode -ErrorAction Stop).HwSchMode } catch {}
  try { $vc = @(Get-CimInstance Win32_VideoController -ErrorAction Stop | Where-Object { [string]$_.Name -match 'NVIDIA' } | Select-Object -First 1); if ($vc.Count -gt 0) { $gpuDrv = [string]$vc[0].DriverVersion; $nvVer = [GptStutter]::NvVersionFromWin($gpuDrv) } } catch {}
}
$hagsTxt = $(if ($hagsVal -eq 2) { 'HAGS 켜짐' } elseif ($hagsVal -eq 1) { 'HAGS 꺼짐' } elseif ($null -eq $hagsVal) { 'HAGS 설정값 없음' } else { 'HAGS=' + $hagsVal })
if ($IsWin) {
  $g = '  [그래픽] ' + $hagsTxt + $(if ($gpuDrv) { ' · 드라이버 ' + $gpuDrv + $(if ($nvVer) { ' (NVIDIA ' + $nvVer + ')' } else { '' }) } else { '' })
  $gc = $null
  if ([GptStutter]::NvT.Count -gt 0) {
    $g += ' · GPU 단계 P' + [GptStutter]::NvPMin + $(if ([GptStutter]::NvPMax -ne [GptStutter]::NvPMin) { '~P' + [GptStutter]::NvPMax } else { '' }) + ' · 클럭 ' + ('{0:0}' -f [GptStutter]::NvGrMin) + '~' + ('{0:0}' -f [GptStutter]::NvGrMax) + 'MHz'
    if ([GptStutter]::NvDrops -ge 2) { $g += '  ← 측정 중 절전 단계로 ' + [GptStutter]::NvDrops + '번 내려감 (NVIDIA 제어판 > 3D 설정 관리 > 전원 관리 모드 = 최대 성능 선호 를 시험해 볼 만함)'; $gc = 'Yellow' }
  } else { $g += ' · GPU 단계: ' + [GptStutter]::NvNote }
  W $g $gc
}
$maxLate = [math]::Round([GptStutter]::MaxLateMs)
W ('  PC 전체 멈칫(측정이 밀린 최대 시간): ' + $maxLate + 'ms' + $(if ($maxLate -ge 80) { '  ← PC 전체가 순간 멈춤 (드라이버·하드웨어 쪽 의심)' } else { '  (정상 - PC 전체가 멈추는 것은 아님)' }))
W ''
# 결론
$verdict = @()
try { $verdict = @([GptStutter]::Verdict()) } catch { $verdict = @('→ 결론을 만들지 못했습니다: ' + $_.Exception.Message) }
foreach ($v in $verdict) { W ('  ' + $v) Green }
if ($conOwner -and [GptStutter]::Culprit) {
  $cn = [GptStutter]::Culprit.Name
  if (@($conWho | Where-Object { $_ -eq $cn }).Count -gt 0) {
    W ('     콘솔 창(' + $conOwner + ')은 ' + $cn + ' 의 출력(로그) 창입니다' + $(if ($lockedNames.ContainsKey($conOwner)) { ' - 같은 박자로 함께 멈춥니다.' } else { '.' })) Green
  }
}

# ---------------- 파일용 상세 (화면에는 안 띄움) ----------------
$ci = [Globalization.CultureInfo]::InvariantCulture
L ''
L '================ 상세 (개발자용) ================'
L ('version=' + $DiagVersion + ' code=' + $code + ' label=' + $Label + ' mode=' + $mode + ' samples=' + $cnt + ' durationSec=' + $dur + ' fails=' + [GptStutter]::Fails + ' events=' + [GptStutter]::EvCount + ' remoteVnc=' + $remote + ' err=' + [GptStutter]::Error)
L ('foreground=' + $mainName + ' ' + $mainShare + '% tps=' + $tps + ' maxLateMs=' + $maxLate)
L ('lockPeriodMs=' + ([double][GptStutter]::LockPeriodMs).ToString('0.0', $ci) + ' source=' + [GptStutter]::LockSource + ' strength=' + ([double][GptStutter]::LockStrength).ToString('0.00', $ci) + ' cycles=' + [GptStutter]::LockCycles + ' anchor=' + [GptStutter]::AnchorWhat + ' (' + ([double][GptStutter]::AnchorMs).ToString('0', $ci) + 'ms) tpsDipRelaxed=' + [GptStutter]::TpsDipRelaxed + ' culprit=' + $(if ([GptStutter]::Culprit) { [GptStutter]::Culprit.Series } else { '' }) + ' lockErr=' + [GptStutter]::LockError)
L ''
L '[기준 박자 후보: 시계열 / 주기 / 규칙성 (* = 고른 묶음)]'
foreach ($s in [GptStutter]::PeriodCands) { L ('  ' + $s) }
L ''
L '[박자에 접어 본 결과: LOCK=맞물림, TPS=TPS 화면 CPU 꺼짐(TPS*=미리 정한 질문이라 기준 완화), lag=TPS 멈춤 시작 기준 ms]'
foreach ($s in [GptStutter]::LockTable(40)) { L ('  ' + $s) }
L ''
L '[TPS 화면 응답 검사 (WM_NULL 왕복, 0.025초 간격, 1회 최대 1초)]'
L ('  대상: ' + [GptStutter]::ProbeWin + ' / 대상 바뀜 ' + [GptStutter]::ProbeTargets + '번 / 메모: ' + [GptStutter]::ProbeNote)
if ([GptStutter]::ProbeN -gt 0) {
  L ('  검사 ' + [GptStutter]::ProbeN + '번 · 중앙값 ' + ([double][GptStutter]::ProbeMedian).ToString('0.###', $ci) + 'ms · 상위1% ' + ([double][GptStutter]::ProbeP99).ToString('0.#', $ci) + 'ms · 최대 ' + ([double][GptStutter]::ProbeMax).ToString('0', $ci) + 'ms · 100ms 넘음 ' + [GptStutter]::ProbeOver100 + '번(' + [GptStutter]::ProbeEpisodes + '덩어리) · 1분당 멈춘 시간 ' + ([double][GptStutter]::ProbeStallMsPerMin).ToString('0', $ci) + 'ms · 1초 넘김 ' + [GptStutter]::ProbeTimeouts + ' · 응답없음 ' + [GptStutter]::ProbeHung + ' · 기타 실패 ' + [GptStutter]::ProbeErrors)
}
L ''
L '[GPU 엔진 사용률 (PDH GPU Engine, 원시값 차이)]'
L ('  메모: ' + [GptStutter]::GpuNote + ' / 읽기 ' + [GptStutter]::GpuReads + '번 · 간격 ' + [GptStutter]::GpuIntervalMs + 'ms · 첫 읽기 ' + ([double][GptStutter]::GpuFirstMs).ToString('0', $ci) + 'ms · 평균 비용 ' + ([double][GptStutter]::GpuCostAvgMs).ToString('0.0', $ci) + 'ms · 최대 ' + ([double][GptStutter]::GpuCostMaxMs).ToString('0', $ci) + 'ms · 항목 ' + [GptStutter]::GpuInstances)
for ($j = 0; $j -lt [GptStutter]::SeriesNames.Count; $j++) {
  $sn = [GptStutter]::SeriesNames[$j]; if (-not $sn.StartsWith('gpu:')) { continue }
  $d = [GptStutter]::SeriesData[$j]; $sum = 0.0; $mx = 0.0; foreach ($v in $d) { $sum += $v; if ($v -gt $mx) { $mx = $v } }
  L ('  ' + $sn + "`t평균 " + ($sum / [math]::Max(1, $d.Length)).ToString('0.0', $ci) + "%`t최대 " + $mx.ToString('0', $ci) + '%')
}
L ''
L '[주기적 동작 전체 (0.4~6초)]'
foreach ($x in $found) { L ('  ' + $x.Kind + "`t" + $x.Name + "`tperiod=" + ('{0:0.000}' -f $x.PeriodSec) + "`tstrength=" + ('{0:0.00}' -f $x.Strength) + "`tperCycle=" + ('{0:0.##}' -f $x.PerCycle) + "`ttotal=" + ('{0:0.#}' -f $x.Total)) }
L ''
L '[프로그램별 합계: 이름 / CPU ms / 입출력 횟수 / 새로 실행된 횟수]'
$sumList = @()
try { $sumList = @([GptStutter]::Summary()) } catch {}
foreach ($s in ($sumList | Select-Object -First 60)) { L ('  ' + $s) }
L ''
L '[프로그램 정보: 이름 / 회사 / 설명 / 버전 / 트랙맨계열]'
try {
  $want = @{}
  foreach ($s in ($sumList | Select-Object -First 40)) { $want[($s -split "`t")[0]] = 1 }
  foreach ($x in $found) { $want[([string]$x.Name -split ' / ')[0]] = 1 }
  foreach ($l in [GptStutter]::LockAll) { $want[$l.Name] = 1 }
  foreach ($n in ($want.Keys | Sort-Object)) {
    if (-not $n -or $n -match '^\(') { continue }
    $co = ''; $de = ''; $ve = ''
    [void][GptStutter]::Company.TryGetValue($n, [ref]$co); [void][GptStutter]::Descr.TryGetValue($n, [ref]$de); [void][GptStutter]::Version.TryGetValue($n, [ref]$ve)
    if (-not [GptStutter]::ImagePath.ContainsKey($n) -and -not $co) { continue }
    L ('  ' + $n + "`t" + $co + "`t" + $de + "`t" + $ve + "`t" + $(if ([GptStutter]::IsFamily($n)) { 'TM' } else { '' }))
  }
} catch {}
L ''
L '[프로그램 관계: 트랙맨 계열·콘솔/터미널·셸 (이름 / pid / 부모 / 측정 중 CPU / 자식 수)]  (명령줄은 읽지 않음)'
try { foreach ($t in [GptStutter]::ProcTree()) { L ('  ' + $t) } } catch {}
L ''
L ('[콘솔 묶음: 같은 콘솔에 붙은 프로그램 / 콘솔 창 주인]  메모: ' + $con.note)
$gi = 0
foreach ($g in $con.groups) { $gi++; L ('  묶음' + $gi + ': 창주인=' + $g.owner + '(' + $g.ownerPid + ') 창종류=' + $g.cls + ' 보임=' + $g.visible + ' 붙은프로그램=' + ($g.members -join ', ')) }
L ''
L '[PC]'
try { $os = Get-CimInstance Win32_OperatingSystem -ErrorAction Stop; L ('  OS: ' + $os.Caption + ' ' + $os.BuildNumber + ' / 켜진 지 ' + [math]::Round(((Get-Date) - $os.LastBootUpTime).TotalHours, 1) + '시간 / RAM ' + [math]::Round($os.TotalVisibleMemorySize / 1MB, 1) + 'GB (여유 ' + [math]::Round($os.FreePhysicalMemory / 1MB, 1) + 'GB)') } catch {}
try { foreach ($c in @(Get-CimInstance Win32_Processor -ErrorAction Stop)) { L ('  CPU: ' + $c.Name + ' / 코어 ' + $c.NumberOfCores + ' / 논리 ' + $c.NumberOfLogicalProcessors) } } catch {}
try { foreach ($g in @(Get-CimInstance Win32_VideoController -ErrorAction Stop)) { L ('  GPU: ' + $g.Name + ' / 드라이버 ' + $g.DriverVersion + ' / ' + $g.CurrentHorizontalResolution + 'x' + $g.CurrentVerticalResolution + ' @' + $g.CurrentRefreshRate + 'Hz') } } catch {}
try { Add-Type -AssemblyName System.Windows.Forms -ErrorAction Stop; foreach ($sc in [System.Windows.Forms.Screen]::AllScreens) { L ('  화면: ' + $sc.Bounds.Width + 'x' + $sc.Bounds.Height + ' @' + $sc.Bounds.X + ',' + $sc.Bounds.Y + $(if ($sc.Primary) { ' (주)' } else { '' })) } } catch {}
try { $pp = (& powercfg /getactivescheme 2>$null | Out-String).Trim(); if ($pp) { L ('  전원: ' + $pp) } } catch {}
L ''
L '[화면별 실제 설정: 장치 / 그래픽카드 / 상태 / 해상도·주사율·위치 / 모니터]'
if ($IsWin) { try { foreach ($d in [GptStutter]::Displays()) { L ('  ' + $d) } } catch {} }
L ''
L '[그래픽·터미널 설정 (읽기만)]'
if ($IsWin) {
  try {
    $hw = $null; try { $hw = (Get-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\GraphicsDrivers' -Name HwSchMode -ErrorAction Stop).HwSchMode } catch {}
    L ('  하드웨어 가속 GPU 예약(HAGS, HwSchMode): ' + $(if ($hw -eq 2) { '2 = 켜짐' } elseif ($hw -eq 1) { '1 = 꺼짐' } elseif ($null -eq $hw) { '설정값 없음(윈도우 기본)' } else { [string]$hw }))
  } catch {}
  try {
    $mpo = $null; try { $mpo = (Get-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows\Dwm' -Name OverlayTestMode -ErrorAction Stop).OverlayTestMode } catch {}
    L ('  다중 평면 오버레이(MPO, OverlayTestMode): ' + $(if ($mpo -eq 5) { '5 = MPO 끔' } elseif ($null -eq $mpo) { '설정값 없음(윈도우 기본 = 켬)' } else { [string]$mpo }))
  } catch {}
  try {
    $dc = $null; $dt = $null
    try { $k = Get-ItemProperty -Path 'HKCU:\Console\%%Startup' -ErrorAction Stop; $dc = [string]$k.DelegationConsole; $dt = [string]$k.DelegationTerminal } catch {}
    $termName = @{ '{00000000-0000-0000-0000-000000000000}' = '윈도우가 알아서 선택'; '{B23D10C0-E52E-411E-9D5B-C09FDF709C7D}' = '옛 콘솔 창(conhost)'; '{2EACA947-7F5F-4CFA-BA87-8F7FBEEFBE69}' = '윈도우 터미널'; '{E12CFF52-A866-4C77-9A90-F570A7AA2C6B}' = '윈도우 터미널'; '{06EC847C-C0A5-46B8-92CB-7C92F6E35CD5}' = '윈도우 터미널 미리보기'; '{86633F1F-6454-40EC-89CE-DA4EBA977EE2}' = '윈도우 터미널 미리보기' }
    $dn = $(if (-not $dc) { '설정값 없음(윈도우 기본)' } elseif ($termName.ContainsKey($dc.ToUpper())) { $termName[$dc.ToUpper()] } else { '기타' })
    L ('  기본 터미널(HKCU\Console\%%Startup): DelegationConsole=' + $dc + ' DelegationTerminal=' + $dt + ' → ' + $dn)
  } catch {}
}
L ''
L '[트랙맨 프로그램·네트워크 연결 (127.0.0.1 은 받는 쪽 프로그램 이름도)]'
try {
  $listen = @{}
  try { foreach ($c in @(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue)) { $ln = ''; [void][GptStutter]::PidName.TryGetValue([uint32]$c.OwningProcess, [ref]$ln); $listen[[int]$c.LocalPort] = $ln } } catch {}
  foreach ($p in @(Get-Process -ErrorAction SilentlyContinue | Where-Object { [GptStutter]::IsFamily($_.ProcessName) })) {
    $ve = ''; $pa = ''
    try { $ve = [string]$p.MainModule.FileVersionInfo.FileVersion; $pa = [string]$p.MainModule.FileName } catch {}
    if (-not $pa) { [void][GptStutter]::ImagePath.TryGetValue($p.ProcessName, [ref]$pa) }
    $th = ''; try { $th = $p.Threads.Count } catch {}
    L ('  ' + $p.ProcessName + ' pid=' + $p.Id + ' 버전=' + $ve + ' 경로=' + $pa + ' 스레드=' + $th)
    try {
      foreach ($c in @(Get-NetTCPConnection -OwningProcess $p.Id -State Established -ErrorAction SilentlyContinue)) {
        $to = ''; if ($c.RemoteAddress -eq '127.0.0.1' -and $listen.ContainsKey([int]$c.RemotePort)) { $to = ' (받는 쪽: ' + $listen[[int]$c.RemotePort] + ')' }
        L ('     TCP → ' + $c.RemoteAddress + ':' + $c.RemotePort + $to)
      }
    } catch {}
  }
} catch {}
L ''
L ('[v3 박자 만드는 트랙맨 프로그램(pid): 기준=' + [GptStutter]::StepRefWhat + ' (' + ([double][GptStutter]::StepRefMs).ToString('0', $ci) + 'ms), lag=TPS 멈춤 시작 기준]  pidErr=' + [GptStutter]::PidError)
if ($stepInfo.Count -eq 0) { L '  (없음)' }
foreach ($si in $stepInfo) {
  $l0 = $si.lock
  L ('  ' + [GptStutter]::PidLabel($si.pid) + "`t" + [GptStutter]::LockText($l0) + "`tamp=" + $l0.AmpPerSec.ToString('0', $ci) + '/s base=' + $l0.BasePerSec.ToString('0', $ci) + '/s width=' + $l0.WidthMs.ToString('0', $ci) + 'ms onset=' + $l0.OnsetMs.ToString('0', $ci) + ' z=' + $l0.Z.ToString('0.0', $ci) + ' corr=' + $l0.Corr.ToString('0.00', $ci))
  L ('     부모=' + $si.parent + ' · 콘솔묶음=' + $(if ($si.con) { [string]$si.con.idx + ' (프로그램 ' + $si.con.n + '개, 창주인 ' + $si.con.owner + ', 보임=' + $si.con.visible + ')' } else { '?' }) + ' · TCP 내부=' + $si.peers.lo + ' 사설망=' + ($si.peers.lan -join ',') + ' 외부=' + $si.peers.oth)
  foreach ($gl in $si.gpu) { L ('     GPU ' + $gl.Series + "`t" + [GptStutter]::LockText($gl)) }
}
L ('[v3 그 안의 스레드 (박자에 맞물린 것)]  스레드 기록 ' + [GptStutter]::Thr.Count + '개 · 표본 ' + [GptStutter]::ThrN + '개 · 메모: ' + [GptStutter]::ThreadNote)
foreach ($t0 in $stepThr) { L ('  ' + $t0.Series + "`t" + [GptStutter]::LockText($t0) + "`tamp=" + $t0.AmpPerSec.ToString('0', $ci) + '/s base=' + $t0.BasePerSec.ToString('0', $ci) + '/s') }
L ''
L '[v3 트랙맨 프로그램별(pid): 이름 / pid / 부모 / CPU / 입출력 / 스레드 / 핸들 / 전용메모리 / 박자 접기(fold)]'
foreach ($t0 in [GptStutter]::PidTable(200)) { L ('  ' + $t0) }
$pg = @([GptStutter]::PidLocksAll | Where-Object { $_.Series -like 'pgpu:*' } | Sort-Object -Property Score -Descending | Select-Object -First 30)
if ($pg.Count -gt 0) {
  L '[v3 트랙맨 프로그램별(pid) GPU 엔진 (3D·Compute·Cuda·VideoDecode·Copy) 박자 접기]'
  foreach ($x in $pg) { L ('  ' + $(if ($x.Locked) { 'LOCK ' } else { '  -  ' }) + $x.Series + "`tamp=" + $x.AmpPerSec.ToString('0.#', $ci) + '% base=' + $x.BasePerSec.ToString('0.#', $ci) + '% width=' + $x.WidthMs.ToString('0', $ci) + 'ms lag=' + $x.LagMs.ToString('0', $ci) + 'ms cons=' + $x.Hits + '/' + $x.Cycles) }
}
L ''
L ('[v3 TPS 화면 스레드 상태 (스레드 ' + [GptStutter]::UiTidText() + ')]  메모: ' + [GptStutter]::UiNote)
foreach ($t0 in [GptStutter]::UiSummary) { L ('  ' + $t0) }
L ''
L ('[v3 기록(로그) 파일: 측정 중 새로 붙은 줄만]  메모: ' + [GptStutter]::LogNote + ' · 읽은 양 ' + ([double][GptStutter]::LogBytesTotal / 1KB).ToString('0', $ci) + 'KB · 확인 ' + [GptStutter]::LogPollN + '번(평균 ' + ([double][GptStutter]::LogPollCostMs).ToString('0.0', $ci) + 'ms)')
L ('  찾은 곳: ' + ((@([GptStutter]::LogRoots) | ForEach-Object { [GptStutter]::Redact([string]$_) }) -join ' ; '))   # 윈도우 사용자 이름은 가림
foreach ($t0 in [GptStutter]::LogTable()) { L ('  ' + $t0) }
foreach ($x in @([GptStutter]::LockAll | Where-Object { $_.Kind -eq 'log' } | Sort-Object -Property Score -Descending | Select-Object -First 15)) {
  L ('  ' + $(if ($x.Locked) { 'LOCK ' } else { '  -  ' }) + $x.Series + "`t" + $(if ($x.Burst) { 'burst' } else { 'dip' }) + ' amp=' + $x.AmpPerSec.ToString('0.#', $ci) + '줄/s base=' + $x.BasePerSec.ToString('0.#', $ci) + '줄/s width=' + $x.WidthMs.ToString('0', $ci) + 'ms lag=' + $x.LagMs.ToString('0', $ci) + 'ms cons=' + $x.Hits + '/' + $x.Cycles)
}
L '[v3 기록 줄 표본: 박자 순간 ±0.3초 안, 이름·연락처·주소·긴 숫자 등은 가림, 160자까지]'
if (@([GptStutter]::LogSamples).Count -eq 0) { L '  (없음)' }
foreach ($t0 in [GptStutter]::LogSamples) { L ('  ' + $t0) }
L ''
L '[v3 네트워크(랜카드): 이름 / 설명 / 상태 / 속도 / IPv4 망(사설망만) / iO 연결 / 절전 끄기 허용 / 측정 중 변화]'
foreach ($t0 in $nicRep.file) { L $t0 }
L ''
L ('[v3 GPU 단계·클럭 (nvidia-smi, 0.5초마다)]  메모: ' + [GptStutter]::NvNote + ' · 경로 ' + [GptStutter]::NvPath + ' · ' + $hagsTxt + ' · 드라이버 ' + $gpuDrv + ' (NVIDIA ' + $nvVer + ')')
if ([GptStutter]::NvT.Count -gt 0) { L ('  읽음 ' + [GptStutter]::NvT.Count + '번 · P' + [GptStutter]::NvPMin + '~P' + [GptStutter]::NvPMax + ' · 단계 바뀜 ' + [GptStutter]::NvChanges + '번(절전 쪽 ' + [GptStutter]::NvDrops + '번) · 그래픽 클럭 ' + ([double][GptStutter]::NvGrMin).ToString('0', $ci) + '~' + ([double][GptStutter]::NvGrMax).ToString('0', $ci) + 'MHz (중앙 ' + ([double][GptStutter]::NvGrMed).ToString('0', $ci) + ')') }
foreach ($x in @([GptStutter]::LockAll | Where-Object { $_.Kind -eq 'nv' })) { L ('  ' + $x.Series + "`t" + $(if ($x.Burst) { 'burst' } else { 'dip' }) + ' amp=' + $x.AmpPerSec.ToString('0.#', $ci) + ' base=' + $x.BasePerSec.ToString('0.#', $ci) + ' lag=' + $x.LagMs.ToString('0', $ci) + 'ms cons=' + $x.Hits + '/' + $x.Cycles + $(if ($x.Locked) { ' LOCK' } else { '' })) }
L ''
L '[떠 있는 창: 프로그램 / 창 종류 / 항상위 / 투명겹침 / 위치·크기]  (제목은 읽지 않음)'
$wins = @()
try { $wins = @([GptStutter]::Windows()) } catch {}
foreach ($w0 in $wins) { L ('  ' + $w0) }

# ---------------- 실험 (직접 고른 경우만): 바꿈 → 40초 → 되돌림 → 20초 ----------------
$outRoot = Get-OutRoot
$outDir = Join-Path $outRoot ('stutter-' + $stamp + $(if ($Experiment) { '-exp-' + $Experiment } else { '' }))
$expDone = $false
if ($Experiment) {
  $restorePath = Join-Path $outRoot $restoreName
  try { New-Item -ItemType Directory -Path $outDir -Force | Out-Null; [GptStutter]::WriteCsv($outDir) } catch {}   # 기준 측정 원자료 (다음 측정이 덮어쓰기 전에)
  $expDone = $true
  W ''
  W (' ================= 실험: ' + $Experiment + ' =================') Magenta
  $pref = $(if ($LockP -gt 0) { $LockP } else { 2250.0 })
  $segA = [GptStutter]::SegStats('기준(바꾸기 전)', 0, [GptStutter]::DurationMs, $pref)
  $targets = @()
  # 실험 이름이 말하는 프로그램만: tps_* = TrackMan.Gui.Shell, cm_* = 박자를 만드는 ComponentManager (다른 iO 프로그램은 건드리지 않음)
  if ($Experiment -like 'tps_*') { $targets = @(Get-Process -Name 'TrackMan.Gui.Shell' -ErrorAction SilentlyContinue | ForEach-Object { [int]$_.Id } | Select-Object -Unique) }
  else { $targets = @([GptStutter]::StepPids | Where-Object { ([string]$_.Name -replace '#\d+$', '') -eq 'ComponentManager' } | Select-Object -First 4 | ForEach-Object { [int][GptStutter]::SeriesPid($_.Series) }) }
  if ($targets.Count -eq 0) {
    W $(if ($Experiment -like 'cm_*') { '  기준 측정에서 박자를 만드는 ComponentManager 가 잡히지 않아 실험하지 않았습니다 (끊김이 없는 상태일 수 있음). 아무것도 바꾸지 않았습니다.' } else { '  TPS 화면 프로그램(TrackMan.Gui.Shell)이 켜져 있지 않아 실험하지 않았습니다. 아무것도 바꾸지 않았습니다.' }) Yellow
  } else {
    $perr = [GptStutter]::ExpPlan($Experiment, [int[]]$targets)
    if ($perr) { W ('  실험하지 않았습니다: ' + $perr + ' (아무것도 바꾸지 않았습니다)') Yellow }
    else {
      $items = @()
      foreach ($it in [GptStutter]::ExpItems) { if ($it.Err) { continue }; $items += New-Object PSObject -Property ([ordered]@{ pid = $it.Pid; name = $it.Name; startTicks = [string]$it.StartTicks; what = $it.What; orig = $it.Orig; new = $it.New }) }
      $saveOk = $false
      try { (New-Object PSObject -Property ([ordered]@{ experiment = $Experiment; savedAt = (Get-Date).ToString('s'); items = $items }) | ConvertTo-Json -Depth 4) | Set-Content -Path $restorePath -Encoding UTF8 -ErrorAction Stop; $saveOk = $true } catch {}
      if (-not $saveOk) { W '  원래 값을 저장할 수 없어 실험하지 않았습니다. (아무것도 바꾸지 않았습니다)' Yellow }
      else {
        W ('  바꾸는 것: ' + (($items | ForEach-Object { $_.name + ' #' + $_.pid + ' ' + $(if ($_.what -eq 'priority') { '우선순위 ' } else { 'CPU 배정 ' }) + $_.orig + ' → ' + $_.new }) -join ' / '))
        L ('  원래 값 저장: ' + [GptStutter]::Redact([string]$restorePath))
        $segB = $null; $segC = $null; $revErr = ''; $aerr = ''
        try {
          $aerr = [GptStutter]::ExpApply()
          if ($aerr) { W ('  일부는 못 바꿈: ' + $aerr) Yellow }
          Write-Host '  바꿨습니다 → 40초 측정 중 ... (PC 를 만지지 마세요)'
          [GptStutter]::ConsoleWindow(6, $false)
          try { [GptStutter]::Run(40, 25) } catch { $runErr = ($runErr + ' / 실험 측정: ' + $_.Exception.Message) }
        }
        finally {
          $revErr = [GptStutter]::ExpRevert()     # 무슨 일이 있어도 바로 되돌린다
        }
        try { [void][GptStutter]::Analyze(); $segB = [GptStutter]::SegStats('바꾼 뒤', 2000, [GptStutter]::DurationMs, $pref); New-Item -ItemType Directory -Path (Join-Path $outDir 'exp-changed') -Force | Out-Null; [GptStutter]::WriteCsv((Join-Path $outDir 'exp-changed')) } catch {}
        try { [GptStutter]::Run(20, 25) } catch {}
        try { [void][GptStutter]::Analyze(); $segC = [GptStutter]::SegStats('되돌린 뒤', 2000, [GptStutter]::DurationMs, $pref); New-Item -ItemType Directory -Path (Join-Path $outDir 'exp-reverted') -Force | Out-Null; [GptStutter]::WriteCsv((Join-Path $outDir 'exp-reverted')) } catch {}
        if (-not [GptStutter]::ExpAllReverted()) { $revErr = ($revErr + ' ' + [GptStutter]::ExpRevert()).Trim() }
        [GptStutter]::ConsoleWindow(9, $true)
        try { [Console]::Beep(880, 180); [Console]::Beep(1175, 280) } catch {}
        if ($segB) {
          foreach ($v in [GptStutter]::AbVerdict($Experiment, $segA, $segB, $segC)) { W ('  ' + $v) Green }
        } else { W '  바꾼 뒤 측정이 실패해 비교하지 못했습니다.' Yellow }
        L '  [구간: 이름 / 시간 / TPS 응답 검사 / ComponentManager 박자 일 / TPS CPU]'
        foreach ($sg in @($segA, $segB, $segC)) { if ($sg) { L ('  ' + [GptStutter]::SegLine($sg)) } }
        foreach ($it in [GptStutter]::ExpItems) { L ('  항목: ' + $it.Name + ' #' + $it.Pid + ' ' + $it.What + ' ' + $it.Orig + ' -> ' + $it.New + ' 바꿈=' + $it.Applied + ' 되돌림=' + $it.Reverted + ' 오류=' + $it.Err) }
        if ([GptStutter]::ExpAllReverted()) {
          try { Remove-Item $restorePath -Force -ErrorAction Stop } catch {}
          W '  원래대로 되돌렸습니다. (확인 완료)' Green
        } else {
          W ('  ! 일부를 되돌리지 못했습니다: ' + $revErr) Red
          Write-ManualRevert
        }
      }
    }
  }
}

# ---------------- 저장 ----------------
$zip = $outDir + '.zip'
$saved = $false
try {
  New-Item -ItemType Directory -Path $outDir -Force | Out-Null
  [System.IO.File]::WriteAllLines((Join-Path $outDir 'result.txt'), $lines, (New-Object System.Text.UTF8Encoding($true)))
  [System.IO.File]::WriteAllLines((Join-Path $outDir 'windows.txt'), [string[]]$wins, (New-Object System.Text.UTF8Encoding($true)))
  if (-not $expDone) { [GptStutter]::WriteCsv($outDir) }
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  if (Test-Path $zip) { Remove-Item $zip -Force }
  [System.IO.Compression.ZipFile]::CreateFromDirectory($outDir, $zip)
  $saved = $true
} catch { Write-Host ('  ! 결과 파일 저장 실패: ' + $_.Exception.Message) -ForegroundColor Red }

# ---------------- 개발자에게 전송 (우리 저장소. 프로그램 이름·수치만 들어 있음) ----------------
$uploaded = $false; $upNote = ''
$cfgPath = 'C:\golfpt-sync\config.json'
if ($saved -and -not $NoUpload) {
  if (Test-Path $cfgPath) {
    try {
      $cfg = Get-Content $cfgPath -Raw -Encoding UTF8 | ConvertFrom-Json
      $u = [string]$cfg.R2_WORKER_URL; $k = [string]$cfg.R2_API_KEY
      if ($u -match '^https://' -and $k -and $k.Length -ge 8) {
        try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch {}
        $bay = ([string]$cfg.defaultBay -replace '[^A-Za-z0-9_-]', ''); if (-not $bay) { $bay = 'pc' }
        $key = 'diag/stutter-' + $bay + '-' + $code + $(if ($Label) { '-' + $Label } else { '' }) + '.zip'
        $h = @{ 'X-API-Key' = $k }
        if ($cfg.AGENT_TOKEN) { $h['X-Staff-Token'] = [string]$cfg.AGENT_TOKEN }
        $r = Invoke-WebRequest -Method Put -Uri ($u.TrimEnd('/') + '/' + [uri]::EscapeDataString($key)) -InFile $zip -ContentType 'application/zip' -Headers $h -UseBasicParsing -TimeoutSec 90
        if ([int]$r.StatusCode -eq 200) { $uploaded = $true } else { $upNote = '응답 ' + $r.StatusCode }
      } else { $upNote = '설정 파일에 저장소 주소·열쇠가 없음' }
    } catch { $upNote = $_.Exception.Message }
  } else { $upNote = '에이전트 설정 파일 없음' }
}
Write-Host ''
if ($saved) { Write-Host ('  결과 파일: ' + $zip) -ForegroundColor $(if ($uploaded) { 'DarkGray' } else { 'White' }) }
if ($uploaded) { Write-Host ('  개발자에게 전송 완료. 결과 코드: ' + $code) -ForegroundColor Green }
elseif (-not $NoUpload) {
  if (-not (Test-Path $cfgPath) -and $saved) {
    # 자동 전송 설정이 없는 PC: 열쇠를 스크립트에 넣지 않는다. 파일 위치만 알려 준다.
    Write-Host '  이 PC 는 자동 전송 설정이 없습니다. 위 결과 파일(.zip)을 이렇게 보내 주세요:' -ForegroundColor Yellow
    Write-Host '   ① USB 에 복사해서 전달하거나  ② 이 PC 의 브라우저로 Claude 앱을 열어 대화창에 이 파일을 첨부' -ForegroundColor Yellow
    $clip = $false; if ($IsWin) { try { Set-Clipboard -Value (Split-Path $zip -Parent) -ErrorAction Stop; $clip = $true } catch {} }
    if ($clip) { Write-Host ('   (폴더 위치를 복사해 두었습니다 - 파일 탐색기 주소창에 붙여넣기(Ctrl+V) 하면 ' + (Split-Path $zip -Leaf) + ' 가 있는 폴더가 열립니다)') -ForegroundColor DarkGray }
  } else { Write-Host ('  개발자에게 자동 전송은 못 했습니다 (' + $upNote + '). 위 결과 파일을 USB 나 Claude 앱으로 보내거나, 이 화면을 폰으로 찍어 보내 주세요.') -ForegroundColor Yellow }
}
Write-Host '  이 화면을 폰으로 찍어 보내 주시면 바로 봅니다.' -ForegroundColor Cyan
Write-Host ''
if (-not $NoWait) { [void](Read-Host '  엔터를 누르면 창이 닫힙니다') }
