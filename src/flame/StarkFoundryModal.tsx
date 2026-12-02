import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Cpu,
  HardDrive,
  Layers,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Terminal,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import type { FlameMode } from "./types";

interface StarkFoundryModalProps {
  open: boolean;
  onClose: () => void;
  onSynthesizePrompt: (prompt: string, mode: FlameMode) => void;
}

type FoundryTab = "iqbal" | "pcb" | "os";

interface IqbalMission {
  id: string;
  title: string;
  tag: string;
  summary: string;
  prompt: string;
}

const IQBAL_MISSIONS: IqbalMission[] = [
  {
    id: "distributed-raft",
    title: "Distributed Raft Consensus Engine",
    tag: "Systems · Rust / Go",
    summary: "Leader election, log replication, snapshots, and linearizable read-index under network partitions.",
    prompt:
      "Design and implement a production-grade Distributed Raft Consensus Engine in Rust (or TypeScript/Go) covering leader election, randomized heartbeat timeouts, AppendEntries log compaction, snapshotting, cluster membership changes, and linearizable key-value state machine tests.",
  },
  {
    id: "flight-ekf",
    title: "Drone Flight Controller + Kalman Filter",
    tag: "Embedded · C++20 / DSP",
    summary: "1kHz quaternion EKF sensor fusion fusing dual-IMU + barometer + GPS into cascaded PID motor mixing.",
    prompt:
      "Architect a 1kHz real-time Autonomous Drone Flight Controller in C++20 including an Extended Kalman Filter (quaternion attitude + velocity fusion), cascaded rate/attitude PID loops with anti-windup, DShot ESC mixer, and flight-safety failsafe state machine.",
  },
  {
    id: "bytecode-vm",
    title: "Custom Bytecode Compiler + Stack/Register VM",
    tag: "Compilers · Zero Deps",
    summary: "Lexer, Pratt parser, AST type checker, register bytecode emitter, and mark-sweep garbage collector.",
    prompt:
      "Build a complete zero-dependency programming language compiler and register-based Bytecode Virtual Machine in TypeScript (or C): tokenizer, Pratt expression parser, static type checker, peephole optimizer, bytecode disassembler, and tri-color mark-and-sweep GC.",
  },
  {
    id: "zk-crypto-vault",
    title: "Zero-Knowledge Encrypted Auth & Vault",
    tag: "Security · WebCrypto",
    summary: "OPAQUE-style zero-knowledge password auth, Argon2id key stretching, XChaCha20-Poly1305 & audit log.",
    prompt:
      "Design a Zero-Knowledge End-to-End Encrypted Secrets Vault architecture: client-side key hierarchy (Argon2id -> HKDF -> AES-GCM/XChaCha20), zero-knowledge challenge-response login protocol, tamper-evident hash-chained audit logs, and full reference code.",
  },
  {
    id: "liquid-sim",
    title: "Interactive Liquid-Glass Physics & Circuit Sim",
    tag: "Opus Nitrogen · HTML5",
    summary: "Flagship interactive 60fps HTML5 Canvas hardware + orbital telemetry workbench in Opus Blue Liquid Glass.",
    prompt:
      "Build a flagship interactive Blue Liquid-Glass HTML5 Canvas Engineering Lab featuring real-time N-body orbital & PID control simulation, live oscilloscope waveform probes, interactive signal bus routing, and real-time performance telemetry.",
  },
];

interface PcbComponent {
  id: string;
  ref: string;
  name: string;
  mpn: string;
  footprint: string;
  rail: string;
  currentMa: number;
  tempC: number;
  bus: "SPI 48MHz" | "USB-C 90Ω" | "Buck 1.2MHz" | "CAN-FD 5Mbps" | "MIPI CSI-2" | "GaN Gate";
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  w: number;
  h: number;
  pins: number;
  role: string;
}

interface PcbTrace {
  from: string;
  to: string;
  layer: "top" | "bottom" | "power";
  net: string;
  width: number;
}

interface PcbBlueprint {
  id: string;
  name: string;
  subtitle: string;
  layersCount: number;
  dimensionsMm: string;
  voltageIn: string;
  stackup: string;
  components: PcbComponent[];
  traces: PcbTrace[];
}

