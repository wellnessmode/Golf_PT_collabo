# ============================================================
#  Golf PT - 타석 PC 진단 v2: 트랙맨(TPS) 스윙 영상이 "띡띡" 주기적으로 끊기는 원인 찾기
#
#  영상을 재서 확인한 증상: 약 2.3초마다 0.2~0.3초씩 TPS 화면 전체가 멈췄다가 건너뜀 (배속과 무관).
#  1차 측정(3번 타석) 결과: 트랙맨 iO 의 ComponentManager 가 2.24초마다 0.25초 몰아서 일하고,
#  같은 순간 콘솔 창(OpenConsole)이 멈추고 TPS 화면 프로그램의 CPU 가 꺼짐.
#  v2 는 이것을 "증명"하도록 측정을 늘렸다:
#     [1] 프로그램별 CPU·입출력 (0.025초 간격)          [2] TPS 화면 응답 검사 (0.025초마다 WM_NULL 왕복 시간 = 화면 멈춤 직접 측정)
#     [3] GPU 엔진 사용률 (0.1초 간격, 가능할 때만)      [4] 1.5~3.5초 기준 박자를 찾아 모든 프로그램을 그 박자로 접어 봄(앞/뒤 시차)
#     [5] 콘솔 창에 어느 프로그램이 붙어 있는지          [6] 프로그램 관계(부모), 화면별 주사율, 그래픽 예약(HAGS), 기본 터미널 설정
#
#  사용법 - 타석 PC 의 PowerShell 에 아래 두 줄을 붙여넣기 (관리자 아니어도 됨):
#    iwr https://raw.githubusercontent.com/wellnessmode/Golf_PT_collabo/main/agent/stutter-diag.ps1 -OutFile "$env:TEMP\stutter-diag.ps1"
#    powershell -NoProfile -ExecutionPolicy Bypass -File "$env:TEMP\stutter-diag.ps1"
#  순서: ① TPS 에서 스윙 영상을 0.25배속으로 재생(끊기는 그 상태) ② 위 두 줄 실행 ③ 10초 안에 TPS 화면 클릭
#        ④ 60초 동안 PC 를 만지지 않기 ⑤ "삐빅" 소리 후 결과 화면 확인
#  옵션: -Seconds 60(측정 시간)  -Label 이름(비교 측정 때 구분용)  -NoUpload(개발자에게 안 보냄)
#        -NoProbe(TPS 응답 검사 끔)  -NoGpu(GPU 측정 끔)  -NoConsoleCheck(콘솔 소속 검사 끔)
#
#  결과: C:\golfpt-sync\diag\stutter-날짜-시각\ (result.txt, series.csv, events.csv, probe.csv, windows.txt) + 같은 이름 .zip
#        C:\golfpt-sync\config.json 이 있으면 .zip 을 우리 저장소(diag/)로 보내 개발자가 바로 분석한다.
#  읽기만 합니다 - 아무 프로그램도 끄거나 바꾸지 않습니다. 기록하는 것: 프로그램 이름·경로·회사·부모 프로그램, CPU/입출력/GPU 수치,
#        창 종류(클래스)·위치, TPS 창 응답 시간, 화면 해상도·주사율, 그래픽·터미널 설정값.
#  읽지 않는 것: 화면 내용, 창 제목, 프로그램 명령줄, 회원 정보, 키보드·마우스 입력.
# ============================================================
param([int]$Seconds = 60, [int]$Delay = 10, [string]$Label = '', [switch]$NoUpload, [switch]$NoWait, [switch]$NoProbe, [switch]$NoGpu, [switch]$NoConsoleCheck)
$ErrorActionPreference = 'Continue'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
if ($Seconds -lt 20) { $Seconds = 20 }
if ($Seconds -gt 300) { $Seconds = 300 }
if ($Delay -lt 0) { $Delay = 0 }
$Label = ([string]$Label -replace '[^A-Za-z0-9_-]', '')
if ($Label.Length -gt 20) { $Label = $Label.Substring(0, 20) }
$IsWin = ($env:OS -eq 'Windows_NT')
$DiagVersion = 'v2'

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

