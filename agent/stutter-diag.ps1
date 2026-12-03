# ============================================================
#  Golf PT - 타석 PC 진단: 트랙맨(TPS) 스윙 영상이 "띡띡" 주기적으로 끊기는 원인 찾기
#
#  영상을 재서 확인한 증상: 약 2.3초마다 0.2~0.3초씩 TPS 화면 전체가 멈췄다가 건너뜀 (배속과 무관).
#  → PC 에서 약 2초 박자로 움직이는 "무언가"를 찾아낸다.
#     [1] 프로그램별 CPU 사용  [2] 디스크·네트워크 입출력  [3] 매번 새로 실행되는 프로그램
#     [4] 창 변화(어느 프로그램의 창이 뜨고·바뀌고·앞으로 나오는지)  [5] 드라이버(DPC)·PC 전체 멈칫
#
#  사용법 - 타석 PC 의 PowerShell 에 아래 두 줄을 붙여넣기 (관리자 아니어도 됨):
#    iwr https://raw.githubusercontent.com/wellnessmode/Golf_PT_collabo/main/agent/stutter-diag.ps1 -OutFile "$env:TEMP\stutter-diag.ps1"
#    powershell -NoProfile -ExecutionPolicy Bypass -File "$env:TEMP\stutter-diag.ps1"
#  순서: ① TPS 에서 스윙 영상을 0.25배속으로 재생(끊기는 그 상태) ② 위 두 줄 실행 ③ 10초 안에 TPS 화면 클릭
#        ④ 60초 동안 PC 를 만지지 않기 ⑤ "삐빅" 소리 후 결과 화면 확인
#  옵션: -Seconds 60(측정 시간)  -Label 이름(비교 측정 때 구분용, 예: -Label timer-off)  -NoUpload(개발자에게 안 보냄)
#
#  결과: C:\golfpt-sync\diag\stutter-날짜-시각\ (result.txt, series.csv, events.csv, windows.txt) + 같은 이름 .zip
#        C:\golfpt-sync\config.json 이 있으면 .zip 을 우리 저장소(diag/)로 보내 개발자가 바로 분석한다.
#  읽기만 합니다 - 아무 프로그램도 끄거나 바꾸지 않습니다. 기록하는 것: 프로그램 이름·CPU/입출력 수치·창 종류(클래스)·위치.
#  읽지 않는 것: 화면 내용, 창 제목, 회원 정보, 키보드·마우스 입력.
# ============================================================
param([int]$Seconds = 60, [int]$Delay = 10, [string]$Label = '', [switch]$NoUpload, [switch]$NoWait)
$ErrorActionPreference = 'Continue'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
if ($Seconds -lt 20) { $Seconds = 20 }
if ($Seconds -gt 300) { $Seconds = 300 }
if ($Delay -lt 0) { $Delay = 0 }
$Label = ([string]$Label -replace '[^A-Za-z0-9_-]', '')
if ($Label.Length -gt 20) { $Label = $Label.Substring(0, 20) }