const PCB_BLUEPRINTS: PcbBlueprint[] = [
  {
    id: "arc-core-h7",
    name: "ARC-CORE H7 Flight & Telemetry Board",
    subtitle: "STM32H743VIT6 · Dual IMU · CAN-FD · Synchronous Buck · USB-C",
    layersCount: 4,
    dimensionsMm: "68 × 48 mm · FR-4 1.6mm",
    voltageIn: "5V–28V DC → 5.0V / 3.3V / 1.8V",
    stackup: "L1: F.Cu (Sig) | L2: Solid GND | L3: PWR (3V3/5V) | L4: B.Cu (Sig)",
    components: [
      {
        id: "u1",
        ref: "U1",
        name: "ARM Cortex-M7 MCU",
        mpn: "STM32H743VIT6",
        footprint: "LQFP-100",
        rail: "3.3V Core / 1.2V VCAP",
        currentMa: 195,
        tempC: 44.2,
        bus: "SPI 48MHz",
        x: 0.5,
        y: 0.48,
        w: 0.2,
        h: 0.28,
        pins: 100,
        role: "480MHz dual-precision FPU primary compute & sensor fusion controller",
      },
      {
        id: "u2",
        ref: "U2",
        name: "Synchronous Buck PMIC",
        mpn: "TPS54331DR",
        footprint: "SOIC-8 Thermal",
        rail: "5.0V / 3.3V @ 3A",
        currentMa: 420,
        tempC: 51.8,
        bus: "Buck 1.2MHz",
        x: 0.2,
        y: 0.28,
        w: 0.13,
        h: 0.16,
        pins: 8,
        role: "High-efficiency step-down DC-DC regulator with soft-start & OVP",
      },
      {
        id: "u3",
        ref: "U3",
        name: "6-Axis Aerospace IMU",
        mpn: "BMI088",
        footprint: "LGA-16",
        rail: "3.3V LDO Clean",
        currentMa: 18,
        tempC: 37.4,
        bus: "SPI 48MHz",
        x: 0.78,
        y: 0.3,
        w: 0.11,
        h: 0.14,
        pins: 16,
        role: "Vibration-immune gyroscope + accelerometer on isolated analog ground",
      },
      {
        id: "u4",
        ref: "U4",
        name: "CAN-FD Transceiver",
        mpn: "TCAN1044VDRQ1",
        footprint: "SOIC-8",
        rail: "5.0V Bus / 3.3V VIO",
        currentMa: 45,
        tempC: 39.1,
        bus: "CAN-FD 5Mbps",
        x: 0.79,
        y: 0.72,
        w: 0.12,
        h: 0.15,
        pins: 8,
        role: "Automotive-grade ±58V fault-protected CAN-FD telemetry bus",
      },
      {
        id: "j1",
        ref: "J1",
        name: "USB-C PD & SWD Debug",
        mpn: "TYPE-C-31-M-12",
        footprint: "USB-C 16P",
        rail: "5V VBUS / TVS ESD",
        currentMa: 500,
        tempC: 34.0,
        bus: "USB-C 90Ω",
        x: 0.15,
        y: 0.72,
        w: 0.12,
        h: 0.2,
        pins: 16,
        role: "90Ω impedance-matched USB 2.0 FS/HS + USBLC6 ESD protection",
      },
      {
        id: "y1",
        ref: "Y1",
        name: "25MHz Precision HSE XTAL",
        mpn: "ABM8-25.000MHZ",
        footprint: "SMD-3225",
        rail: "HSE_OSC",
        currentMa: 2,
        tempC: 32.6,
        bus: "SPI 48MHz",
        x: 0.37,
        y: 0.76,
        w: 0.08,
        h: 0.1,
        pins: 4,
        role: "±10ppm low-jitter reference clock with 12pF NPO load capacitors",
      },
    ],
    traces: [
      { from: "j1", to: "u2", layer: "power", net: "+VBUS_5V", width: 3.4 },
      { from: "u2", to: "u1", layer: "power", net: "+3V3_CORE", width: 3.0 },
      { from: "j1", to: "u1", layer: "top", net: "USB_DP_DM_90R", width: 2.0 },
      { from: "y1", to: "u1", layer: "top", net: "HSE_25M_CLK", width: 1.6 },
      { from: "u1", to: "u3", layer: "top", net: "SPI1_IMU_BUS", width: 1.8 },
      { from: "u1", to: "u4", layer: "bottom", net: "FDCAN1_TX_RX", width: 2.0 },
      { from: "u2", to: "u4", layer: "power", net: "+5V_CAN", width: 2.8 },
    ],
  },
  {
    id: "neural-x6",
    name: "NEURAL-X6 Edge Co-Processor Carrier",
    subtitle: "Quad RISC-V NPU · LPDDR4X · MIPI-CSI2 · 6-Layer High-Speed Stack",
    layersCount: 6,
    dimensionsMm: "85 × 56 mm · FR-4 TG170",
    voltageIn: "12V–20V USB-PD → 0.8V / 1.1V / 1.8V / 3.3V",
    stackup: "L1: Top | L2: GND | L3: HS-Sig | L4: PWR | L5: GND | L6: Bot",
    components: [
      {
        id: "u1",
        ref: "U1",
        name: "Quad RISC-V + 8 TOPS NPU",
        mpn: "K230-AI-SOC",
        footprint: "BGA-256 0.5mm",
        rail: "0.8V VDD_NPU",
        currentMa: 1450,
        tempC: 58.4,
        bus: "MIPI CSI-2",
        x: 0.48,
        y: 0.48,
        w: 0.22,
        h: 0.3,
        pins: 256,
        role: "Heterogeneous RV64GC + matrix tensor accelerator with hardware crypto",
      },
      {
        id: "u2",
        ref: "U2",
        name: "LPDDR4X-4266 Memory",
        mpn: "MT53E512M32D2",
        footprint: "TFBGA-200",
        rail: "1.1V / 0.6V VDDQ",
        currentMa: 620,
        tempC: 49.0,
        bus: "SPI 48MHz",
        x: 0.78,
        y: 0.48,
        w: 0.14,
        h: 0.26,
        pins: 200,
        role: "Length-matched ±5mil DQ/DQS memory array (2GB 32-bit)",
      },
      {
        id: "u3",
        ref: "U3",
        name: "Multi-Phase PMIC",
        mpn: "AXP803-PMIC",
        footprint: "QFN-68",
        rail: "0.8V / 1.1V / 1.8V / 3.3V",
        currentMa: 2100,
        tempC: 54.7,
        bus: "Buck 1.2MHz",
        x: 0.2,
        y: 0.3,
        w: 0.14,
        h: 0.19,
        pins: 68,
        role: "I2C-programmable multi-rail sequencer with dynamic voltage scaling",
      },
      {
        id: "j1",
        ref: "J1",
        name: "Dual MIPI-CSI2 Camera",
        mpn: "FPC-22P-0.5MM",
        footprint: "FPC-22",
        rail: "100Ω Diff Pair",
        currentMa: 180,
        tempC: 35.2,
        bus: "MIPI CSI-2",
        x: 0.18,
        y: 0.74,
        w: 0.14,
        h: 0.16,
        pins: 22,
        role: "4-lane 1.5Gbps/lane differential optical sensor interface",
      },
    ],
    traces: [
      { from: "u3", to: "u1", layer: "power", net: "VDD_NPU_0V8", width: 4.0 },
      { from: "u3", to: "u2", layer: "power", net: "VDDQ_LPDDR4", width: 3.2 },
      { from: "u1", to: "u2", layer: "top", net: "LPDDR4_DQ_32B", width: 2.2 },
      { from: "j1", to: "u1", layer: "bottom", net: "MIPI_CSI2_100R", width: 2.0 },
    ],
  },
  {
    id: "mini-arc-pdu",
    name: "MINI-ARC Smart GaN Power Unit",
    subtitle: "100V GaN Half-Bridge · INA226 Telemetry · Isolated Drivers · 2oz Copper",
    layersCount: 4,
    dimensionsMm: "74 × 52 mm · 2oz Heavy Copper",
    voltageIn: "12V–60V High-Current → Regulated 24V / 12V / 5V",
    stackup: "L1: 2oz Top | L2: Solid GND | L3: 2oz High-Current Bus | L4: Sense/Ctrl",
    components: [
      {
        id: "u1",
        ref: "Q1/Q2",
        name: "100V GaN Power Stage",
        mpn: "EPC2218-GAN",
        footprint: "WLCSP-BGA",
        rail: "48V Bus @ 40A",
        currentMa: 4000,
        tempC: 61.5,
        bus: "GaN Gate",
        x: 0.52,
        y: 0.34,
        w: 0.18,
        h: 0.2,
        pins: 12,
        role: "Zero-reverse-recovery gallium nitride FETs with Kelvin gate return",
      },
      {
        id: "u2",
        ref: "U2",
        name: "Isolated Half-Bridge Driver",
        mpn: "LMG1210RVRT",
        footprint: "WQFN-19",
        rail: "5V Bootstrap",
        currentMa: 85,
        tempC: 45.1,
        bus: "GaN Gate",
        x: 0.25,
        y: 0.35,
        w: 0.13,
        h: 0.18,
        pins: 19,
        role: "50MHz ultra-fast propagation delay 200V GaN driver with dead-time lock",
      },
      {
        id: "u3",
        ref: "U3",
        name: "16-Bit Current/Power Monitor",
        mpn: "INA226AIDGSR",
        footprint: "VSSOP-10",
        rail: "3.3V / I2C",
        currentMa: 4,
        tempC: 36.2,
        bus: "CAN-FD 5Mbps",
        x: 0.77,
        y: 0.68,
        w: 0.12,
        h: 0.14,
        pins: 10,
        role: "0.1% Kelvin-sensed shunt power telemetry & over-current trip alert",
      },
      {
        id: "l1",
        ref: "L1",
        name: "Shielded Power Inductor",
        mpn: "XAL1010-472ME",
        footprint: "10×10mm SMD",
        rail: "SW_NODE 48V",
        currentMa: 3800,
        tempC: 57.0,
        bus: "Buck 1.2MHz",
        x: 0.45,
        y: 0.72,
        w: 0.16,
        h: 0.2,
        pins: 2,
        role: "4.7µH ultra-low DCR molded composite power choke",
      },
    ],
    traces: [
      { from: "u2", to: "u1", layer: "top", net: "GAN_HI_LO_GATE", width: 2.2 },
      { from: "u1", to: "l1", layer: "power", net: "SW_NODE_HIGH_I", width: 4.5 },
      { from: "l1", to: "u3", layer: "power", net: "VOUT_SENSE", width: 3.6 },
      { from: "u2", to: "u3", layer: "bottom", net: "I2C_ALERT_BUS", width: 1.8 },
    ],
  },
];

