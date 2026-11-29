import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AudioLines,
  Camera,
  ChevronDown,
  ChevronUp,
  Globe,
  Loader2,
  Mic,
  MicOff,
  Orbit,
  Play,
  Send,
  SlidersHorizontal,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ACOUSTIC_ENVIRONMENTS,
  AcousticEnvironment,
  AcousticEnvironmentId,
  FrontlineRole,
} from '../data/environments';
import {
  LANGUAGE_GROUPS,
  LANGUAGE_OPTIONS,
  LanguageOption,
  VOICE_PERSONAS,
  VoicePersona,
} from '../data/languages';
import { DEMO_SCRIPT_TURNS, DemoTurnSpec } from '../data/seed';
import { AccountRecord, SentimentType } from '../types';

export interface ThreeKioskStageProps {
  activeAccount: AccountRecord | null;
  voicePersona: VoicePersona;
  selectedLanguage: LanguageOption;
  environment: AcousticEnvironment;
  frontlineRole: FrontlineRole;
  micActive: boolean;
  micLevel: number;
  isSpeaking: boolean;
  isProcessing: boolean;
  noiseEnabled: boolean;
  escalated: boolean;
  sentiment: SentimentType;
  detectedLanguage: string;
  lastAgentReply: string;
  lastAgentGloss: string;
  lastKbCitations: string[];
  liveStepStatus: string | null;
  interimSpeech: string;
  pendingApprovalsCount: number;
  onSendUtterance: (text: string) => void;
  onToggleMic: () => void;
  onInterrupt: () => void;
  onVoiceChange: (voiceId: string) => void;
  onLanguageChange: (langId: string) => void;
  onEnvironmentChange: (envId: AcousticEnvironmentId) => void;
  onTestVoice: () => void;
  onOpenPersonalization: (tab?: 'voice' | 'safety') => void;
  isRecordingClip: boolean;
  recordingSeconds: number;
  isTranscribing: boolean;
  onToggleTranscribeRecording: () => void;
  onRunDemoTurn: (turn: DemoTurnSpec) => void;
  onSwitchToConsole: () => void;
}

type CameraPresetKey = 'kiosk' | 'portrait' | 'visor' | 'wide';

const CAMERA_PRESETS: Record<
  CameraPresetKey,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  kiosk: { label: 'Kiosk 3/4', pos: [2.75, 2.25, 3.65], target: [0, 1.38, 0] },
  portrait: { label: 'Portrait', pos: [0.05, 1.85, 3.25], target: [0, 1.52, 0] },
  visor: { label: 'Visor Close', pos: [0.55, 1.88, 1.95], target: [0, 1.66, 0.1] },
  wide: { label: 'Wide Studio', pos: [-3.9, 2.95, 4.95], target: [0.2, 1.25, 0] },
};

function createFloorGridTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0c1322';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle metallic brushed horizontal streaks
  for (let i = 0; i < 420; i++) {
    const y = (i * 17) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(148, 163, 184, 0.025)' : 'rgba(15, 23, 42, 0.04)';
    ctx.fillRect(0, y, 512, 1);
  }

  // Architectural precision grid lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.11)';
  ctx.lineWidth = 1;
  const step = 64;
  for (let x = 0; x <= 512; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  for (let y = 0; y <= 512; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Subtle cross ticks at intersections
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  for (let x = 0; x <= 512; x += step * 2) {
    for (let y = 0; y <= 512; y += step * 2) {
      ctx.beginPath();
      ctx.moveTo(x - 5, y);
      ctx.lineTo(x + 5, y);
      ctx.moveTo(x, y - 5);
      ctx.lineTo(x, y + 5);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  grad.addColorStop(0, 'rgba(2, 6, 23, 0.86)');
  grad.addColorStop(0.55, 'rgba(2, 6, 23, 0.38)');
  grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function paintHologramCanvas(
  ctx: CanvasRenderingContext2D,
  params: {
    mobile: string;
    customerName: string;
    barred: boolean;
    billStatus: string;
    billAmount: string;
    voiceName: string;
    voiceGender: string;
    languageLabel: string;
    sentiment: string;
    kbCitations: string[];
    accentHex: string;
    statusLine: string;
  }
) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;

  ctx.fillStyle = '#091120';
  ctx.fillRect(0, 0, w, h);

  // Outer precision border
  ctx.strokeStyle = params.accentHex;
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  // Header bar
  ctx.fillStyle = '#111c33';
  ctx.fillRect(14, 14, w - 28, 66);

  ctx.fillStyle = params.accentHex;
  ctx.font = 'bold 24px "IBM Plex Mono", monospace';
  ctx.fillText('BHARATTEL KIOSK · VAANIDESK 3D', 32, 56);

  // Status badge on right of header
  ctx.fillStyle = params.barred ? '#ef4444' : '#10b981';
  ctx.font = 'bold 22px "IBM Plex Mono", monospace';
  const statusTag = params.barred ? 'BARRED' : 'ACTIVE';
  ctx.fillText(statusTag, w - 138, 56);

  // Subscriber row
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 18px "DM Sans", sans-serif';
  ctx.fillText('SUBSCRIBER LINE', 32, 118);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px "IBM Plex Mono", monospace';
  ctx.fillText(params.mobile, 32, 158);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 20px "DM Sans", sans-serif';
  ctx.fillText(`${params.customerName}  ·  ${params.billStatus} ${params.billAmount}`, 32, 192);

  // Divider
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(32, 218);
  ctx.lineTo(w - 32, 218);
  ctx.stroke();

  // Voice & Language Grid
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 17px "DM Sans", sans-serif';
  ctx.fillText('VOICE PERSONA', 32, 252);
  ctx.fillText('ACTIVE LANGUAGE', 310, 252);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`${params.voiceName} (${params.voiceGender})`, 32, 286);
  ctx.fillText(params.languageLabel.slice(0, 22), 310, 286);

  // Sentiment & KB Grounding
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 17px "DM Sans", sans-serif';
  ctx.fillText('SENTIMENT', 32, 336);
  ctx.fillText('KB GROUNDING', 310, 336);

  ctx.fillStyle =
    params.sentiment === 'angry'
      ? '#f87171'
      : params.sentiment === 'frustrated'
      ? '#fbbf24'
      : '#34d399';
  ctx.font = 'bold 23px "IBM Plex Mono", monospace';
  ctx.fillText(params.sentiment.toUpperCase(), 32, 370);

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 22px "IBM Plex Mono", monospace';
  ctx.fillText(
    params.kbCitations.length > 0 ? params.kbCitations.join(' · ') : 'KB-001..KB-005 READY',
    310,
    370
  );

  // Live telemetry footer
  ctx.fillStyle = '#0f1b30';
  ctx.fillRect(28, h - 78, w - 56, 48);
  ctx.fillStyle = params.accentHex;
  ctx.font = '600 19px "IBM Plex Mono", monospace';
  ctx.fillText(params.statusLine.slice(0, 44), 44, h - 47);
}

export const ThreeKioskStage: React.FC<ThreeKioskStageProps> = ({
  activeAccount,
  voicePersona,
  selectedLanguage,
  environment,
  frontlineRole,
  micActive,
  micLevel,
  isSpeaking,
  isProcessing,
  noiseEnabled,
  escalated,
  sentiment,
  detectedLanguage,
  lastAgentReply,
  lastAgentGloss,
  lastKbCitations,
  liveStepStatus,
  interimSpeech,
  pendingApprovalsCount,
  onSendUtterance,
  onToggleMic,
  onInterrupt,
  onVoiceChange,
  onLanguageChange,
  onEnvironmentChange,
  onTestVoice,
  onOpenPersonalization,
  isRecordingClip,
  recordingSeconds,
  isTranscribing,
  onToggleTranscribeRecording,
  onRunDemoTurn,
  onSwitchToConsole,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [controlsOpen, setControlsOpen] = useState(true);
  const [activePreset, setActivePreset] = useState<CameraPresetKey>('kiosk');
  const [autoOrbit, setAutoOrbit] = useState(true);
  const autoOrbitRef = useRef(true);
  const [draft, setDraft] = useState('');
  const [webglLost, setWebglLost] = useState(false);

  useEffect(() => {
    autoOrbitRef.current = autoOrbit;
  }, [autoOrbit]);

  // Live reactive refs read inside Three.js animation loop (avoids re-mounting scene)
  const liveStateRef = useRef({
    micActive,
    micLevel,
    isSpeaking,
    isProcessing,
    noiseEnabled,
    escalated,
    sentiment,
    voiceGender: voicePersona.gender,
    accentHex: voicePersona.accentHex,
    rimHex: environment.rimHex,
  });

  useEffect(() => {
    liveStateRef.current = {
      micActive,
      micLevel,
      isSpeaking,
      isProcessing,
      noiseEnabled,
      escalated,
      sentiment,
      voiceGender: voicePersona.gender,
      accentHex: voicePersona.accentHex,
      rimHex: environment.rimHex,
    };
  }, [
    micActive,
    micLevel,
    isSpeaking,
    isProcessing,
    noiseEnabled,
    escalated,
    sentiment,
    voicePersona.gender,
    voicePersona.accentHex,
    environment.rimHex,
  ]);

  // Ref for triggering camera preset transition inside Three.js loop
  const cameraTransitionRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(...CAMERA_PRESETS.kiosk.pos),
    target: new THREE.Vector3(...CAMERA_PRESETS.kiosk.target),
  });

  // Hologram canvas ref so React state updates redraw texture cleanly
  const holoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const holoTextureRef = useRef<THREE.CanvasTexture | null>(null);

  // Redraw kiosk hologram display whenever live call/persona/language changes
  useEffect(() => {
    const canvas = holoCanvasRef.current;
    const texture = holoTextureRef.current;
    if (!canvas || !texture) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const formattedMobile = activeAccount
      ? `${activeAccount.mobile_number.slice(0, 5)}-${activeAccount.mobile_number.slice(5)}`
      : '98765-43210';

    const statusLine = escalated
      ? 'SUPERVISOR HAND-OFF ACTIVE'
      : isSpeaking
      ? `HUMAN VOICE · ${voicePersona.name.toUpperCase()} LIVE`
      : isProcessing
      ? (liveStepStatus || 'RESOLVING INTENT & ACTIONS').toUpperCase()
      : micActive
      ? 'LISTENING · MID-SENTENCE CODE-SWITCH'
      : noiseEnabled
      ? `${environment.shortLabel.toUpperCase()} NOISE (${environment.ambientDb} dB)`
      : `${frontlineRole.shortLabel.toUpperCase()} · HUMAN-IN-CONTROL`;

    paintHologramCanvas(ctx, {
      mobile: formattedMobile,
      customerName: activeAccount?.customer_name || 'Rajesh Sharma',
      barred: Boolean(activeAccount?.barred),
      billStatus: activeAccount?.bill_status || 'OVERDUE',
      billAmount: activeAccount?.bill_amount ? `₹${activeAccount.bill_amount.toFixed(2)}` : '',
      voiceName: voicePersona.name,
      voiceGender: voicePersona.gender === 'female' ? 'Female' : 'Male',
      languageLabel:
        selectedLanguage.code === 'auto'
          ? detectedLanguage !== 'Ready'
            ? `Auto (${detectedLanguage})`
            : 'Auto-Detect (30+)'
          : selectedLanguage.label,
      sentiment,
      kbCitations: lastKbCitations,
      accentHex: voicePersona.accentHex,
      statusLine,
    });
    texture.needsUpdate = true;
  }, [
    activeAccount,
    voicePersona,
    selectedLanguage,
    environment,
    frontlineRole,
    detectedLanguage,
    sentiment,
    lastKbCitations,
    escalated,
    isSpeaking,
    isProcessing,
    micActive,
    noiseEnabled,
    liveStepStatus,
  ]);

  // 'H' keyboard shortcut for collapsing/showing bottom control dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() === 'h' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        setControlsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handlePresetClick = (key: CameraPresetKey) => {
    setActivePreset(key);
    const preset = CAMERA_PRESETS[key];
    cameraTransitionRef.current.pos.set(...preset.pos);
    cameraTransitionRef.current.target.set(...preset.target);
    cameraTransitionRef.current.active = true;
  };

  // Main Three.js WebGL Studio Lifecycle
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // 1. Software WebGL detection (via renderer string, never UA)
    const probeCanvas = document.createElement('canvas');
    const probeGl =
      (probeCanvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (probeCanvas.getContext('webgl') as WebGLRenderingContext | null);
    let isSoftwareGl = false;
    if (probeGl) {
      const dbg = probeGl.getExtension('WEBGL_debug_renderer_info');
      const rendererStr = dbg ? String(probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      isSoftwareGl = /swiftshader|llvmpipe|software|mesa offscreen|angle.*basic/i.test(rendererStr);
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    const onContextRestored = () => {
      setWebglLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

    // 2. Scene, Fog, PMREM RoomEnvironment
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#090f1d');
    scene.fog = new THREE.FogExp2('#090f1d', 0.055);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.72;
    pmremGenerator.dispose();

    // 3. Camera & OrbitControls
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 80);
    camera.position.set(...CAMERA_PRESETS.kiosk.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 1.65;
    controls.maxDistance = 8.2;
    controls.minPolarAngle = Math.PI * 0.12;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.target.set(...CAMERA_PRESETS.kiosk.target);
    controls.update();

    if (isSoftwareGl) {
      autoOrbitRef.current = false;
      setAutoOrbit(false);
    }

    const cancelTransition = () => {
      cameraTransitionRef.current.active = false;
      if (autoOrbitRef.current) {
        autoOrbitRef.current = false;
        setAutoOrbit(false);
      }
    };
    controls.addEventListener('start', cancelTransition);

    // 4. Three-point architectural lighting (warm key, cool fill/rim, hemisphere)
    const hemiLight = new THREE.HemisphereLight('#dbeafe', '#1e293b', 0.7);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff5e6', 2.4);
    keyLight.position.set(4.5, 6.2, 4.2);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 18;
      keyLight.shadow.camera.left = -4.5;
      keyLight.shadow.camera.right = 4.5;
      keyLight.shadow.camera.top = 4.5;
      keyLight.shadow.camera.bottom = -4.5;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#60a5fa', 1.35);
    rimLight.position.set(-4.2, 3.8, -3.5);
    scene.add(rimLight);

    const accentPointLight = new THREE.PointLight('#2563eb', 1.8, 7.5, 1.6);
    accentPointLight.position.set(0, 1.65, 1.15);
    scene.add(accentPointLight);

    // 5. Studio Floor & Soft Contact Shadow (y = 0)
    const floorTex = createFloorGridTexture();
    floorTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.72,
      metalness: 0.25,
    });
    const floorMesh = new THREE.Mesh(new THREE.CircleGeometry(18, 64), floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0;
    floorMesh.receiveShadow = !isSoftwareGl;
    scene.add(floorMesh);

    const shadowTex = createContactShadowTexture();
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 3.4),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.004;
    scene.add(contactShadow);

    // 6. Kiosk Pedestal (LatheGeometry grounded strictly at y = 0)
    const pedestalGroup = new THREE.Group();
    scene.add(pedestalGroup);

    const lathePoints = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(1.06, 0.0),
      new THREE.Vector2(1.06, 0.08),
      new THREE.Vector2(0.92, 0.14),
      new THREE.Vector2(0.76, 0.18),
      new THREE.Vector2(0.58, 0.24),
      new THREE.Vector2(0.54, 0.76),
      new THREE.Vector2(0.64, 0.84),
      new THREE.Vector2(0.62, 0.92),
      new THREE.Vector2(0.001, 0.92),
    ];
    const pedestalGeo = new THREE.LatheGeometry(lathePoints, 48);
    const darkTitaniumMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      metalness: 0.72,
      roughness: 0.34,
    });
    const pedestalMesh = new THREE.Mesh(pedestalGeo, darkTitaniumMat);
    pedestalMesh.castShadow = !isSoftwareGl;
    pedestalMesh.receiveShadow = !isSoftwareGl;
    pedestalGroup.add(pedestalMesh);

    const brushedAluminumMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      metalness: 0.88,
      roughness: 0.22,
    });
    const pedestalTrimRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.635, 0.018, 16, 64),
      brushedAluminumMat
    );
    pedestalTrimRing.rotation.x = Math.PI / 2;
    pedestalTrimRing.position.y = 0.88;
    pedestalGroup.add(pedestalTrimRing);

    const glowRingMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: new THREE.Color('#2563eb'),
      emissiveIntensity: 1.8,
      roughness: 0.2,
      metalness: 0.1,
    });
    const statusGlowRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.022, 16, 72),
      glowRingMat
    );
    statusGlowRing.rotation.x = Math.PI / 2;
    statusGlowRing.position.y = 0.12;
    pedestalGroup.add(statusGlowRing);

    // 7. Composite 12+ Part 3D Voice Agent Bust (adapts subtly to Female vs Male persona)
    const avatarRoot = new THREE.Group();
    avatarRoot.position.set(0, 0.96, 0);
    scene.add(avatarRoot);

    const chassisMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      metalness: 0.32,
      roughness: 0.26,
    });
    const matteFabricMat = new THREE.MeshStandardMaterial({
      color: '#172033',
      metalness: 0.08,
      roughness: 0.78,
    });
    const visorGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#070d19',
      metalness: 0.18,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });
    const accentEmissiveMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: new THREE.Color(liveStateRef.current.accentHex),
      emissiveIntensity: 1.9,
      roughness: 0.18,
      metalness: 0.15,
    });

    // Part 1: Lower Torso Jacket
    const torsoGroup = new THREE.Group();
    avatarRoot.add(torsoGroup);

    const torsoCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.36, 0.48, 32),
      matteFabricMat
    );
    torsoCore.position.y = 0.24;
    torsoCore.castShadow = !isSoftwareGl;
    torsoGroup.add(torsoCore);

    // Part 2: Sculpted Ceramic Chest Armor Plate
    const chestPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.305, 0.315, 0.26, 28, 1, false, -Math.PI * 0.45, Math.PI * 0.9),
      chassisMat
    );
    chestPlate.position.set(0, 0.33, 0.02);
    torsoGroup.add(chestPlate);

    // Part 3 & 4: Articulated Shoulder Pauldrons (scale wider for Male, sleeker for Female)
    const shoulderGeo = new THREE.SphereGeometry(0.165, 24, 18);
    const leftShoulder = new THREE.Mesh(shoulderGeo, chassisMat);
    leftShoulder.position.set(-0.34, 0.38, 0);
    leftShoulder.scale.set(1.05, 0.85, 0.92);
    torsoGroup.add(leftShoulder);

    const rightShoulder = new THREE.Mesh(shoulderGeo, chassisMat);
    rightShoulder.position.set(0.34, 0.38, 0);
    rightShoulder.scale.set(1.05, 0.85, 0.92);
    torsoGroup.add(rightShoulder);

    // Part 5: Illuminated Collar Rim
    const collarRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.19, 0.014, 12, 48),
      accentEmissiveMat
    );
    collarRing.rotation.x = Math.PI / 2;
    collarRing.position.y = 0.49;
    torsoGroup.add(collarRing);

    // Part 6: 9-Bar Chest Audio-Reactive Voice Equalizer Matrix
    const chestBars: THREE.Mesh[] = [];
    const chestBarGeo = new THREE.BoxGeometry(0.018, 0.09, 0.018);
    for (let i = 0; i < 9; i++) {
      const bar = new THREE.Mesh(chestBarGeo, accentEmissiveMat);
      bar.position.set((i - 4) * 0.032, 0.32, 0.33);
      torsoGroup.add(bar);
      chestBars.push(bar);
    }

    // Part 7: Articulated Neck Column
    const neckMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.11, 0.17, 24),
      darkTitaniumMat
    );
    neckMesh.position.y = 0.56;
    avatarRoot.add(neckMesh);

    // Part 8: Head Assembly (pivots smoothly when listening/speaking)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.77, 0);
    avatarRoot.add(headGroup);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.245, 36, 28), chassisMat);
    cranium.scale.set(0.95, 1.08, 0.98);
    cranium.castShadow = !isSoftwareGl;
    headGroup.add(cranium);

    // Female Crown / Sculpted Hair Contour (visible smoothly when Female voice active)
    const femaleCrownGroup = new THREE.Group();
    const crownHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.225, 0.038, 16, 40, Math.PI * 1.25),
      darkTitaniumMat
    );
    crownHalo.position.set(0, 0.07, -0.05);
    crownHalo.rotation.z = -Math.PI * 0.125;
    crownHalo.rotation.x = -0.35;
    femaleCrownGroup.add(crownHalo);

    const crownAccent = new THREE.Mesh(
      new THREE.TorusGeometry(0.23, 0.01, 10, 40, Math.PI * 0.9),
      accentEmissiveMat
    );
    crownAccent.position.set(0, 0.11, -0.02);
    crownAccent.rotation.z = Math.PI * 0.05;
    crownAccent.rotation.x = -0.2;
    femaleCrownGroup.add(crownAccent);
    headGroup.add(femaleCrownGroup);

    // Male Angular Brow / Crest (visible smoothly when Male voice active)
    const maleCrestGroup = new THREE.Group();
    const crestPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.06, 0.34),
      darkTitaniumMat
    );
    crestPlate.position.set(0, 0.23, -0.01);
    maleCrestGroup.add(crestPlate);

    const jawTrim = new THREE.Mesh(
      new THREE.TorusGeometry(0.19, 0.018, 12, 32, Math.PI * 0.85),
      darkTitaniumMat
    );
    jawTrim.rotation.x = Math.PI / 2;
    jawTrim.rotation.z = Math.PI * 0.08;
    jawTrim.position.set(0, -0.14, 0.03);
    maleCrestGroup.add(jawTrim);
    headGroup.add(maleCrestGroup);

    // Part 9: Curved Optical Face Visor
    const visorMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.232, 32, 24, -Math.PI * 0.34, Math.PI * 0.68, Math.PI * 0.28, Math.PI * 0.44),
      visorGlassMat
    );
    visorMesh.position.set(0, -0.005, 0.035);
    visorMesh.rotation.y = Math.PI / 2;
    headGroup.add(visorMesh);

    // Part 10: Expressive Glowing Eyes (blink periodically & react to sentiment)
    const eyeGeo = new THREE.CapsuleGeometry(0.019, 0.034, 8, 16);
    const leftEye = new THREE.Mesh(eyeGeo, accentEmissiveMat);
    leftEye.rotation.z = Math.PI / 2;
    leftEye.position.set(-0.075, 0.03, 0.238);
    headGroup.add(leftEye);

    const rightEye = new THREE.Mesh(eyeGeo, accentEmissiveMat);
    rightEye.rotation.z = Math.PI / 2;
    rightEye.position.set(0.075, 0.03, 0.238);
    headGroup.add(rightEye);

    // Subtle acoustic mouth wave strip on visor
    const mouthStrip = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.01, 0.068, 6, 12),
      accentEmissiveMat
    );
    mouthStrip.rotation.z = Math.PI / 2;
    mouthStrip.position.set(0, -0.058, 0.242);
    headGroup.add(mouthStrip);

    // Part 11 & 12: Telecom Agent Headset (Curved Band + Dual Aluminum Earcups + Boom Mic)
    const headbandCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.245, 0.01, 0),
      new THREE.Vector3(-0.22, 0.22, 0),
      new THREE.Vector3(0, 0.295, 0),
      new THREE.Vector3(0.22, 0.22, 0),
      new THREE.Vector3(0.245, 0.01, 0),
    ]);
    const headbandMesh = new THREE.Mesh(
      new THREE.TubeGeometry(headbandCurve, 32, 0.014, 10, false),
      brushedAluminumMat
    );
    headGroup.add(headbandMesh);

    const earcupGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.045, 24);
    const leftEar = new THREE.Mesh(earcupGeo, brushedAluminumMat);
    leftEar.rotation.z = Math.PI / 2;
    leftEar.position.set(-0.252, 0.005, 0);
    headGroup.add(leftEar);

    const rightEar = new THREE.Mesh(earcupGeo, brushedAluminumMat);
    rightEar.rotation.z = Math.PI / 2;
    rightEar.position.set(0.252, 0.005, 0);
    headGroup.add(rightEar);

    const boomCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.255, -0.02, 0.02),
      new THREE.Vector3(0.24, -0.085, 0.16),
      new THREE.Vector3(0.11, -0.095, 0.27),
    ]);
    const boomMesh = new THREE.Mesh(
      new THREE.TubeGeometry(boomCurve, 20, 0.007, 8, false),
      darkTitaniumMat
    );
    headGroup.add(boomMesh);

    const micTip = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 12), accentEmissiveMat);
    micTip.position.set(0.11, -0.095, 0.27);
    headGroup.add(micTip);

    // 8. InstancedMesh 48-Pillar 3D Acoustic Equalizer Ring around Pedestal
    const EQ_COUNT = 48;
    const eqGeo = new THREE.BoxGeometry(0.048, 1, 0.048);
    eqGeo.translate(0, 0.5, 0); // pivot at bottom y = 0
    const eqMat = new THREE.MeshStandardMaterial({
      color: '#60a5fa',
      emissive: new THREE.Color('#2563eb'),
      emissiveIntensity: 1.2,
      roughness: 0.25,
      metalness: 0.5,
    });
    const eqInstanced = new THREE.InstancedMesh(eqGeo, eqMat, EQ_COUNT);
    eqInstanced.frustumCulled = false;
    scene.add(eqInstanced);

    const eqHeights = new Float32Array(EQ_COUNT).fill(0.12);

    // 9. Dual Tilted Orbital Telemetry Rings + Orbiting Satellite Beacons
    const orbitGroup = new THREE.Group();
    orbitGroup.position.set(0, 1.52, 0);
    scene.add(orbitGroup);

    const orbitRingA = new THREE.Mesh(
      new THREE.TorusGeometry(0.92, 0.008, 12, 96),
      brushedAluminumMat
    );
    orbitRingA.rotation.set(Math.PI * 0.36, 0.2, 0);
    orbitGroup.add(orbitRingA);

    const satGeo = new THREE.SphereGeometry(0.03, 14, 14);
    const satA1 = new THREE.Mesh(satGeo, accentEmissiveMat);
    satA1.position.set(0.92, 0, 0);
    orbitRingA.add(satA1);

    const satA2 = new THREE.Mesh(satGeo, brushedAluminumMat);
    satA2.position.set(-0.92, 0, 0);
    satA2.scale.setScalar(0.75);
    orbitRingA.add(satA2);

    const orbitRingB = new THREE.Mesh(
      new THREE.TorusGeometry(1.06, 0.006, 12, 96),
      accentEmissiveMat
    );
    orbitRingB.rotation.set(-Math.PI * 0.28, -0.35, 0.4);
    orbitGroup.add(orbitRingB);

    const satB1 = new THREE.Mesh(satGeo, accentEmissiveMat);
    satB1.position.set(-1.06, 0, 0);
    satB1.scale.setScalar(1.1);
    orbitRingB.add(satB1);

    // 9b. 3-Wave Expanding Acoustic Floor Pulse Ripples
    const PULSE_RING_COUNT = 3;
    const pulseRingGeo = new THREE.RingGeometry(0.95, 1.03, 64);
    const pulseRings: THREE.Mesh[] = [];
    const pulseRingMats: THREE.MeshBasicMaterial[] = [];
    for (let i = 0; i < PULSE_RING_COUNT; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: liveStateRef.current.accentHex,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const ring = new THREE.Mesh(pulseRingGeo, mat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.022 + i * 0.002;
      scene.add(ring);
      pulseRings.push(ring);
      pulseRingMats.push(mat);
    }

    // 9c. 72 Instanced Floating Ambient Telemetry Motes (zero per-frame GC)
    const MOTE_COUNT = 72;
    const moteGeo = new THREE.OctahedronGeometry(0.022, 0);
    const moteMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      emissive: new THREE.Color(liveStateRef.current.accentHex),
      emissiveIntensity: 1.5,
      roughness: 0.25,
      metalness: 0.2,
    });
    const moteInstanced = new THREE.InstancedMesh(moteGeo, moteMat, MOTE_COUNT);
    moteInstanced.frustumCulled = false;
    scene.add(moteInstanced);

    const moteAngles = new Float32Array(MOTE_COUNT);
    const moteRadii = new Float32Array(MOTE_COUNT);
    const moteHeights = new Float32Array(MOTE_COUNT);
    const moteSpeeds = new Float32Array(MOTE_COUNT);
    const moteScales = new Float32Array(MOTE_COUNT);
    for (let i = 0; i < MOTE_COUNT; i++) {
      const seed = (i * 1.6180339887) % 1;
      const seed2 = ((i * 7 + 3) * 0.6180339) % 1;
      moteAngles[i] = (i / MOTE_COUNT) * Math.PI * 2 + seed * 1.4;
      moteRadii[i] = 1.45 + seed * 1.75;
      moteHeights[i] = 0.2 + seed2 * 2.75;
      moteSpeeds[i] = 0.14 + (i % 5) * 0.045;
      moteScales[i] = 0.55 + seed * 0.9;
    }

    // 9d. THREE.AnimationMixer Procedural Idle Sway Clip on Avatar Bust
    const avatarMixer = new THREE.AnimationMixer(avatarRoot);
    const swayTrack = new THREE.NumberKeyframeTrack(
      '.rotation[z]',
      [0, 2.4, 4.8, 7.2, 9.6],
      [0, 0.028, 0, -0.028, 0],
      THREE.InterpolateSmooth
    );
    const idleClip = new THREE.AnimationClip('KioskIdleSway', 9.6, [swayTrack]);
    const idleAction = avatarMixer.clipAction(idleClip);
    idleAction.setLoop(THREE.LoopRepeat, Infinity);
    idleAction.play();

    // 10. Angled 3D Kiosk Hologram Display Panel (with live CanvasTexture + Scanner Sweep)
    const holoCanvas = document.createElement('canvas');
    holoCanvas.width = 640;
    holoCanvas.height = 460;
    holoCanvasRef.current = holoCanvas;
    const holoTex = new THREE.CanvasTexture(holoCanvas);
    holoTex.colorSpace = THREE.SRGBColorSpace;
    holoTextureRef.current = holoTex;

    // Initial paint immediately so frame 0 is populated
    const initCtx = holoCanvas.getContext('2d');
    if (initCtx) {
      paintHologramCanvas(initCtx, {
        mobile: activeAccount
          ? `${activeAccount.mobile_number.slice(0, 5)}-${activeAccount.mobile_number.slice(5)}`
          : '98765-43210',
        customerName: activeAccount?.customer_name || 'Rajesh Sharma',
        barred: Boolean(activeAccount?.barred),
        billStatus: activeAccount?.bill_status || 'OVERDUE',
        billAmount: activeAccount?.bill_amount ? `₹${activeAccount.bill_amount.toFixed(2)}` : '',
        voiceName: voicePersona.name,
        voiceGender: voicePersona.gender === 'female' ? 'Female' : 'Male',
        languageLabel:
          selectedLanguage.code === 'auto' ? 'Auto-Detect (30+)' : selectedLanguage.label,
        sentiment,
        kbCitations: lastKbCitations,
        accentHex: voicePersona.accentHex,
        statusLine: 'KIOSK READY · ZERO-HALLUCINATION KB',
      });
      holoTex.needsUpdate = true;
    }

    const holoStandGroup = new THREE.Group();
    holoStandGroup.position.set(1.48, 0, -0.25);
    holoStandGroup.rotation.y = -0.42;
    scene.add(holoStandGroup);

    const holoBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.28, 0.07, 24),
      darkTitaniumMat
    );
    holoBase.position.y = 0.035;
    holoStandGroup.add(holoBase);

    const holoPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.038, 1.05, 16),
      brushedAluminumMat
    );
    holoPole.position.y = 0.56;
    holoStandGroup.add(holoPole);

    // Levitating hologram panel sub-group
    const holoPanelGroup = new THREE.Group();
    holoPanelGroup.position.set(0, 1.38, 0);
    holoStandGroup.add(holoPanelGroup);

    const holoFrame = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.86, 0.045),
      darkTitaniumMat
    );
    holoFrame.castShadow = !isSoftwareGl;
    holoPanelGroup.add(holoFrame);

    const holoScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.12, 0.8),
      new THREE.MeshBasicMaterial({ map: holoTex })
    );
    holoScreen.position.set(0, 0, 0.025);
    holoPanelGroup.add(holoScreen);

    const holoScanMat = new THREE.MeshBasicMaterial({
      color: liveStateRef.current.accentHex,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const holoScanBeam = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 0.042), holoScanMat);
    holoScanBeam.position.set(0, 0, 0.029);
    holoPanelGroup.add(holoScanBeam);

    // Pre-allocated math helpers outside render loop (zero per-frame GC)
    const _dummyPos = new THREE.Vector3();
    const _dummyScale = new THREE.Vector3();
    const _dummyQuat = new THREE.Quaternion();
    const _dummyEuler = new THREE.Euler();
    const _dummyMat = new THREE.Matrix4();
    const _targetAccentColor = new THREE.Color();
    const _currentAccentColor = new THREE.Color(liveStateRef.current.accentHex);

    // ResizeObserver for crisp layout sync
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 320);
        const h = Math.max(entry.contentRect.height, 320);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
    resizeObserver.observe(container);

    // Software-WebGL fenceSync + cooldown frame pacing
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const hasFenceSync = typeof gl.fenceSync === 'function';
    let disposed = false;
    let rafId = 0;
    let timerId: number | null = null;

    const afterDraw = (next: () => void) => {
      if (disposed) return;
      if (!isSoftwareGl || !hasFenceSync) {
        rafId = requestAnimationFrame(next);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        if (sync && gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED) {
          timerId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          timerId = window.setTimeout(next, 80);
        }
      };
      timerId = window.setTimeout(poll, 5);
    };

    let lastTime = performance.now();
    let elapsed = 0;
    let blinkTimer = 2.4;
    let wavePhase = 0;
    let scanPhase = 0;

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      const st = liveStateRef.current;

      // Advance THREE.AnimationMixer procedural idle sway
      avatarMixer.update(dt);

      // Smoothly transition accent color (red on escalation, amber on noise standby, persona accent otherwise)
      const desiredHex = st.escalated
        ? '#ef4444'
        : st.isSpeaking
        ? st.accentHex
        : st.micActive
        ? '#10b981'
        : st.noiseEnabled
        ? '#f59e0b'
        : st.accentHex;
      _targetAccentColor.set(desiredHex);
      _currentAccentColor.lerp(_targetAccentColor, 1 - Math.exp(-6 * dt));

      accentEmissiveMat.emissive.copy(_currentAccentColor);
      glowRingMat.emissive.copy(_currentAccentColor);
      glowRingMat.color.copy(_currentAccentColor);
      eqMat.emissive.copy(_currentAccentColor);
      eqMat.color.copy(_currentAccentColor);
      moteMat.emissive.copy(_currentAccentColor);
      holoScanMat.color.copy(_currentAccentColor);
      accentPointLight.color.copy(_currentAccentColor);
      rimLight.color.lerp(_targetAccentColor.set(st.rimHex), 1 - Math.exp(-4 * dt));

      // Adapt silhouette smoothly between Female & Male voice persona
      const isFemale = st.voiceGender === 'female';
      femaleCrownGroup.visible = isFemale;
      maleCrestGroup.visible = !isFemale;

      const targetShoulderX = isFemale ? 0.315 : 0.37;
      const targetShoulderScale = isFemale ? 0.88 : 1.15;
      leftShoulder.position.x = THREE.MathUtils.damp(leftShoulder.position.x, -targetShoulderX, 6, dt);
      rightShoulder.position.x = THREE.MathUtils.damp(rightShoulder.position.x, targetShoulderX, 6, dt);
      const curSS = THREE.MathUtils.damp(leftShoulder.scale.x, targetShoulderScale, 6, dt);
      leftShoulder.scale.set(curSS, curSS * 0.85, 0.92);
      rightShoulder.scale.set(curSS, curSS * 0.85, 0.92);

      // Gentle breathing hover + subtle shoulder breathing rise + attentive listening lean-in
      avatarRoot.position.y = 0.96 + Math.sin(elapsed * 1.9) * 0.02;
      torsoGroup.position.y = Math.sin(elapsed * 1.9 + 0.5) * 0.011;

      const headYawTarget = st.isSpeaking
        ? Math.sin(elapsed * 2.15) * 0.16
        : st.micActive
        ? Math.sin(elapsed * 1.35) * 0.09
        : Math.sin(elapsed * 0.65) * 0.12;
      const headPitchTarget = st.isSpeaking
        ? Math.sin(elapsed * 4.4) * 0.065 + Math.cos(elapsed * 2.1) * 0.025
        : st.isProcessing
        ? -0.09 + Math.sin(elapsed * 3.0) * 0.02
        : st.micActive
        ? 0.045
        : 0.02;
      const headRollTarget = st.micActive
        ? 0.065
        : st.isSpeaking
        ? Math.sin(elapsed * 1.65) * 0.045
        : 0;
      const headLeanZTarget = st.micActive ? 0.036 : st.isSpeaking ? 0.016 : 0;

      headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, headYawTarget, 5, dt);
      headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, headPitchTarget, 5.5, dt);
      headGroup.rotation.z = THREE.MathUtils.damp(headGroup.rotation.z, headRollTarget, 4.5, dt);
      headGroup.position.z = THREE.MathUtils.damp(headGroup.position.z, headLeanZTarget, 5, dt);

      // Natural eye blinking
      blinkTimer -= dt;
      let eyeScaleY = 1;
      if (blinkTimer <= 0) {
        if (blinkTimer > -0.13) {
          eyeScaleY = 0.12;
        } else {
          blinkTimer = 2.6 + (Math.sin(elapsed * 13.7) * 0.5 + 0.5) * 2.4;
        }
      }
      leftEye.scale.x = THREE.MathUtils.damp(leftEye.scale.x, eyeScaleY, 24, dt);
      rightEye.scale.x = THREE.MathUtils.damp(rightEye.scale.x, eyeScaleY, 24, dt);

      // Mouth & chest bars voice reactivity
      const voiceEnergy = st.isSpeaking
        ? 0.65 + Math.abs(Math.sin(elapsed * 11.5) * Math.cos(elapsed * 6.3)) * 0.9
        : st.micActive
        ? Math.max(0.22, Math.min(1.4, st.micLevel * 5.2))
        : st.isProcessing
        ? 0.35 + Math.abs(Math.sin(elapsed * 7.5)) * 0.35
        : 0.12;

      mouthStrip.scale.x = THREE.MathUtils.damp(mouthStrip.scale.x, 0.6 + voiceEnergy * 1.5, 16, dt);
      mouthStrip.scale.y = THREE.MathUtils.damp(mouthStrip.scale.y, 0.85 + voiceEnergy * 0.55, 14, dt);

      // Dynamic key/accent point light pulse tied to voice energy
      accentPointLight.intensity = THREE.MathUtils.damp(
        accentPointLight.intensity,
        1.55 + voiceEnergy * 1.35,
        10,
        dt
      );

      for (let i = 0; i < chestBars.length; i++) {
        const centerDist = Math.abs(i - 4) / 4;
        const env = 1 - centerDist * 0.55;
        const wave = Math.abs(Math.sin(elapsed * (st.isSpeaking ? 9.5 : 4.2) + i * 0.65));
        const targetBarY = Math.max(0.18, (0.2 + voiceEnergy * wave * 1.35) * env);
        chestBars[i].scale.y = THREE.MathUtils.damp(chestBars[i].scale.y, targetBarY, 14, dt);
      }

      // Orbital rings & attached satellite beacons spin faster when speaking/processing
      const ringSpeed = st.isProcessing ? 2.45 : st.isSpeaking ? 1.25 : 0.42;
      orbitRingA.rotation.z += dt * ringSpeed;
      orbitRingB.rotation.z -= dt * ringSpeed * 0.78;
      orbitGroup.position.y = 1.52 + Math.sin(elapsed * 1.3) * 0.032;

      // 3-Wave Expanding Acoustic Floor Pulse Ripples
      const waveRate = st.isSpeaking ? 0.68 : st.micActive ? 0.52 : st.isProcessing ? 0.78 : 0.24;
      wavePhase = (wavePhase + dt * waveRate) % 1;
      for (let i = 0; i < PULSE_RING_COUNT; i++) {
        const p = (wavePhase + i / PULSE_RING_COUNT) % 1;
        const ringScale = 1.0 + p * 1.85;
        pulseRings[i].scale.set(ringScale, ringScale, 1);
        const fade = Math.sin(p * Math.PI) * (1 - p * 0.45);
        const peakOpacity = st.isSpeaking || st.micActive || st.isProcessing ? 0.42 : 0.16;
        pulseRingMats[i].opacity = fade * peakOpacity * (0.75 + Math.min(voiceEnergy, 1) * 0.45);
        pulseRingMats[i].color.copy(_currentAccentColor);
      }

      // 72 Instanced Floating Ambient Telemetry Motes rising & spiraling
      const moteBoost = st.isProcessing ? 2.1 : st.isSpeaking ? 1.45 : 1.0;
      for (let i = 0; i < MOTE_COUNT; i++) {
        moteHeights[i] += dt * moteSpeeds[i] * moteBoost;
        if (moteHeights[i] > 3.1) {
          moteHeights[i] = 0.18;
        }
        const a = moteAngles[i] + elapsed * (0.12 + (i % 4) * 0.03) * (i % 2 === 0 ? 1 : -1);
        const r = moteRadii[i] + Math.sin(elapsed * 0.9 + i) * 0.09;
        const heightFade = Math.sin(((moteHeights[i] - 0.18) / 2.92) * Math.PI);
        const s = moteScales[i] * (0.35 + heightFade * 0.85);

        _dummyPos.set(Math.cos(a) * r, moteHeights[i], Math.sin(a) * r);
        _dummyEuler.set(elapsed * 0.7 + i, elapsed * 0.9 + i * 0.5, 0);
        _dummyQuat.setFromEuler(_dummyEuler);
        _dummyScale.set(s, s, s);
        _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
        moteInstanced.setMatrixAt(i, _dummyMat);
      }
      moteInstanced.instanceMatrix.needsUpdate = true;

      // Hologram panel subtle levitation + continuous horizontal scanner beam sweep
      holoPanelGroup.position.y = 1.38 + Math.sin(elapsed * 1.45) * 0.026;
      holoPanelGroup.rotation.x = Math.sin(elapsed * 0.95) * 0.022;
      const scanSpeed = st.isProcessing ? 1.9 : st.isSpeaking ? 1.15 : 0.62;
      scanPhase += dt * scanSpeed;
      holoScanBeam.position.y = Math.sin(scanPhase) * 0.355;
      holoScanMat.opacity = st.isProcessing ? 0.48 : st.isSpeaking ? 0.34 : 0.22;

      // Update 48 InstancedMesh equalizer pillars around pedestal
      const radius = 1.26;
      for (let i = 0; i < EQ_COUNT; i++) {
        const angle = (i / EQ_COUNT) * Math.PI * 2 + elapsed * 0.18;
        const noiseRipple = st.noiseEnabled ? Math.abs(Math.sin(elapsed * 8.5 + i * 1.7)) * 0.22 : 0;
        const speechWave =
          Math.abs(Math.sin(elapsed * (st.isSpeaking ? 8.2 : 3.4) + i * 0.48)) *
          Math.abs(Math.cos(elapsed * 3.1 - i * 0.25));
        const targetH = Math.max(0.06, 0.08 + voiceEnergy * speechWave * 0.68 + noiseRipple);
        eqHeights[i] = THREE.MathUtils.damp(eqHeights[i], targetH, 10, dt);

        _dummyPos.set(Math.cos(angle) * radius, 0.01, Math.sin(angle) * radius);
        _dummyEuler.set(0, -angle, 0);
        _dummyQuat.setFromEuler(_dummyEuler);
        _dummyScale.set(1, eqHeights[i], 1);
        _dummyMat.compose(_dummyPos, _dummyQuat, _dummyScale);
        eqInstanced.setMatrixAt(i, _dummyMat);
      }
      eqInstanced.instanceMatrix.needsUpdate = true;

      // Smooth damped camera preset transition + optional cinematic auto-orbit
      if (cameraTransitionRef.current.active) {
        controls.autoRotate = false;
        const alpha = 1 - Math.exp(-5.5 * dt);
        camera.position.lerp(cameraTransitionRef.current.pos, alpha);
        controls.target.lerp(cameraTransitionRef.current.target, alpha);
        if (
          camera.position.distanceTo(cameraTransitionRef.current.pos) < 0.015 &&
          controls.target.distanceTo(cameraTransitionRef.current.target) < 0.015
        ) {
          cameraTransitionRef.current.active = false;
        }
      } else {
        controls.autoRotate = autoOrbitRef.current && !isSoftwareGl;
        controls.autoRotateSpeed = 0.72;
      }

      controls.update();
      renderer.render(scene, camera);
      afterDraw(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
      avatarMixer.stopAllAction();
      resizeObserver.disconnect();
      controls.removeEventListener('start', cancelTransition);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry?.dispose();
          const mat = mesh.material;
          if (Array.isArray(mat)) {
            mat.forEach((m) => m.dispose());
          } else if (mat) {
            mat.dispose();
          }
        }
      });

      floorTex.dispose();
      shadowTex.dispose();
      holoTex.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const groupedLanguages = useMemo(() => {
    return LANGUAGE_GROUPS.map((group) => ({
      group,
      items: LANGUAGE_OPTIONS.filter((l) => l.group === group),
    }));
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || isProcessing) return;
    setDraft('');
    onSendUtterance(cleaned);
  };

  return (
    <section
      aria-label="Interactive 3D Voice Agent Kiosk Stage"
      className="relative w-full h-[calc(100vh-104px)] min-h-[560px] bg-[#090f1d] overflow-hidden select-none"
    >
      {/* Unobstructed Full-Viewport WebGL Canvas */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {webglLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/90 text-slate-200 text-sm z-30">
          WebGL context lost — restoring 3D viewport...
        </div>
      )}

      {/* Minimal Top-Left Corner Caption (never blocks center hero) */}
      <div className="pointer-events-none absolute top-4 left-5 z-10 flex flex-col gap-1">
        <div className="flex items-center gap-2.5 text-xs font-mono text-slate-200">
          <span
            className="inline-block w-2 h-2 rounded-full"
            style={{ backgroundColor: escalated ? '#ef4444' : voicePersona.accentHex }}
          />
          <span className="font-semibold tracking-wide text-white">
            {voicePersona.name} · {frontlineRole.shortLabel}
          </span>
          <span className="text-slate-500">|</span>
          <span className="text-sky-300">
            {selectedLanguage.code === 'auto'
              ? detectedLanguage !== 'Ready'
                ? `Auto (${detectedLanguage})`
                : '30+ Languages'
              : selectedLanguage.label}
          </span>
          <span className="text-slate-500">|</span>
          <span className={environment.isNoisy ? 'text-amber-300' : 'text-slate-300'}>
            {environment.shortLabel} ({environment.ambientDb} dB)
          </span>
        </div>
        <div className="text-[11px] font-mono text-slate-400">
          Real-time Tier-2/Tier-3 frontline voice · Drag to orbit · Press H for controls
        </div>
      </div>

      {/* Minimal Top-Right Quick Jump to Console when approvals pending */}
      <div className="absolute top-4 right-5 z-10 flex items-center gap-2">
        {pendingApprovalsCount > 0 && (
          <button
            type="button"
            onClick={onSwitchToConsole}
            className="px-3 py-1.5 rounded-md bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 transition-colors"
          >
            Review Staff Queue ({pendingApprovalsCount})
          </button>
        )}
        <button
          type="button"
          onClick={() => setControlsOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 bg-[#0f172a] text-slate-200 text-xs font-medium hover:bg-slate-800 transition-colors"
        >
          {controlsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          {controlsOpen ? 'Hide Controls' : 'Show Controls'}
        </button>
      </div>

      {/* Live Bilingual Subtitle Line (only shown when agent replied or user speaking) */}
      {(lastAgentReply || interimSpeech || liveStepStatus) && (
        <div
          className={`pointer-events-none absolute left-1/2 -translate-x-1/2 z-10 w-full max-w-3xl px-4 transition-all ${
            controlsOpen ? 'bottom-[156px]' : 'bottom-6'
          }`}
        >
          <div className="rounded-lg border border-slate-700/90 bg-[#0b1324]/95 px-4 py-2.5 text-center">
            {liveStepStatus ? (
              <p className="text-xs font-mono text-sky-300">{liveStepStatus}</p>
            ) : interimSpeech ? (
              <p className="text-xs font-mono text-emerald-300">Listening: &ldquo;{interimSpeech}&rdquo;</p>
            ) : (
              <>
                <p className="text-sm font-medium text-white leading-snug">{lastAgentReply}</p>
                {lastAgentGloss && lastAgentGloss !== lastAgentReply && (
                  <p className="text-xs text-slate-400 mt-1">{lastAgentGloss}</p>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Consolidated Collapsible Bottom Control Dock (Zero backdrop-filter over WebGL) */}
      {controlsOpen && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 w-[calc(100%-24px)] max-w-[1160px] rounded-xl border border-slate-700 bg-[#0f172a]/95 px-4 py-3 text-slate-100 shadow-2xl">
          {/* Row 1: Voice Persona (Male/Female), All Languages, Camera Presets, Voice Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-slate-800">
            <div className="flex flex-wrap items-center gap-3">
              {/* Male & Female Voice Persona Selector */}
              <div className="flex items-center gap-1.5">
                <label className="text-[11px] font-medium text-slate-400" htmlFor="stage3d-voice">
                  Voice
                </label>
                <select
                  id="stage3d-voice"
                  value={voicePersona.id}
                  onChange={(e) => onVoiceChange(e.target.value)}
                  className="bg-slate-900 border border-slate-700 text-slate-100 text-xs rounded-md px-2.5 py-1.5 focus:outline-none focus:border-blue-500"
                >
                  <optgroup label="Female Voices">
                    {VOICE_PERSONAS.filter((v) => v.gender === 'female').map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} (Female · {v.roleLabel})
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Male Voices">
                    {VOICE_PERSONAS.filter((v) => v.gender === 'male').map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} (Male · {v.roleLabel})
                      </option>
                    ))}
                  </optgroup>
                </select>
                <button
                  type="button"
                  onClick={onTestVoice}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700 text-xs font-medium whitespace-nowrap transition-colors"
                >
                  <Play className="w-3 h-3" />
                  Test
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPersonalization('voice')}
                  title="Voice Personalization & Offensive Reply Logic"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700 text-xs font-medium whitespace-nowrap transition-colors"
                >
                  <SlidersHorizontal className="w-3 h-3 text-sky-400" />
                  Personalize
                </button>
              </div>

              {/* All Languages Grouped Selector */}
              <div className="flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <select
                  aria-label="Select conversation language"
                  value={selectedLanguage.code}
                  onChange={(e) => onLanguageChange(e.target.value)}
                  className="bg-slate-900 border border-slate-700 text-slate-100 text-xs rounded-md px-2.5 py-1.5 max-w-[230px] focus:outline-none focus:border-blue-500"
                >
                  {groupedLanguages.map(({ group, items }) => (
                    <optgroup key={group} label={group}>
                      {items.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {lang.label}
                          {lang.nativeName !== lang.label ? ` (${lang.nativeName})` : ''}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            </div>

            {/* Camera Angle Presets + Noise + Mic/Interrupt */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 rounded-md p-0.5">
                <Camera className="w-3.5 h-3.5 text-slate-400 ml-1.5 mr-0.5" />
                {(Object.keys(CAMERA_PRESETS) as CameraPresetKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handlePresetClick(key)}
                    className={`px-2 py-1 text-[11px] font-medium rounded transition-colors ${
                      activePreset === key
                        ? 'bg-blue-700 text-white'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800'
                    }`}
                  >
                    {CAMERA_PRESETS[key].label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setAutoOrbit((prev) => !prev)}
                  title="Toggle continuous 3D studio camera auto-orbit"
                  className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded transition-colors ${
                    autoOrbit
                      ? 'bg-sky-700 text-white'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <Orbit className="w-3 h-3" />
                  Orbit
                </button>
              </div>

              <label
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-xs font-medium transition-colors ${
                  noiseEnabled
                    ? 'bg-amber-900/60 border-amber-500 text-amber-200'
                    : 'bg-slate-900 border-slate-700 text-slate-300'
                }`}
              >
                {noiseEnabled ? <Volume2 className="w-3.5 h-3.5 shrink-0" /> : <VolumeX className="w-3.5 h-3.5 shrink-0" />}
                <select
                  aria-label="Frontline ambient noise setting"
                  value={environment.id}
                  onChange={(e) => onEnvironmentChange(e.target.value as AcousticEnvironmentId)}
                  className="bg-transparent text-xs focus:outline-none cursor-pointer"
                >
                  {ACOUSTIC_ENVIRONMENTS.map((env) => (
                    <option key={env.id} value={env.id} className="bg-slate-900 text-slate-100">
                      {env.shortLabel} ({env.ambientDb} dB)
                    </option>
                  ))}
                </select>
              </label>

              {isSpeaking && (
                <button
                  type="button"
                  onClick={onInterrupt}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-red-600 text-white hover:bg-red-700 text-xs font-semibold transition-colors"
                >
                  <Square className="w-3 h-3 fill-current" />
                  Barge-In
                </button>
              )}

              <button
                type="button"
                onClick={onToggleMic}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  micActive
                    ? 'bg-red-700 text-white hover:bg-red-800'
                    : 'bg-blue-700 text-white hover:bg-blue-800'
                }`}
              >
                {micActive ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {micActive ? 'Stop Mic' : 'Speak'}
              </button>
            </div>
          </div>

          {/* Row 2: Live Utterance Input + Gemini 3.5 Transcribe + Quick Demo Turns */}
          <div className="pt-2.5 flex flex-wrap items-center gap-2.5">
            <form onSubmit={handleSubmit} className="flex-1 min-w-[260px] flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleTranscribeRecording}
                disabled={isTranscribing}
                title="Record microphone audio & transcribe via gemini-3.5-transcribe"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-semibold whitespace-nowrap transition-colors ${
                  isRecordingClip
                    ? 'bg-red-700 border-red-600 text-white hover:bg-red-800'
                    : isTranscribing
                    ? 'bg-blue-900/70 border-blue-700 text-blue-200'
                    : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                }`}
              >
                {isTranscribing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : isRecordingClip ? (
                  <Square className="w-3 h-3 fill-current" />
                ) : (
                  <AudioLines className="w-3.5 h-3.5 text-sky-400" />
                )}
                {isRecordingClip
                  ? `Stop (${recordingSeconds.toFixed(0)}s)`
                  : isTranscribing
                  ? 'Transcribing...'
                  : 'Transcribe'}
              </button>
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                disabled={isProcessing}
                placeholder={`Speak, transcribe, or type in ${
                  selectedLanguage.code === 'auto' ? 'any language (Hindi, Tamil, Telugu, Spanish, Arabic...)' : selectedLanguage.label
                }...`}
                className="flex-1 bg-slate-950 border border-slate-700 rounded-md px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={isProcessing || !draft.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-40 text-xs font-semibold transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                Send
              </button>
            </form>

            <div className="flex items-center gap-1.5 overflow-x-auto">
              {DEMO_SCRIPT_TURNS.slice(0, 4).map((turn) => (
                <button
                  key={turn.id}
                  type="button"
                  disabled={isProcessing}
                  onClick={() => onRunDemoTurn(turn)}
                  title={turn.utterance}
                  className="px-2.5 py-1.5 rounded-md border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 disabled:opacity-40 text-[11px] font-medium whitespace-nowrap transition-colors"
                >
                  {turn.title}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