// Golf PT - 끊김 진단 수집기 v2. 읽기만 한다: 프로세스별 CPU·입출력 누적값, 창 이벤트(종류·프로그램·창 클래스),
// TPS 창의 응답 시간(WM_NULL 왕복), GPU 엔진 사용률, 프로그램 경로·회사·부모 프로세스, 화면 설정만 기록.
// 화면 내용·창 제목·명령줄·키보드·마우스 입력은 읽지 않는다. (C# 5 문법만 사용 - Windows PowerShell 5.1 의 Add-Type 호환)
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

  class PState { public int ni; public uint pid; public double cyc, cpu, io, tot; }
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
    stop = false; sw = Stopwatch.StartNew();
    Thread h = new Thread(Hooker); h.IsBackground = true; h.Start();
    Thread pr = null, gp = null;
    if (ProbeEnabled) { pr = new Thread(Prober); pr.IsBackground = true; pr.Start(); } else ProbeNote = "끔";
    if (GpuEnabled) { gp = new Thread(GpuSampler); gp.IsBackground = true; gp.Priority = ThreadPriority.BelowNormal; gp.Start(); } else GpuNote = "끔";
    bool tb = false;
    try { timeBeginPeriod(1); tb = true; } catch { }
    Thread s = new Thread(delegate() { try { Sampler(seconds * 1000.0); } catch (Exception e) { Error = e.GetType().Name + ": " + e.Message; } });
    s.IsBackground = true; s.Start(); s.Join();
    stop = true; h.Join(1500);
    if (pr != null) pr.Join(1500);     // 응답 검사는 한 번에 최대 1초까지만 기다리므로 1.5초 안에 끝난다
    if (gp != null) gp.Join(1500);
    if (tb) { try { timeEndPeriod(1); } catch { } }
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
        }
        double d;
        d = cyc - ps.cyc; if (d > 0) Cyc[ps.ni][i] += d; ps.cyc = cyc;
        d = cpu - ps.cpu; if (d > 0) { Cpu[ps.ni][i] += d; ps.tot += d; } ps.cpu = cpu;
        d = io - ps.io; if (d > 0) Io[ps.ni][i] += d; ps.io = io;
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
    f.Sort(delegate(GptFinding a, GptFinding b) { return b.Strength.CompareTo(a.Strength); });
    try { LockAnalyze(); } catch (Exception e) { LockError = e.GetType().Name + ": " + e.Message; }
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
    if (k == "sys" || k == "win" || k == "start") return 0;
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
      if (pick.Locked && k != "sys" && p != SelfTag) Locks.Add(pick);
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
    double perSec = (l.Kind == "cpu" || l.Kind == "io" || l.Kind == "sys") ? 1000.0 / GridDt : 1.0;
    if (l.Series == "sys:late") perSec = 1000.0 / GridDt;
    l.AmpPerSec *= perSec; l.BasePerSec *= perSec;
    double minAbs = l.Kind == "cpu" ? 10 : l.Kind == "io" ? 20 : l.Kind == "gpu" ? 2 : l.Kind == "probe" ? 30 : 10;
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

# ---------------- 안내 + 카운트다운 ----------------
Write-Host ''
Write-Host ' ==============================================' -ForegroundColor Cyan
Write-Host '  Golf PT - 트랙맨 영상 끊김 진단 (2차)' -ForegroundColor Cyan
Write-Host ' ==============================================' -ForegroundColor Cyan
Write-Host '  1) TPS 에서 스윙 영상을 0.25배속으로 재생해 두세요 (끊기는 그 상태 그대로).'
Write-Host ('  2) ' + $Delay + '초 뒤 측정을 시작합니다. 그 전에 TPS 화면을 한 번 클릭해 주세요.')
Write-Host ('  3) ' + $Seconds + '초 동안 마우스·키보드를 만지지 마세요. 끝나면 "삐빅" 소리가 나고 결과가 뜹니다.')
Write-Host '  ※ 읽기만 합니다. 화면 내용·회원 정보는 읽지 않고, 프로그램 이름과 사용량 수치만 잽니다.' -ForegroundColor DarkGray
Write-Host ''
$remote = $false
try { if (@(Get-NetTCPConnection -LocalPort 5900 -State Established -ErrorAction SilentlyContinue).Count -gt 0) { $remote = $true } } catch {}
if ($remote) { Write-Host '  ※ 지금 원격 접속(VNC) 중입니다. 원격 접속 자체가 화면을 끊기게 할 수 있어, 가능하면 타석 PC 앞에서 직접 실행하세요.' -ForegroundColor Yellow; Write-Host '' }
for ($i = $Delay; $i -ge 1; $i--) { Write-Host ("`r  측정 시작까지 " + $i + '초 ...   ') -NoNewline; Start-Sleep -Seconds 1 }
Write-Host ("`r  측정 중 ... " + $Seconds + '초 (이 창은 잠시 내려갑니다)          ')
$startAt = Get-Date