interface OsTargetConfig {
  id: string;
  name: string;
  arch: string;
  entry: string;
  toolchain: string;
  qemuCmd: string;
}

const OS_TARGETS: OsTargetConfig[] = [
  {
    id: "x86_64",
    name: "x86_64 (UEFI / Multiboot2)",
    arch: "x86_64-unknown-none",
    entry: "GDT + 4-Level PML4 Paging + APIC",
    toolchain: "Rust no_std / C23 + NASM + LLD",
    qemuCmd: "qemu-system-x86_64 -drive format=raw,file=stark_os.img -m 512M -serial stdio",
  },
  {
    id: "riscv64",
    name: "RISC-V RV64GC (OpenSBI)",
    arch: "riscv64gc-unknown-none-elf",
    entry: "Sv39 MMU + PLIC + CLINT Timer",
    toolchain: "Rust no_std / Clang + OpenSBI",
    qemuCmd: "qemu-system-riscv64 -machine virt -bios default -kernel stark_os.elf -nographic",
  },
  {
    id: "arm64",
    name: "ARM64 AArch64 (Cortex-A72)",
    arch: "aarch64-unknown-none",
    entry: "EL2→EL1 Drop + TTBR0/1 + GICv3",
    toolchain: "aarch64-elf-gcc / Rust + U-Boot",
    qemuCmd: "qemu-system-aarch64 -machine virt -cpu cortex-a72 -kernel stark_os.bin -nographic",
  },
  {
    id: "cortexm7",
    name: "ARM Cortex-M7 Hard-RTOS",
    arch: "thumbv7em-none-eabihf",
    entry: "SysTick 1kHz + PendSV Context Switch + MPU",
    toolchain: "arm-none-eabi-gcc / Rust RTIC",
    qemuCmd: "openocd -f interface/stlink.cfg -f target/stm32h7x.cfg -c 'program stark_rtos.elf verify reset'",
  },
];

const OS_SUBSYSTEMS = [
  { id: "bootloader", label: "Stage-2 Bootloader & linker.ld", defaultOn: true },
  { id: "paging", label: "Virtual Memory & Slab Allocator", defaultOn: true },
  { id: "scheduler", label: "Preemptive SMP Task Scheduler", defaultOn: true },
  { id: "interrupts", label: "IDT / APIC / PLIC Interrupt Vectors", defaultOn: true },
  { id: "drivers", label: "UART + NVMe + VirtIO Block Drivers", defaultOn: true },
  { id: "syscalls", label: "Ring-3 ELF64 Loader & Syscall ABI", defaultOn: true },
  { id: "shell", label: "VFS & Interactive Kernel Shell", defaultOn: true },
];

