export type AcousticEnvironmentId =
  | 'quiet'
  | 'storefront'
  | 'street'
  | 'call_centre'
  | 'in_vehicle'
  | 'public_place';

export type FrontlineRoleId =
  | 'site_operator'
  | 'csr'
  | 'field_employee'
  | 'in_vehicle_staff';

export interface AcousticEnvironment {
  id: AcousticEnvironmentId;
  label: string;
  shortLabel: string;
  ambientDb: number;
  isNoisy: boolean;
  rimHex: string;
  description: string;
}

export interface FrontlineRole {
  id: FrontlineRoleId;
  label: string;
  shortLabel: string;
  defaultEnv: AcousticEnvironmentId;
  contextHint: string;
}

export const ACOUSTIC_ENVIRONMENTS: AcousticEnvironment[] = [
  {
    id: 'quiet',
    label: 'Quiet / Studio (36 dB)',
    shortLabel: 'Quiet',
    ambientDb: 36,
    isNoisy: false,
    rimHex: '#60a5fa',
    description: 'Clean studio counter audio.',
  },
  {
    id: 'storefront',
    label: 'Storefront & Counter (64 dB)',
    shortLabel: 'Storefront',
    ambientDb: 64,
    isNoisy: true,
    rimHex: '#38bdf8',
    description: 'Walk-in retail counter chatter, customer queue, and POS beeps.',
  },
  {
    id: 'street',
    label: 'Busy Street / Market (72 dB)',
    shortLabel: 'Busy Street',
    ambientDb: 72,
    isNoisy: true,
    rimHex: '#f59e0b',
    description: 'Street traffic rumble, market crowd murmur, and distant horns.',
  },
  {
    id: 'call_centre',
    label: 'Call Centre Floor (66 dB)',
    shortLabel: 'Call Centre',
    ambientDb: 66,
    isNoisy: true,
    rimHex: '#818cf8',
    description: 'Multi-agent call floor speech murmur and steady HVAC hum.',
  },
  {
    id: 'in_vehicle',
    label: 'In-Vehicle / Mobile (70 dB)',
    shortLabel: 'In-Vehicle',
    ambientDb: 70,
    isNoisy: true,
    rimHex: '#2dd4bf',
    description: 'Engine low-frequency drone, road tire hum, and cabin vibration.',
  },
  {
    id: 'public_place',
    label: 'Crowded Public Place (75 dB)',
    shortLabel: 'Public Place',
    ambientDb: 75,
    isNoisy: true,
    rimHex: '#fb923c',
    description: 'High-density public hub, transit concourse echo, and crowd chatter.',
  },
];

export const FRONTLINE_ROLES: FrontlineRole[] = [
  {
    id: 'site_operator',
    label: 'Site Operator (Storefront / Kiosk)',
    shortLabel: 'Site Operator',
    defaultEnv: 'storefront',
    contextHint:
      'Operating a walk-in Tier-2/Tier-3 service storefront or kiosk with face-to-face customers switching languages mid-sentence.',
  },
  {
    id: 'csr',
    label: 'Customer Service Rep (Call Centre)',
    shortLabel: 'Call-Centre Rep',
    defaultEnv: 'call_centre',
    contextHint:
      'Handling high-volume inbound phone support in a busy call centre with rapid intent detection and human-in-control approvals.',
  },
  {
    id: 'field_employee',
    label: 'Field Employee (On-Site / Street)',
    shortLabel: 'Field Employee',
    defaultEnv: 'street',
    contextHint:
      'Assisting customers on-site on busy streets or doorstep visits where hands-free voice guidance and noisy-environment confirmation matter.',
  },
  {
    id: 'in_vehicle_staff',
    label: 'In-Vehicle Operator (Mobile Dispatch)',
    shortLabel: 'In-Vehicle Staff',
    defaultEnv: 'in_vehicle',
    contextHint:
      'Supporting customers while in-vehicle or operating a mobile service van; keep voice turns ultra-concise, clear, and hands-free.',
  },
];

export function getAcousticEnvironment(id: AcousticEnvironmentId): AcousticEnvironment {
  return ACOUSTIC_ENVIRONMENTS.find((e) => e.id === id) || ACOUSTIC_ENVIRONMENTS[0];
}

export function getFrontlineRole(id: FrontlineRoleId): FrontlineRole {
  return FRONTLINE_ROLES.find((r) => r.id === id) || FRONTLINE_ROLES[0];
}