# 32비트 PowerShell 로 열렸으면 64비트로 다시 연다 (64비트에서만 정밀 측정 가능)
if ([IntPtr]::Size -ne 8 -and [Environment]::Is64BitOperatingSystem -and $PSCommandPath) {
  $ps64 = Join-Path $env:WINDIR 'sysnative\WindowsPowerShell\v1.0\powershell.exe'
  if (Test-Path $ps64) {
    $a = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $PSCommandPath, '-Seconds', $Seconds, '-Delay', $Delay)
    if ($Label) { $a += @('-Label', $Label) }
    if ($NoUpload) { $a += '-NoUpload' }
    if ($NoWait) { $a += '-NoWait' }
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
using System.Threading;
#pragma warning disable 0649, 0169, 0414, 0168

// Golf PT - 끊김 진단 수집기. 읽기만 한다: 프로세스별 CPU·입출력 누적값, 창 이벤트(종류·프로그램·창 클래스)만 기록.
// 화면 내용·창 제목·키보드·마우스 입력은 읽지 않는다. (C# 5 문법만 사용 - Windows PowerShell 5.1 의 Add-Type 호환)
public class GptFinding {
  public string Kind; public string Name; public double PeriodSec; public double Strength; public double PerCycle; public double Total;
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
  public static int SelfPid;
  public const string SelfTag = "(진단 자신)";

  class PState { public int ni; public double cyc, cpu, io; }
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
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr hwnd, int idx);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr hwnd, out RECT r);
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
    EvT = new double[MaxEv]; EvId = new uint[MaxEv]; EvPid = new uint[MaxEv]; EvHwnd = new long[MaxEv]; EvCount = 0;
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
    bool tb = false;
    try { timeBeginPeriod(1); tb = true; } catch { }
    Thread s = new Thread(delegate() { try { Sampler(seconds * 1000.0); } catch (Exception e) { Error = e.GetType().Name + ": " + e.Message; } });
    s.IsBackground = true; s.Start(); s.Join();
    stop = true; h.Join(1500);
    if (tb) { try { timeEndPeriod(1); } catch { } }
    DurationMs = Count > 0 ? T[Count - 1] : 0;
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
            int keepMax = maxSamples; Names.Clear(); Cyc.Clear(); Cpu.Clear(); Io.Clear(); StartT.Clear(); st.Clear(); nameIdx.Clear(); PidName.Clear(); maxSamples = keepMax;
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
  //   +56 이름 길이, +64 이름 포인터, +80 프로세스 id, +208/216/224 읽기·쓰기·기타 입출력 횟수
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
          ps = new PState(); ps.ni = NameIndex(pid == SelfPid ? SelfTag : nm); st[key] = ps; PidName[(uint)pid] = nm;
          if (i == 0) { ps.cyc = cyc; ps.cpu = cpu; ps.io = io; }
          else { StartT[ps.ni].Add(T[i]); }     // 측정 도중 새로 실행된 프로세스: 누적값 전부가 이번 구간 몫
        }
        double d;
        d = cyc - ps.cyc; if (d > 0) Cyc[ps.ni][i] += d; ps.cyc = cyc;
        d = cpu - ps.cpu; if (d > 0) Cpu[ps.ni][i] += d; ps.cpu = cpu;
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

  public static List<GptFinding> Analyze() {
    List<GptFinding> f = new List<GptFinding>();
    SeriesNames.Clear(); SeriesData.Clear();
    double dt = Math.Max(25, TickMs); GridDt = dt;
    int n = (int)(DurationMs / dt); GridN = n;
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
    f.Sort(delegate(GptFinding a, GptFinding b) { return b.Strength.CompareTo(a.Strength); });
    return f;
  }
  static void Add(List<GptFinding> f, string kind, string name, double perMs, double str, double total) {
    GptFinding x = new GptFinding(); x.Kind = kind; x.Name = name; x.PeriodSec = perMs / 1000.0; x.Strength = str; x.Total = total;
    double cycles = DurationMs / perMs; x.PerCycle = cycles > 0 ? total / cycles : 0; f.Add(x);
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

$lines = New-Object System.Collections.Generic.List[string]
function W($s, $c) { if ($c) { Write-Host $s -ForegroundColor $c } else { Write-Host $s }; [void]$lines.Add([string]$s) }
function L($s) { [void]$lines.Add([string]$s) }   # 파일에만 기록

# ---------------- 안내 + 카운트다운 ----------------
Write-Host ''
Write-Host ' ==============================================' -ForegroundColor Cyan
Write-Host '  Golf PT - 트랙맨 영상 끊김 진단' -ForegroundColor Cyan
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
[GptStutter]::ConsoleWindow(6, $false)
$runErr = ''
try { [GptStutter]::Run($Seconds, 25) } catch { $runErr = $_.Exception.Message }
[GptStutter]::ConsoleWindow(9, $true)
try { [Console]::Beep(880, 180); [Console]::Beep(1175, 280) } catch {}
$found = @()
try { $found = @([GptStutter]::Analyze()) } catch { $runErr = ($runErr + ' / 분석: ' + $_.Exception.Message) }

$cnt = [GptStutter]::Count
$dur = [math]::Round([GptStutter]::DurationMs / 1000.0, 1)
$mode = [GptStutter]::Mode

# 측정하는 동안 맨 앞에 있던 프로그램 (TPS 여야 정상)
$mainName = ''; $mainShare = 0
try {
  $fg = [GptStutter]::Fg; $fgCount = @{}
  for ($i = 0; $i -lt $cnt; $i++) { $p = $fg[$i]; if ($fgCount.ContainsKey($p)) { $fgCount[$p]++ } else { $fgCount[$p] = 1 } }
  $top = $fgCount.GetEnumerator() | Sort-Object Value -Descending | Select-Object -First 1
  if ($top) {
    $nm = ''
    if ([GptStutter]::PidName.TryGetValue([uint32]$top.Key, [ref]$nm)) { $mainName = $nm }
    if ($cnt -gt 0) { $mainShare = [math]::Round(100.0 * $top.Value / $cnt) }
  }
} catch {}

$tmRx = '(?i)trackman|^tps'
$shellRx = '(?i)^(powershell|pwsh|cmd|conhost|WindowsTerminal|OpenConsole|explorer|Taskmgr)$'
function IsTm($name) {
  $base = ([string]$name -split ' / ')[0]
  if ($base -match $tmRx) { return $true }
  if ($mainName -and $mainName -notmatch $shellRx -and $base -eq $mainName) { return $true }
  return $false
}
$kindKo = @{ 'CPU' = 'CPU 사용'; 'IO' = '디스크·네트워크'; 'START' = '매번 새로 실행됨'; 'WIN' = '창 변화'; 'SYS' = '시스템' }
$hint = @{
  'WmiPrvSE' = '어떤 프로그램이 주기적으로 PC 정보를 조회(WMI)하는 중 - 조회하는 쪽이 원인일 수 있음'
  'powershell' = 'PowerShell 스크립트 (저희 원격 접속 표시일 수 있음)'
  'node' = '저희 타석 에이전트일 수 있음'
  'tvnserver' = '원격 접속 프로그램(TightVNC)'
  'rustdesk' = '원격 접속 프로그램(RustDesk)'
  'MsMpEng' = '윈도우 기본 백신'
  'dwm' = '윈도우 화면 합성 - 원인이 아니라 결과일 수 있음'
  'System' = '윈도우 커널·드라이버'
  'csrss' = '윈도우 구성요소 - 끄지 마세요'
}
function FmtFinding($x) {
  $per = '{0:0.00}' -f $x.PeriodSec; $st = [math]::Round(100 * $x.Strength)
  $amt = ''
  if (IsTm $x.Name) { $amt = '' }
  elseif ($x.Kind -eq 'CPU') { $amt = ' · 1회 약 ' + ('{0:0.#}' -f $x.PerCycle) + 'ms' }
  elseif ($x.Kind -eq 'IO') { $amt = ' · 1회 약 ' + ('{0:0}' -f $x.PerCycle) + '건' }
  elseif ($x.Kind -eq 'SYS' -and $x.Name -match 'DPC|멈칫') { $amt = ' · 1회 약 ' + ('{0:0.#}' -f $x.PerCycle) + 'ms' }
  $k = $kindKo[$x.Kind]; if (-not $k) { $k = $x.Kind }
  $s = ('{0}  [{1}]  주기 {2}초 · 규칙성 {3}%{4}' -f $x.Name, $k, $per, $st, $amt)
  $base = ([string]$x.Name -split ' / ')[0]
  if ($hint.ContainsKey($base)) { $s += ('  ← ' + $hint[$base]) }
  return $s
}

# 트랙맨 자신의 "멈칫" 박자 (끊김의 기준 시계)
$tm = @($found | Where-Object { (IsTm $_.Name) -and $_.Kind -eq 'CPU' } | Sort-Object Strength -Descending)
$tpsPeriod = 0
if ($tm.Count -gt 0) { $tpsPeriod = [double]$tm[0].PeriodSec }
function Tier($x) {
  $p = [double]$x.PeriodSec
  if ($tpsPeriod -gt 0 -and ([math]::Abs($p - $tpsPeriod) / $tpsPeriod) -le 0.04) { return 1 }
  if ($p -ge 1.9 -and $p -le 2.7) { if ($tpsPeriod -gt 0) { return 2 } else { return 1 } }
  return 3
}
$others = @($found | Where-Object { -not (IsTm $_.Name) })
$t1 = @($others | Where-Object { (Tier $_) -eq 1 })
$t2 = @($others | Where-Object { (Tier $_) -eq 2 })
$t3 = @($others | Where-Object { (Tier $_) -eq 3 })
$tmAll = @($found | Where-Object { IsTm $_.Name })

# ---------------- 결과 화면 ----------------
$stamp = $startAt.ToString('yyyyMMdd-HHmmss')
$code = $stamp + '-' + ('{0:x6}' -f (Get-Random -Maximum 16777216))
Write-Host ''
W ' ================= 끊김 진단 결과 =================' Cyan
W ('  측정: ' + $startAt.ToString('yyyy-MM-dd HH:mm') + ' · ' + $dur + '초 · 표본 ' + $cnt + '개 · 방식 ' + $mode + $(if ($Label) { ' · 구분 ' + $Label } else { '' }))
W ('  측정 중 맨 앞 화면: ' + $(if ($mainName) { $mainName + ' (' + $mainShare + '%)' } else { '확인 못 함' }))
if ($runErr) { W ('  ! 오류: ' + $runErr) Red }
if ($mode -ne 'native') { W '  ! 정밀 측정이 안 되는 PC 라 간이 방식으로 쟀습니다 (0.1초 간격).' Yellow }
if ($mainName -and $mainName -match $shellRx) { W '  ! 측정 중 TPS 가 맨 앞에 있지 않았습니다. TPS 화면을 클릭해 둔 뒤 다시 측정해 주세요.' Yellow }
W ''
if ($tpsPeriod -gt 0) { W ('  [기준] 트랙맨 화면이 ' + ('{0:0.00}' -f $tpsPeriod) + '초마다 멈칫하는 것이 잡혔습니다. (영상으로 잰 값: 약 2.3초)') Green }
else { W '  [기준] 이번 측정에서는 트랙맨의 주기적 멈칫이 뚜렷하게 잡히지 않았습니다. (영상으로 잰 값: 약 2.3초)' Yellow }
W ''
W '  [1] 끊김과 같은 박자로 움직이는 것 (가장 의심)' White
if ($t1.Count -eq 0) { W '      (없음)' DarkGray }
foreach ($x in ($t1 | Select-Object -First 10)) { W ('    ★ ' + (FmtFinding $x)) Yellow }
if ($t2.Count -gt 0) {
  W '  [2] 박자가 비슷한 것 (2~2.7초)' White
  foreach ($x in ($t2 | Select-Object -First 6)) { W ('    ☆ ' + (FmtFinding $x)) }
}
if ($tmAll.Count -gt 0) {
  W '  [3] 트랙맨 자신의 주기적 동작' White
  foreach ($x in ($tmAll | Select-Object -First 5)) { W ('      ' + (FmtFinding $x)) }
}
if ($t3.Count -gt 0) {
  W '  [4] 그 밖에 주기적으로 움직이는 것 (참고)' White
  foreach ($x in ($t3 | Select-Object -First 8)) { W ('      ' + (FmtFinding $x)) DarkGray }
}
W ''
$maxLate = [math]::Round([GptStutter]::MaxLateMs)
W ('  PC 전체 멈칫(측정이 밀린 최대 시간): ' + $maxLate + 'ms' + $(if ($maxLate -ge 80) { '  ← PC 전체가 순간 멈춤 (드라이버·하드웨어 쪽 의심)' } else { '  (정상 - PC 전체가 멈추는 것은 아님)' }))
W ''
# 한 줄 결론
$sysRx = '(?i)^(System|dwm|csrss|smss|wininit|services|lsass|winlogon|Registry|Memory Compression|svchost|fontdrvhost)$'
$culprit = $null
foreach ($x in $t1) { $b = ([string]$x.Name -split ' / ')[0]; if ($x.Kind -ne 'SYS' -and $b -notmatch $sysRx -and $b -ne '?') { $culprit = $b; break } }
if ($culprit) {
  W ('  → 가장 의심: "' + $culprit + '". 작업 관리자(Ctrl+Shift+Esc)에서 이 프로그램을 끄고 끊김이 사라지는지 보세요.') Green
  W '    사라지면 원인 확정입니다. 그대로면 이 결과를 개발자에게 보내 주세요.' Green
} elseif ($t1.Count -gt 0) {
  W '  → 같은 박자로 움직이는 것이 윈도우 자체(드라이버·시스템) 쪽입니다. 끄지 말고 이 결과를 개발자에게 보내 주세요.' Green
} elseif ($tpsPeriod -gt 0) {
  W '  → 트랙맨은 주기적으로 멈칫하는데, 같은 박자로 움직이는 다른 프로그램은 보이지 않습니다.' Green
  W '    트랙맨 내부(카메라·레이더 통신)나 그래픽 쪽 가능성이 큽니다. 이 결과를 개발자에게 보내 주세요.' Green
} else {
  W '  → 이번에는 원인이 잡히지 않았습니다. 영상이 0.25배속으로 재생 중이었는지 확인하고 한 번 더 측정해 주세요.' Yellow
}

# ---------------- 파일용 상세 (화면에는 안 띄움) ----------------
L ''
L '================ 상세 (개발자용) ================'
L ('code=' + $code + ' label=' + $Label + ' mode=' + $mode + ' samples=' + $cnt + ' durationSec=' + $dur + ' fails=' + [GptStutter]::Fails + ' events=' + [GptStutter]::EvCount + ' remoteVnc=' + $remote + ' err=' + [GptStutter]::Error)
L ('foreground=' + $mainName + ' ' + $mainShare + '% tpsPeriod=' + $tpsPeriod + ' maxLateMs=' + $maxLate)
L ''
L '[주기적 동작 전체]'
foreach ($x in $found) { L ('  ' + $x.Kind + "`t" + $x.Name + "`tperiod=" + ('{0:0.000}' -f $x.PeriodSec) + "`tstrength=" + ('{0:0.00}' -f $x.Strength) + "`tperCycle=" + ('{0:0.##}' -f $x.PerCycle) + "`ttotal=" + ('{0:0.#}' -f $x.Total)) }
L ''
L '[프로그램별 합계: 이름 / CPU ms / 입출력 횟수 / 새로 실행된 횟수]'
$sumList = @()
try { $sumList = @([GptStutter]::Summary()) } catch {}
foreach ($s in ($sumList | Select-Object -First 60)) { L ('  ' + $s) }
L ''
L '[프로그램 정보: 이름 / 회사 / 설명 / 버전]'
try {
  $want = @{}
  foreach ($s in ($sumList | Select-Object -First 40)) { $want[($s -split "`t")[0]] = 1 }
  foreach ($x in $found) { $want[([string]$x.Name -split ' / ')[0]] = 1 }
  foreach ($n in ($want.Keys | Sort-Object)) {
    $p = @(Get-Process -Name $n -ErrorAction SilentlyContinue | Select-Object -First 1)
    if ($p.Count -eq 0) { continue }
    $co = ''; $de = ''; $ve = ''
    try { $fv = $p[0].MainModule.FileVersionInfo; $co = [string]$fv.CompanyName; $de = [string]$fv.FileDescription; $ve = [string]$fv.FileVersion } catch {}
    L ('  ' + $n + "`t" + $co + "`t" + $de + "`t" + $ve)
  }
} catch {}
L ''
L '[PC]'
try { $os = Get-CimInstance Win32_OperatingSystem -ErrorAction Stop; L ('  OS: ' + $os.Caption + ' ' + $os.BuildNumber + ' / 켜진 지 ' + [math]::Round(((Get-Date) - $os.LastBootUpTime).TotalHours, 1) + '시간 / RAM ' + [math]::Round($os.TotalVisibleMemorySize / 1MB, 1) + 'GB (여유 ' + [math]::Round($os.FreePhysicalMemory / 1MB, 1) + 'GB)') } catch {}
try { foreach ($c in @(Get-CimInstance Win32_Processor -ErrorAction Stop)) { L ('  CPU: ' + $c.Name + ' / 코어 ' + $c.NumberOfCores + ' / 논리 ' + $c.NumberOfLogicalProcessors) } } catch {}
try { foreach ($g in @(Get-CimInstance Win32_VideoController -ErrorAction Stop)) { L ('  GPU: ' + $g.Name + ' / 드라이버 ' + $g.DriverVersion + ' / ' + $g.CurrentHorizontalResolution + 'x' + $g.CurrentVerticalResolution + ' @' + $g.CurrentRefreshRate + 'Hz') } } catch {}
try { Add-Type -AssemblyName System.Windows.Forms -ErrorAction Stop; foreach ($sc in [System.Windows.Forms.Screen]::AllScreens) { L ('  화면: ' + $sc.Bounds.Width + 'x' + $sc.Bounds.Height + ' @' + $sc.Bounds.X + ',' + $sc.Bounds.Y + $(if ($sc.Primary) { ' (주)' } else { '' })) } } catch {}
try { $pp = (& powercfg /getactivescheme 2>$null | Out-String).Trim(); if ($pp) { L ('  전원: ' + $pp) } } catch {}
L ''
L '[트랙맨 프로그램·네트워크 연결]'
try {
  foreach ($p in @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -match $tmRx -or ($mainName -and $mainName -notmatch $shellRx -and $_.ProcessName -eq $mainName) })) {
    $ve = ''; $pa = ''
    try { $ve = [string]$p.MainModule.FileVersionInfo.FileVersion; $pa = [string]$p.MainModule.FileName } catch {}
    L ('  ' + $p.ProcessName + ' pid=' + $p.Id + ' 버전=' + $ve + ' 경로=' + $pa + ' 스레드=' + $p.Threads.Count)
    try { foreach ($c in @(Get-NetTCPConnection -OwningProcess $p.Id -State Established -ErrorAction SilentlyContinue)) { L ('     TCP → ' + $c.RemoteAddress + ':' + $c.RemotePort) } } catch {}
  }
} catch {}
L ''
L '[떠 있는 창: 프로그램 / 창 종류 / 항상위 / 투명겹침 / 위치·크기]  (제목은 읽지 않음)'
$wins = @()
try { $wins = @([GptStutter]::Windows()) } catch {}
foreach ($w0 in $wins) { L ('  ' + $w0) }

# ---------------- 저장 ----------------
$outRoot = $null
foreach ($cand in @('C:\golfpt-sync\diag', $(if ($env:LOCALAPPDATA) { Join-Path $env:LOCALAPPDATA 'golfpt-diag' }), $env:TEMP)) {
  if (-not $cand) { continue }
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