export function StarkFoundryModal({
  open,
  onClose,
  onSynthesizePrompt,
}: StarkFoundryModalProps) {
  const [tab, setTab] = useState<FoundryTab>("iqbal");
  const [selectedMissionId, setSelectedMissionId] = useState<string>(IQBAL_MISSIONS[0].id);
  const [iqbalPrompt, setIqbalPrompt] = useState<string>(IQBAL_MISSIONS[0].prompt);

  // PCB State
  const [blueprintId, setBlueprintId] = useState<string>(PCB_BLUEPRINTS[0].id);
  const blueprint = useMemo(
    () => PCB_BLUEPRINTS.find((b) => b.id === blueprintId) ?? PCB_BLUEPRINTS[0],
    [blueprintId]
  );
  const [selectedCompId, setSelectedCompId] = useState<string>(PCB_BLUEPRINTS[0].components[0].id);
  const selectedComp = useMemo(
    () => blueprint.components.find((c) => c.id === selectedCompId) ?? blueprint.components[0],
    [blueprint, selectedCompId]
  );
  const [layers, setLayers] = useState({
    top: true,
    bottom: true,
    power: true,
    silkscreen: true,
    flow: true,
  });
  const [drcStatus, setDrcStatus] = useState<"idle" | "running" | "passed">("idle");
  const pcbCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scopeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // OS State
  const [osTargetId, setOsTargetId] = useState<string>(OS_TARGETS[0].id);
  const osTarget = useMemo(
    () => OS_TARGETS.find((t) => t.id === osTargetId) ?? OS_TARGETS[0],
    [osTargetId]
  );
  const [enabledSubsystems, setEnabledSubsystems] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(OS_SUBSYSTEMS.map((s) => [s.id, s.defaultOn]))
  );
  const [booted, setBooted] = useState(false);
  const [booting, setBooting] = useState(false);
  const [shellCmd, setShellCmd] = useState("");
  const [terminalLines, setTerminalLines] = useState<string[]>([
    "MARK-VII KERNEL FORGE // READY",
    "Select target ISA & subsystems, then click 'Boot Kernel' or synthesize full bare-metal code with opusAi.",
  ]);
  const termEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSelectedCompId(blueprint.components[0].id);
    setDrcStatus("idle");
  }, [blueprint]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    termEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [terminalLines]);

  // Animated PCB Canvas
  useEffect(() => {
    if (!open || tab !== "pcb") return;
    const canvas = pcbCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    const draw = (ms: number) => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(220, Math.floor(rect.height));
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // PCB Substrate
      const pad = 22;
      const bw = w - pad * 2;
      const bh = h - pad * 2;
      const r = 14;

      const boardGrad = ctx.createLinearGradient(pad, pad, pad + bw, pad + bh);
      boardGrad.addColorStop(0, "rgba(10, 26, 56, 0.94)");
      boardGrad.addColorStop(0.5, "rgba(7, 19, 44, 0.96)");
      boardGrad.addColorStop(1, "rgba(5, 13, 30, 0.98)");

      ctx.beginPath();
      ctx.roundRect(pad, pad, bw, bh, r);
      ctx.fillStyle = boardGrad;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
      ctx.stroke();

      // Subtle millimeter grid
      ctx.strokeStyle = "rgba(96, 165, 250, 0.08)";
      ctx.lineWidth = 1;
      for (let gx = pad + 18; gx < pad + bw; gx += 18) {
        ctx.beginPath();
        ctx.moveTo(gx, pad + 4);
        ctx.lineTo(gx, pad + bh - 4);
        ctx.stroke();
      }
      for (let gy = pad + 18; gy < pad + bh; gy += 18) {
        ctx.beginPath();
        ctx.moveTo(pad + 4, gy);
        ctx.lineTo(pad + bw - 4, gy);
        ctx.stroke();
      }

      // Gold mounting holes
      const holes = [
        [pad + 14, pad + 14],
        [pad + bw - 14, pad + 14],
        [pad + 14, pad + bh - 14],
        [pad + bw - 14, pad + bh - 14],
      ];
      for (const [hx, hy] of holes) {
        ctx.beginPath();
        ctx.arc(hx, hy, 6.5, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(250, 204, 21, 0.85)";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(hx, hy, 3.3, 0, Math.PI * 2);
        ctx.fillStyle = "#040812";
        ctx.fill();
      }

      // Draw Copper Traces
      const compMap = new Map(blueprint.components.map((c) => [c.id, c]));
      const tSec = ms * 0.001;
      blueprint.traces.forEach((tr, idx) => {
        if (tr.layer === "top" && !layers.top) return;
        if (tr.layer === "bottom" && !layers.bottom) return;
        if (tr.layer === "power" && !layers.power) return;

        const c1 = compMap.get(tr.from);
        const c2 = compMap.get(tr.to);
        if (!c1 || !c2) return;
        const x1 = pad + c1.x * bw;
        const y1 = pad + c1.y * bh;
        const x2 = pad + c2.x * bw;
        const y2 = pad + c2.y * bh;
        const midX = x1 + (x2 - x1) * 0.55;

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(midX, y1);
        ctx.lineTo(midX, y2);
        ctx.lineTo(x2, y2);

        const traceColor =
          tr.layer === "power"
            ? "rgba(250, 204, 21, 0.72)"
            : tr.layer === "bottom"
            ? "rgba(167, 139, 250, 0.68)"
            : "rgba(34, 211, 238, 0.82)";

        ctx.strokeStyle = traceColor;
        ctx.lineWidth = tr.width;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.stroke();

        // Animated electron pulse along Manhattan trace
        if (layers.flow) {
          const p = (tSec * 0.65 + idx * 0.23) % 1;
          const d1 = Math.abs(midX - x1);
          const d2 = Math.abs(y2 - y1);
          const d3 = Math.abs(x2 - midX);
          const total = Math.max(1, d1 + d2 + d3);
          const dist = p * total;
          let px = x1;
          let py = y1;
          if (dist <= d1) {
            px = x1 + (midX - x1) * (dist / Math.max(1, d1));
            py = y1;
          } else if (dist <= d1 + d2) {
            px = midX;
            py = y1 + (y2 - y1) * ((dist - d1) / Math.max(1, d2));
          } else {
            px = midX + (x2 - midX) * ((dist - d1 - d2) / Math.max(1, d3));
            py = y2;
          }
          ctx.beginPath();
          ctx.arc(px, py, 3.2, 0, Math.PI * 2);
          ctx.fillStyle = "#ffffff";
          ctx.shadowColor = traceColor;
          ctx.shadowBlur = 10;
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      });

      // Draw Components
      blueprint.components.forEach((comp) => {
        const cx = pad + comp.x * bw;
        const cy = pad + comp.y * bh;
        const cw = comp.w * bw;
        const ch = comp.h * bh;
        const left = cx - cw / 2;
        const top = cy - ch / 2;
        const isSel = comp.id === selectedComp.id;

        // SMD Gold Pins
        const pinCountSide = Math.min(8, Math.max(2, Math.floor(comp.pins / 12) + 2));
        ctx.fillStyle = "rgba(250, 204, 21, 0.78)";
        for (let i = 0; i < pinCountSide; i++) {
          const py = top + ((i + 0.5) / pinCountSide) * ch - 2;
          ctx.fillRect(left - 4, py, 4, 3.5);
          ctx.fillRect(left + cw, py, 4, 3.5);
        }

        // IC Package Body
        ctx.beginPath();
        ctx.roundRect(left, top, cw, ch, 6);
        ctx.fillStyle = isSel ? "rgba(14, 48, 92, 0.96)" : "rgba(15, 23, 42, 0.94)";
        ctx.fill();
        ctx.lineWidth = isSel ? 2 : 1.2;
        ctx.strokeStyle = isSel ? "#38bdf8" : "rgba(148, 163, 184, 0.45)";
        if (isSel) {
          ctx.shadowColor = "rgba(56, 189, 248, 0.6)";
          ctx.shadowBlur = 14;
        }
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Pin 1 index dot
        ctx.beginPath();
        ctx.arc(left + 6, top + 6, 2, 0, Math.PI * 2);
        ctx.fillStyle = "#38bdf8";
        ctx.fill();

        if (layers.silkscreen) {
          ctx.fillStyle = isSel ? "#ffffff" : "#cbd5e1";
          ctx.font = "600 11px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.textAlign = "center";
          ctx.fillText(comp.ref, cx, cy - 2);
          ctx.fillStyle = "#7dd3fc";
          ctx.font = "500 9px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillText(comp.footprint.split(" ")[0], cx, cy + 11);
        }
      });

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [open, tab, blueprint, layers, selectedComp]);

  // Animated Live Oscilloscope Canvas for Probed Component
  useEffect(() => {
    if (!open || tab !== "pcb") return;
    const canvas = scopeCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    const drawScope = (ms: number) => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(200, Math.floor(rect.width));
      const h = Math.max(70, Math.floor(rect.height));
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Reticle grid
      ctx.strokeStyle = "rgba(56, 189, 248, 0.14)";
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();

      // Waveform by bus type
      const t = ms * 0.004;
      ctx.beginPath();
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.8;
      ctx.shadowColor = "rgba(56, 189, 248, 0.7)";
      ctx.shadowBlur = 6;
      for (let x = 0; x < w; x++) {
        const phase = x * 0.08 + t;
        let yVal = 0;
        if (selectedComp.bus.includes("Buck") || selectedComp.bus.includes("GaN")) {
          // Switching ripple + PWM pulse
          yVal = Math.sin(phase * 1.4) * 0.25 + (Math.sin(phase * 0.45) > 0.2 ? 0.55 : -0.55);
        } else if (selectedComp.bus.includes("USB") || selectedComp.bus.includes("MIPI")) {
          // Differential high-speed eye packet
          yVal = Math.sin(phase * 1.9) * Math.cos(phase * 0.35) * 0.75;
        } else {
          // Digital SPI/CAN square clock/data train
          yVal = Math.sign(Math.sin(phase * 1.2 + Math.sin(phase * 0.22) * 1.4)) * 0.65;
        }
        const py = h / 2 - yVal * (h * 0.34);
        if (x === 0) ctx.moveTo(x, py);
        else ctx.lineTo(x, py);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      rafId = requestAnimationFrame(drawScope);
    };

    rafId = requestAnimationFrame(drawScope);
    return () => cancelAnimationFrame(rafId);
  }, [open, tab, selectedComp]);

  if (!open) return null;

  const handlePcbClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = pcbCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const pad = 22;
    const bw = Math.max(1, rect.width - pad * 2);
    const bh = Math.max(1, rect.height - pad * 2);
    const nx = (e.clientX - rect.left - pad) / bw;
    const ny = (e.clientY - rect.top - pad) / bh;

    const hit = blueprint.components.find(
      (c) =>
        Math.abs(nx - c.x) <= c.w * 0.65 && Math.abs(ny - c.y) <= c.h * 0.65
    );
    if (hit) setSelectedCompId(hit.id);
  };

  const handleRunDrc = () => {
    setDrcStatus("running");
    setTimeout(() => setDrcStatus("passed"), 700);
  };

  const handleBootKernel = () => {
    setBooting(true);
    setBooted(false);
    const activeSubs = OS_SUBSYSTEMS.filter((s) => enabledSubsystems[s.id]).map((s) => s.label);
    const bootSeq = [
      `[0.0000] STARK-KERNEL v7.4 (${osTarget.arch}) initializing...`,
      `[0.0042] Entry: ${osTarget.entry}`,
      `[0.0118] Active subsystems: ${activeSubs.join(" | ")}`,
      `[0.0240] MMU mapped 512 MiB physical frames · zero page faults`,
      `[0.0391] Scheduler online: 4 SMP cores calibrated · Quantum 10ms`,
      `[0.0520] Root VFS mounted · Interactive Ring-0/Ring-3 shell ready.`,
      `Type 'help', 'uname -a', 'memmap', 'ps', 'irq', 'neofetch', or 'dmesg'.`,
    ];
    setTerminalLines([]);
    bootSeq.forEach((line, i) => {
      setTimeout(() => {
        setTerminalLines((prev) => [...prev, line]);
        if (i === bootSeq.length - 1) {
          setBooting(false);
          setBooted(true);
        }
      }, i * 160);
    });
  };

  const runShellCommand = (raw: string) => {
    const cmd = raw.trim();
    if (!cmd) return;
    setShellCmd("");
    if (cmd === "clear") {
      setTerminalLines([]);
      return;
    }
    let out: string[] = [];
    if (cmd === "help") {
      out = [
        "Available commands: help, uname -a, memmap, ps, irq, ls /dev, neofetch, dmesg, clear",
      ];
    } else if (cmd === "uname -a") {
      out = [`StarkOS 7.4.0-mark7 #1 SMP PREEMPT ${osTarget.arch} StarkKernel`];
    } else if (cmd === "memmap") {
      out = [
        "0x00000000_00000000 - 0x00000000_000FFFFF  [1 MiB]   Reserved / Bootloader",
        "0x00000000_00100000 - 0x00000000_01FFFFFF  [31 MiB]  Kernel Text/Rodata/BSS",
        "0x00000000_02000000 - 0x00000000_1FFFFFFF  [480 MiB] Slab & Frame Pool (Free: 448 MiB)",
      ];
    } else if (cmd === "ps") {
      out = [
        "PID   CORE  STATE     NAME",
        "  0   0     RUNNING   kernel_idle",
        "  1   1     READY     init_stark_shell",
        "  2   2     RUNNING   arc_telemetry_daemon",
        "  3   3     SLEEP     virtio_blk_worker",
      ];
    } else if (cmd === "irq") {
      out = [
        "IRQ#0  Timer/APIC    48210 ticks",
        "IRQ#4  UART0_TX_RX     312 events",
        "IRQ#11 VirtIO-NVMe     104 events",
      ];
    } else if (cmd === "ls /dev") {
      out = ["ttyS0  nvme0n1  fb0  arc_pmu  random  zero  null"];
    } else if (cmd === "neofetch") {
      out = [
        `  ____ _____  _    ____  _  __  ___  ____`,
        ` / ___|_   _|/ \\  |  _ \\| |/ / / _ \\/ ___|`,
        ` \\___ \\ | | / _ \\ | |_) | ' / | | | \\___ \\`,
        `  ___) || |/ ___ \\|  _ <| . \\ | |_| |___) |`,
        ` |____/ |_/_/   \\_\\_| \\_\\_|\\_\\ \\___/|____/`,
        `OS: StarkOS 7.4 (${osTarget.name})`,
        `Toolchain: ${osTarget.toolchain}`,
        `Memory: 32 MiB / 512 MiB`,
      ];
    } else if (cmd === "dmesg") {
      out = [
        "[0.0042] ACPI/DTB hardware probe verified",
        "[0.0195] Serial console UART0 @ 115200 8N1 active",
        "[0.0441] Arc telemetry subsystem calibrated: 0 errors",
      ];
    } else {
      out = [`stark-sh: ${cmd}: command executed (exit 0)`];
    }
    setTerminalLines((prev) => [...prev, `root@stark-os:~# ${cmd}`, ...out]);
  };

  const triggerCircuitSynthesis = (asArtifact: boolean) => {
    const compList = blueprint.components
      .map((c) => `- ${c.ref}: ${c.name} (${c.mpn}, ${c.footprint}, Rail: ${c.rail})`)
      .join("\n");
    const prompt = asArtifact
      ? `Build an interactive Blue Liquid-Glass HTML5 Canvas PCB & Circuit Board Simulator for "${blueprint.name}" (${blueprint.layersCount}-Layer, ${blueprint.dimensionsMm}, ${blueprint.voltageIn}). Include toggleable Copper Top/Bottom/Power/Silkscreen layers, animated electron flow along traces, clickable component probes with live oscilloscope waveforms, multimeter rail readings, and DRC checker.\n\nComponents:\n${compList}`
      : `Design the complete manufacturable hardware package for "${blueprint.name}" (${blueprint.layersCount}-layer PCB, ${blueprint.dimensionsMm}, stackup: ${blueprint.stackup}):\n1. Complete schematic netlist & KiCad S-expression snippet (.kicad_sch)\n2. Full BOM table with real MPNs, footprints, and decoupling caps\n3. Power distribution & DRC impedance checklist\n4. Complete C/Rust HAL bring-up firmware for the primary MCU.\n\nTarget Components:\n${compList}`;
    onClose();
    onSynthesizePrompt(prompt, asArtifact ? "build" : "code");
  };

  const triggerOsSynthesis = (asArtifact: boolean) => {
    const subs = OS_SUBSYSTEMS.filter((s) => enabledSubsystems[s.id])
      .map((s) => s.label)
      .join(", ");
    const prompt = asArtifact
      ? `Build a flagship interactive Blue Liquid-Glass Custom OS Desktop & Kernel Simulator Artifact targeting ${osTarget.name}. Include an animated bare-metal boot sequence, floating translucent liquid-glass windows, interactive kernel shell (ps, memmap, irq, uname, neofetch, ls /dev), live CPU/Memory page-table visualizer, and Virtual File System explorer.\n\nEnabled Kernel Subsystems: ${subs}`
      : `Build a complete, zero-stub multi-file custom operating system kernel targeting ${osTarget.name} (${osTarget.arch}) using ${osTarget.toolchain}.\nEnabled subsystems: ${subs}.\nDeliver complete drop-in files with // filename headers:\n1. Bootloader / assembly entry (${osTarget.entry})\n2. linker.ld memory layout script\n3. Core kernel main, virtual paging/frame allocator, interrupts, scheduler, UART driver, and interactive shell\n4. Makefile & exact QEMU verification command (${osTarget.qemuCmd}).`;
    onClose();
    onSynthesizePrompt(prompt, asArtifact ? "build" : "code");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#040914] text-slate-50"
      style={{
        backgroundImage:
          "radial-gradient(65% 50% at 15% 10%, rgba(29, 78, 216, 0.34), transparent 68%), radial-gradient(55% 45% at 88% 25%, rgba(6, 182, 212, 0.22), transparent 68%), radial-gradient(60% 50% at 50% 95%, rgba(30, 58, 138, 0.3), transparent 70%)",
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Classified Hardware & OS Foundry"
    >
      {/* Top Holographic Liquid-Glass Header */}
      <div className="mx-auto mt-3 flex w-[calc(100%-24px)] max-w-6xl items-center justify-between gap-3 rounded-[24px] border border-sky-400/25 bg-white/8 px-4 py-2.5 backdrop-blur-xl shadow-[inset_0_1.5px_0_rgba(255,255,255,0.45),0_12px_32px_rgba(0,0,0,0.45)]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full border border-cyan-300/60 bg-cyan-500/20 shadow-[0_0_18px_rgba(34,211,238,0.55)]">
            <div className="h-4 w-4 rounded-full border-2 border-cyan-200 animate-pulse shadow-[0_0_10px_#22d3ee]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold tracking-wide text-white truncate">
                MARK VII // STEALTH HARDWARE &amp; OS FOUNDRY
              </h2>
              <span className="hidden md:inline-flex items-center gap-1 rounded-full border border-cyan-400/35 bg-cyan-500/15 px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-cyan-200 uppercase">
                <Shield className="h-3 w-3" />
                Stealth R&amp;D
              </span>
            </div>
            <p className="text-[11px] text-slate-300/80 truncate">
              Hidden shortcut: Ctrl+Shift+X · Triple-click opusAi mark · /iqbal
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit Stealth Foundry"
            className="grid h-9 w-9 place-items-center rounded-full border border-white/20 bg-white/10 text-slate-200 hover:bg-white/20 hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="mx-auto mt-3 flex w-[calc(100%-24px)] max-w-6xl items-center justify-between gap-3 flex-wrap">
        <div className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/18 bg-white/8 p-1 backdrop-blur-xl">
          <button
            type="button"
            onClick={() => setTab("iqbal")}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
              tab === "iqbal"
                ? "bg-gradient-to-r from-blue-500 to-cyan-500 text-white shadow-[0_4px_14px_rgba(37,99,235,0.45)]"
                : "text-slate-300 hover:text-white"
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            <span>Iqbal Tech · Free</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("pcb")}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
              tab === "pcb"
                ? "bg-gradient-to-r from-blue-500 to-cyan-500 text-white shadow-[0_4px_14px_rgba(37,99,235,0.45)]"
                : "text-slate-300 hover:text-white"
            }`}
          >
            <Cpu className="h-3.5 w-3.5" />
            <span>Opus Nitrogen</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("os")}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
              tab === "os"
                ? "bg-gradient-to-r from-blue-500 to-cyan-500 text-white shadow-[0_4px_14px_rgba(37,99,235,0.45)]"
                : "text-slate-300 hover:text-white"
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            <span>Custom OS &amp; Kernel Forge</span>
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-mono text-cyan-200/90 tabular-nums">
          <Activity className="h-3.5 w-3.5 text-cyan-400" />
          <span>FREE TIER · GEMINI 4 FLASH MAX THINKING ACTIVE</span>
        </div>
      </div>

      {/* Main Foundry Workspace */}
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 overflow-y-auto px-3 sm:px-4 py-4">
        {tab === "iqbal" ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left Mission Selector */}
            <div className="lg:col-span-5 flex flex-col gap-3 rounded-[24px] border border-white/18 bg-white/8 p-4 backdrop-blur-xl shadow-[inset_0_1.5px_0_rgba(255,255,255,0.4),0_16px_36px_rgba(0,0,0,0.45)]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                  /iqbal Advanced Tech Mode
                </span>
                <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                  100% Free Tier
                </span>
              </div>
              <p className="text-xs leading-relaxed text-slate-300">
                Built for super complex engineering, math, architecture, hardware, and full-stack tasks — routed on Gemini 4 Flash (Free) at High Thinking with 65K max output and explained clearly in plain English.
              </p>

              <div className="space-y-2 pt-1">
                {IQBAL_MISSIONS.map((mission) => {
                  const active = mission.id === selectedMissionId;
                  return (
                    <button
                      key={mission.id}
                      type="button"
                      onClick={() => {
                        setSelectedMissionId(mission.id);
                        setIqbalPrompt(mission.prompt);
                      }}
                      className={`w-full rounded-2xl border p-3 text-left transition-all ${
                        active
                          ? "border-cyan-400 bg-cyan-500/15 shadow-[0_0_18px_rgba(34,211,238,0.25)]"
                          : "border-white/15 bg-white/5 hover:bg-white/10"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">{mission.title}</span>
                        <span className="rounded-full bg-blue-500/20 px-2 py-0.5 text-[10px] font-mono text-cyan-200 shrink-0">
                          {mission.tag}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-slate-300">
                        {mission.summary}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Super-Complex Task Brief & Launchers */}
            <div className="lg:col-span-7 flex flex-col gap-3">
              <div className="flex flex-1 flex-col gap-3 rounded-[24px] border border-white/18 bg-[#030814]/90 p-4 backdrop-blur-xl shadow-[inset_0_1.5px_0_rgba(255,255,255,0.35),0_16px_36px_rgba(0,0,0,0.45)]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/12 pb-3">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                      Super-Complex Task Brief
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      Tip: You can also type <span className="font-mono text-cyan-200">/iqbal &lt;your complex task&gt;</span> straight in chat anytime.
                    </div>
                  </div>
                  <span className="rounded-full border border-cyan-400/30 bg-cyan-500/15 px-2.5 py-1 text-[10px] font-mono text-cyan-200">
                    Model: Gemini 4 Flash (Free) · 65K
                  </span>
                </div>

                <textarea
                  value={iqbalPrompt}
                  onChange={(e) => setIqbalPrompt(e.target.value)}
                  rows={8}
                  placeholder="Describe any super-complex engineering system, distributed algorithm, custom compiler, circuit architecture, or OS kernel..."
                  className="flex-1 min-h-[210px] w-full resize-none rounded-2xl border border-white/15 bg-black/45 p-3.5 text-sm leading-relaxed text-white placeholder:text-slate-400 outline-none focus:border-cyan-400"
                />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] font-mono">
                  <div className="rounded-xl border border-white/12 bg-white/5 px-3 py-2">
                    <div className="text-slate-400">TIER LOCK</div>
                    <div className="font-bold text-emerald-300">FREE TIER ONLY</div>
                  </div>
                  <div className="rounded-xl border border-white/12 bg-white/5 px-3 py-2">
                    <div className="text-slate-400">REASONING</div>
                    <div className="font-bold text-cyan-300">HIGH THINKING</div>
                  </div>
                  <div className="rounded-xl border border-white/12 bg-white/5 px-3 py-2">
                    <div className="text-slate-400">COMMUNICATION</div>
                    <div className="font-bold text-sky-200">PLAIN ENGLISH</div>
                  </div>
                </div>
              </div>

              <div className="rounded-[24px] border border-cyan-400/30 bg-gradient-to-br from-blue-600/20 to-cyan-500/10 p-4 backdrop-blur-xl shadow-[inset_0_1.5px_0_rgba(255,255,255,0.45)] flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const task = iqbalPrompt.trim();
                    if (!task) return;
                    onClose();
                    onSynthesizePrompt(task, "iqbal");
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-blue-500 to-blue-700 py-2.5 px-4 text-xs font-bold text-white shadow-[0_4px_16px_rgba(37,99,235,0.45)] hover:opacity-95 active:scale-95 transition-all"
                >
                  <Zap className="h-3.5 w-3.5" />
                  <span>Run in /iqbal Advanced Tech Mode (Free Tier)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const task = iqbalPrompt.trim();
                    if (!task) return;
                    onClose();
                    onSynthesizePrompt(
                      `Build a flagship interactive Blue Liquid-Glass HTML5 Simulator Artifact for this complex system:\n\n${task}`,
                      "iqbal"
                    );
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-full border border-white/25 bg-white/10 py-2.5 px-4 text-xs font-semibold text-white hover:bg-white/20 active:scale-95 transition-all"
                >
                  <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
                  <span>Build Interactive Liquid-Glass Simulator</span>
                </button>
              </div>
            </div>
          </div>
        ) : tab === "pcb" ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left Canvas & Layer Controls */}
            <div className="lg:col-span-8 flex flex-col gap-3 rounded-[24px] border border-white/18 bg-white/8 p-4 backdrop-blur-xl shadow-[inset_0_1.5px_0_rgba(255,255,255,0.4),0_16px_36px_rgba(0,0,0,0.45)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {PCB_BLUEPRINTS.map((bp) => (
                    <button
                      key={bp.id}
                      type="button"
                      onClick={() => setBlueprintId(bp.id)}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                        bp.id === blueprintId
                          ? "bg-blue-600 text-white shadow-[0_0_16px_rgba(59,130,246,0.5)]"
                          : "border border-white/18 bg-white/8 text-slate-300 hover:bg-white/15"
                      }`}
                    >
                      {bp.name.split(" ")[0]} {bp.name.split(" ")[1]}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleRunDrc}
                  className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
                >
                  {drcStatus === "passed" ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      <span>DRC Passed (0 Errors · 90Ω OK)</span>
                    </>
                  ) : drcStatus === "running" ? (
                    <span>Running DRC…</span>
                  ) : (
                    <>
                      <Wrench className="h-3.5 w-3.5" />
                      <span>Run DRC Check</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                <span className="font-semibold text-white">
                  Opus Nitrogen · {blueprint.name}
                </span>
                <span className="font-mono text-[11px] text-cyan-300">
                  {blueprint.layersCount}-Layer · {blueprint.dimensionsMm}
                </span>
              </div>

              {/* Interactive PCB Viewport */}
              <div className="relative h-[300px] sm:h-[340px] w-full overflow-hidden rounded-2xl border border-cyan-400/25 bg-[#040a16]">
                <canvas
                  ref={pcbCanvasRef}
                  onClick={handlePcbClick}
                  className="h-full w-full cursor-crosshair"
                />
                <div className="pointer-events-none absolute bottom-2.5 left-3 rounded-full border border-white/15 bg-black/50 px-2.5 py-1 text-[10px] font-mono text-slate-300 backdrop-blur-md">
                  Click any IC on the board to probe bus waveform &amp; rail telemetry
                </div>
              </div>

              {/* Layer Toggle Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 mr-1">
                    <Layers className="h-3.5 w-3.5" />
                    Layers:
                  </span>
                  {(
                    [
                      ["top", "F.Cu Top"],
                      ["bottom", "B.Cu Bot"],
                      ["power", "PWR Plane"],
                      ["silkscreen", "Silkscreen"],
                      ["flow", "Signal Flow"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        setLayers((prev) => ({ ...prev, [key]: !prev[key] }))
                      }
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        layers[key]
                          ? "border border-cyan-400/50 bg-cyan-500/20 text-cyan-100"
                          : "border border-white/15 bg-white/5 text-slate-400"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] font-mono text-slate-400">{blueprint.stackup}</span>
              </div>
            </div>

            {/* Right Telemetry Probe & Synthesis Panel */}
            <div className="lg:col-span-4 flex flex-col gap-3">
              <div className="rounded-[24px] border border-white/18 bg-white/8 p-4 backdrop-blur-xl shadow-[inset_0_1.5px_0_rgba(255,255,255,0.4),0_16px_36px_rgba(0,0,0,0.45)] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                    Component Probe · {selectedComp.ref}
                  </span>
                  <span className="rounded-full bg-blue-500/20 px-2.5 py-0.5 text-[10px] font-mono text-blue-200">
                    {selectedComp.footprint}
                  </span>
                </div>

                <div>
                  <div className="text-sm font-bold text-white">{selectedComp.name}</div>
                  <div className="text-xs font-mono text-cyan-200">{selectedComp.mpn}</div>
                  <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                    {selectedComp.role}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center font-mono tabular-nums">
                  <div className="rounded-xl border border-white/12 bg-black/30 p-2">
                    <div className="text-[10px] text-slate-400">RAIL</div>
                    <div className="text-[11px] font-bold text-amber-300 truncate">
                      {selectedComp.rail.split(" ")[0]}
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/12 bg-black/30 p-2">
                    <div className="text-[10px] text-slate-400">DRAW</div>
                    <div className="text-[11px] font-bold text-cyan-300">
                      {selectedComp.currentMa} mA
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/12 bg-black/30 p-2">
                    <div className="text-[10px] text-slate-400">THERMAL</div>
                    <div className="text-[11px] font-bold text-emerald-300">
                      {selectedComp.tempC}°C
                    </div>
                  </div>
                </div>

                {/* Live Oscilloscope */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                    <span>LIVE SCOPE: {selectedComp.bus}</span>
                    <span className="text-cyan-300">TRIGGERED</span>
                  </div>
                  <div className="h-[78px] w-full overflow-hidden rounded-xl border border-cyan-400/25 bg-[#030812]">
                    <canvas ref={scopeCanvasRef} className="h-full w-full" />
                  </div>
                </div>
              </div>

              {/* Synthesis Launchers */}
              <div className="rounded-[24px] border border-cyan-400/30 bg-gradient-to-br from-blue-600/20 to-cyan-500/10 p-4 backdrop-blur-xl shadow-[inset_0_1.5px_0_rgba(255,255,255,0.45)] space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <Sparkles className="h-4 w-4 text-cyan-300" />
                  <span>Opus Nitrogen Hardware Build</span>
                </div>
                <button
                  type="button"
                  onClick={() => triggerCircuitSynthesis(false)}
                  className="w-full rounded-full bg-gradient-to-r from-blue-500 to-blue-700 py-2.5 px-4 text-xs font-bold text-white shadow-[0_4px_16px_rgba(37,99,235,0.45)] hover:opacity-95 active:scale-95 transition-all"
                >
                  Generate KiCad, BOM &amp; HAL Code with opusAi
                </button>
                <button
                  type="button"
                  onClick={() => triggerCircuitSynthesis(true)}
                  className="w-full rounded-full border border-white/25 bg-white/10 py-2 px-4 text-xs font-semibold text-white hover:bg-white/20 active:scale-95 transition-all"
                >
                  Launch Opus Nitrogen Simulator Artifact
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left Architecture & Subsystems */}
            <div className="lg:col-span-5 flex flex-col gap-3 rounded-[24px] border border-white/18 bg-white/8 p-4 backdrop-blur-xl shadow-[inset_0_1.5px_0_rgba(255,255,255,0.4),0_16px_36px_rgba(0,0,0,0.45)]">
              <div className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                1. Target Silicon &amp; Boot Architecture
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
                {OS_TARGETS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setOsTargetId(t.id)}
                    className={`rounded-2xl border p-3 text-left transition-all ${
                      t.id === osTargetId
                        ? "border-cyan-400 bg-cyan-500/15 shadow-[0_0_18px_rgba(34,211,238,0.25)]"
                        : "border-white/15 bg-white/5 hover:bg-white/10"
                    }`}
                  >
                    <div className="text-xs font-bold text-white">{t.name}</div>
                    <div className="mt-0.5 text-[11px] font-mono text-cyan-200">{t.entry}</div>
                  </button>
                ))}
              </div>

              <div className="pt-2 text-xs font-bold uppercase tracking-wider text-cyan-300">
                2. Kernel Subsystems
              </div>
              <div className="space-y-1.5">
                {OS_SUBSYSTEMS.map((sub) => (
                  <label
                    key={sub.id}
                    className="flex items-center justify-between rounded-xl border border-white/12 bg-black/25 px-3 py-2 text-xs cursor-pointer hover:border-cyan-400/40"
                  >
                    <span className="text-slate-100">{sub.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(enabledSubsystems[sub.id])}
                      onChange={(e) =>
                        setEnabledSubsystems((prev) => ({
                          ...prev,
                          [sub.id]: e.target.checked,
                        }))
                      }
                      className="accent-cyan-400"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Right Live Kernel Console + Build Actions */}
            <div className="lg:col-span-7 flex flex-col gap-3">
              <div className="flex flex-col flex-1 rounded-[24px] border border-white/18 bg-[#030814]/90 p-4 backdrop-blur-xl shadow-[inset_0_1.5px_0_rgba(255,255,255,0.35),0_16px_36px_rgba(0,0,0,0.45)]">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/12">
                  <div className="flex items-center gap-2">
                    <HardDrive className="h-4 w-4 text-cyan-400" />
                    <span className="text-xs font-bold font-mono text-white">
                      SERIAL CONSOLE · ttyS0 ({osTarget.arch})
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={booting}
                      onClick={handleBootKernel}
                      className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-500 to-cyan-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-md hover:opacity-95 disabled:opacity-50"
                    >
                      <Play className="h-3 w-3" />
                      <span>{booting ? "Booting…" : booted ? "Reboot Kernel" : "Boot Kernel"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBooted(false);
                        setTerminalLines(["MARK-VII KERNEL FORGE // CONSOLE CLEARED"]);
                      }}
                      aria-label="Reset console"
                      className="grid h-7 w-7 place-items-center rounded-full border border-white/15 bg-white/8 text-slate-300 hover:text-white"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Terminal Log Output */}
                <div className="my-3 h-[230px] overflow-y-auto rounded-xl bg-black/45 p-3 font-mono text-[11px] leading-relaxed text-cyan-100 space-y-1">
                  {terminalLines.map((line, i) => (
                    <div
                      key={`${i}-${line}`}
                      className={
                        line.startsWith("root@stark-os")
                          ? "text-emerald-300 font-semibold"
                          : line.startsWith("[")
                          ? "text-sky-300"
                          : "text-slate-200"
                      }
                    >
                      {line}
                    </div>
                  ))}
                  <div ref={termEndRef} />
                </div>

                {/* Quick Command Pills + Input */}
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {["neofetch", "uname -a", "memmap", "ps", "irq", "ls /dev", "dmesg"].map(
                      (c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => runShellCommand(c)}
                          className="rounded-full border border-white/15 bg-white/8 px-2.5 py-0.5 text-[10px] font-mono text-cyan-200 hover:bg-cyan-500/20"
                        >
                          {c}
                        </button>
                      )
                    )}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      runShellCommand(shellCmd);
                    }}
                    className="flex items-center gap-2"
                  >
                    <span className="font-mono text-xs text-emerald-400 shrink-0">
                      root@stark-os:~#
                    </span>
                    <input
                      type="text"
                      value={shellCmd}
                      onChange={(e) => setShellCmd(e.target.value)}
                      placeholder="Enter kernel shell command (e.g. memmap, ps, neofetch)..."
                      className="flex-1 rounded-xl border border-white/15 bg-black/35 px-3 py-1.5 text-xs font-mono text-white outline-none focus:border-cyan-400"
                    />
                  </form>
                </div>
              </div>

              {/* Synthesis Buttons */}
              <div className="rounded-[24px] border border-cyan-400/30 bg-gradient-to-br from-blue-600/20 to-cyan-500/10 p-4 backdrop-blur-xl shadow-[inset_0_1.5px_0_rgba(255,255,255,0.45)] flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => triggerOsSynthesis(false)}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-blue-500 to-blue-700 py-2.5 px-4 text-xs font-bold text-white shadow-[0_4px_16px_rgba(37,99,235,0.45)] hover:opacity-95 active:scale-95 transition-all"
                >
                  <Zap className="h-3.5 w-3.5" />
                  <span>Build Multi-File Kernel &amp; Makefile</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerOsSynthesis(true)}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-full border border-white/25 bg-white/10 py-2.5 px-4 text-xs font-semibold text-white hover:bg-white/20 active:scale-95 transition-all"
                >
                  <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
                  <span>Launch Liquid-Glass OS Desktop</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