# ---------------- 측정 ----------------
#<MEASURE>
[GptStutter]::ProbeEnabled = (-not $NoProbe)
[GptStutter]::GpuEnabled = (-not $NoGpu)
[GptStutter]::ConsoleWindow(6, $false)
$runErr = ''
try { [GptStutter]::Run($Seconds, 25) } catch { $runErr = $_.Exception.Message }
try { [GptStutter]::CollectProcInfo() } catch {}
[GptStutter]::ConsoleWindow(9, $true)
try { [Console]::Beep(880, 180); [Console]::Beep(1175, 280) } catch {}
#</MEASURE>
Write-Host '  측정 끝. 결과를 정리하는 중입니다 (10~20초). 창을 닫지 말고 기다려 주세요 ...'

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
W ' ================= 끊김 진단 결과 (2차) =================' Cyan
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
L '[떠 있는 창: 프로그램 / 창 종류 / 항상위 / 투명겹침 / 위치·크기]  (제목은 읽지 않음)'
$wins = @()
try { $wins = @([GptStutter]::Windows()) } catch {}
foreach ($w0 in $wins) { L ('  ' + $w0) }

# ---------------- 저장 ----------------
$outRoot = $null
foreach ($cand in @('C:\golfpt-sync\diag', $(if ($env:LOCALAPPDATA) { Join-Path $env:LOCALAPPDATA 'golfpt-diag' }), $env:TEMP, [IO.Path]::GetTempPath())) {
  if (-not $cand) { continue }
  if (-not $IsWin -and $cand -like 'C:\*') { continue }
  try { if (-not (Test-Path $cand)) { New-Item -ItemType Directory -Path $cand -Force -ErrorAction SilentlyContinue | Out-Null }; if (Test-Path $cand) { $outRoot = $cand; break } } catch {}
}
if (-not $outRoot) { $outRoot = (Get-Location).Path }
$outDir = Join-Path $outRoot ('stutter-' + $stamp)
$zip = $outDir + '.zip'
$saved = $false
try {
  New-Item -ItemType Directory -Path $outDir -Force | Out-Null
  [System.IO.File]::WriteAllLines((Join-Path $outDir 'result.txt'), $lines, (New-Object System.Text.UTF8Encoding($true)))
  [System.IO.File]::WriteAllLines((Join-Path $outDir 'windows.txt'), [string[]]$wins, (New-Object System.Text.UTF8Encoding($true)))
  [GptStutter]::WriteCsv($outDir)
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
if ($saved) { Write-Host ('  결과 저장: ' + $zip) -ForegroundColor DarkGray }
if ($uploaded) { Write-Host ('  개발자에게 전송 완료. 결과 코드: ' + $code) -ForegroundColor Green }
elseif (-not $NoUpload) { Write-Host ('  개발자에게 자동 전송은 못 했습니다 (' + $upNote + '). 이 화면을 폰으로 찍어 보내 주세요.') -ForegroundColor Yellow }
Write-Host '  이 화면을 폰으로 찍어 보내 주시면 바로 봅니다.' -ForegroundColor Cyan
Write-Host ''
if (-not $NoWait) { [void](Read-Host '  엔터를 누르면 창이 닫힙니다') }
