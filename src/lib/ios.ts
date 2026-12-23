/**
 * Simplified Cisco IOS state model for the lab simulator.
 * All show output and validation run off this state. Nothing is a static screenshot.
 */
import { formatIpv4, maskFromPrefix, parseIpv4, prefixFromMask, sameSubnet } from './subnetting';

export type Duplex = 'auto' | 'full' | 'half';
export type Speed = 'auto' | '10' | '100' | '1000';

export interface OspfIfaceCfg {
  processId: number;
  area: number;
  priority?: number;
  hello?: number;
}

export interface IfaceState {
  name: string;
  description?: string;
  ip?: string;
  mask?: string;
  adminUp: boolean;
  speed: Speed;
  duplex: Duplex;
  switchport: boolean;
  mode: 'access' | 'trunk';
  accessVlan: number;
  nativeVlan: number;
  allowedVlans: number[] | 'all';
  channelGroup?: { id: number; mode: 'active' | 'passive' | 'on' };
  ospf?: OspfIfaceCfg;
  helper: string[];
  natRole: 'inside' | 'outside' | null;
  aclIn?: string;
  aclOut?: string;
  portSecurity?: { enabled: boolean; maximum?: number; violation?: 'shutdown' | 'restrict' | 'protect' };
  dhcpSnoopingTrust?: boolean;
  portfast?: boolean;
  bpduguard?: boolean;
}

export interface AclEntry {
  action: 'permit' | 'deny';
  /** Canonical text after the action, e.g. "tcp 192.168.1.0 0.0.0.255 host 10.1.0.10 eq www". */
  rest: string;
}

export interface Acl {
  id: string;
  kind: 'standard' | 'extended';
  entries: AclEntry[];
}

export interface OspfState {
  processId: number;
  routerId?: string;
  networks: { network: string; wildcard: string; area: number }[];
}

export interface StaticRoute {
  network: string;
  mask: string;
  nextHop?: string;
  iface?: string;
  ad: number;
}

export interface DeviceState {
  key: string;
  defaultHostname: string;
  hostname: string;
  kind: 'router' | 'switch';
  mac: string;
  interfaces: Record<string, IfaceState>;
  vlans: { id: number; name: string }[];
  staticRoutes: StaticRoute[];
  ospf?: OspfState;
  acls: Acl[];
  natInsideSource?: { acl: string; iface: string; overload: boolean };
  lineConPassword?: string;
}

export interface LabLink {
  a: { device: string; iface: string };
  b: { device: string; iface: string };
}

export interface LabRuntime {
  devices: Record<string, DeviceState>;
  links: LabLink[];
}

export type CliMode =
  | { kind: 'user' }
  | { kind: 'priv' }
  | { kind: 'global' }
  | { kind: 'interface'; iface: string }
  | { kind: 'router'; processId: number }
  | { kind: 'line'; line: string };

export const DEFAULT_VLANS: { id: number; name: string }[] = [
  { id: 1, name: 'default' },
  { id: 1002, name: 'fddi-default' },
  { id: 1003, name: 'token-ring-default' },
  { id: 1004, name: 'fddinet-default' },
  { id: 1005, name: 'trnet-default' },
];

/* ------------------------------------------------------------------ */
/* Naming helpers                                                      */
/* ------------------------------------------------------------------ */

const IFACE_PREFIXES: [string, string][] = [
  ['gigabitethernet', 'GigabitEthernet'],
  ['gig', 'GigabitEthernet'],
  ['gi', 'GigabitEthernet'],
  ['g', 'GigabitEthernet'],
  ['fastethernet', 'FastEthernet'],
  ['fast', 'FastEthernet'],
  ['fa', 'FastEthernet'],
  ['f', 'FastEthernet'],
  ['loopback', 'Loopback'],
  ['lo', 'Loopback'],
  ['vlan', 'Vlan'],
  ['vl', 'Vlan'],
  ['serial', 'Serial'],
  ['se', 'Serial'],
];

/** Normalize "gi 0/1", "Gi0/1", "GigabitEthernet0/1" to "GigabitEthernet0/1". */
export function canonicalIface(raw: string): string | null {
  const s = raw.trim().replace(/\s+/g, '').toLowerCase();
  for (const [prefix, full] of IFACE_PREFIXES) {
    if (s.startsWith(prefix)) {
      const rest = s.slice(prefix.length);
      if (/^\d+(\/\d+)*$/.test(rest)) return full + rest;
    }
  }
  return null;
}

export function shortIface(name: string): string {
  return name
    .replace(/^GigabitEthernet/, 'Gi')
    .replace(/^FastEthernet/, 'Fa')
    .replace(/^Loopback/, 'Lo')
    .replace(/^Vlan/, 'Vl')
    .replace(/^Serial/, 'Se');
}

function hex2(n: number): string {
  return (n & 255).toString(16).padStart(2, '0');
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h >>> 0;
}

export function macFor(name: string): string {
  const h = hashString(name);
  return `001a.2b${hex2(h & 255)}.${hex2((h >>> 8) & 255)}${hex2((h >>> 16) & 255)}${hex2((h >>> 24) & 255)}`;
}

export function createInterface(name: string, switchport: boolean): IfaceState {
  return {
    name,
    adminUp: true,
    speed: 'auto',
    duplex: 'auto',
    switchport,
    mode: 'access',
    accessVlan: 1,
    nativeVlan: 1,
    allowedVlans: 'all',
    helper: [],
    natRole: null,
  };
}

export function createDevice(input: {
  name: string;
  kind: 'router' | 'switch';
  interfaces: string[];
  vlans?: { id: number; name: string }[];
}): DeviceState {
  const interfaces: Record<string, IfaceState> = {};
  for (const raw of input.interfaces) {
    const name = canonicalIface(raw);
    if (!name) throw new Error(`Invalid interface name in lab: ${raw}`);
    interfaces[name] = createInterface(name, input.kind === 'switch');
  }
  const vlans = [...DEFAULT_VLANS];
  for (const v of input.vlans ?? []) {
    if (!vlans.some((x) => x.id === v.id)) vlans.push({ id: v.id, name: v.name });
  }
  vlans.sort((a, b) => a.id - b.id);
  return {
    key: input.name,
    defaultHostname: input.name,
    hostname: input.name,
    kind: input.kind,
    mac: macFor(input.name),
    interfaces,
    vlans,
    staticRoutes: [],
    acls: [],
  };
}

export function cloneDevice(d: DeviceState): DeviceState {
  return structuredClone(d);
}

export function cloneRuntime(rt: LabRuntime): LabRuntime {
  return structuredClone(rt);
}

export function formatMacIos(mac: string): string {
  return mac;
}

/* ------------------------------------------------------------------ */
/* Topology helpers                                                    */
/* ------------------------------------------------------------------ */

export function peerOf(
  runtime: LabRuntime,
  deviceKey: string,
  ifaceName: string,
): { device: string; iface: string } | null {
  for (const link of runtime.links) {
    if (link.a.device === deviceKey && link.a.iface === ifaceName) return { ...link.b };
    if (link.b.device === deviceKey && link.b.iface === ifaceName) return { ...link.a };
  }
  return null;
}

/** True when the interface is admin up, has a link, and the far end is admin up. */
export function linkUp(runtime: LabRuntime, deviceKey: string, ifaceName: string): boolean {
  const device = runtime.devices[deviceKey];
  const iface = device?.interfaces[ifaceName];
  if (!iface || !iface.adminUp) return false;
  const peer = peerOf(runtime, deviceKey, ifaceName);
  if (!peer) return false;
  const peerIface = runtime.devices[peer.device]?.interfaces[peer.iface];
  return peerIface?.adminUp === true;
}

export type LinkStatus = 'up' | 'down' | 'administratively down';

export function ifaceLinkStatus(runtime: LabRuntime, deviceKey: string, ifaceName: string): LinkStatus {
  const iface = runtime.devices[deviceKey]?.interfaces[ifaceName];
  if (!iface) return 'down';
  if (!iface.adminUp) return 'administratively down';
  return linkUp(runtime, deviceKey, ifaceName) ? 'up' : 'down';
}

/**
 * Effective duplex after auto-negotiation, simplified:
 * - a hard-coded side keeps its setting
 * - an auto side that sees a hard-coded peer falls back to half (classic 10/100 mismatch)
 * - two auto sides negotiate full
 */
export function effectiveDuplex(runtime: LabRuntime, deviceKey: string, ifaceName: string): 'full' | 'half' {
  const iface = runtime.devices[deviceKey]?.interfaces[ifaceName];
  if (!iface) return 'full';
  if (iface.duplex === 'half') return 'half';
  if (iface.duplex === 'full') return 'full';
  const peer = peerOf(runtime, deviceKey, ifaceName);
  if (!peer) return 'full';
  const peerIface = runtime.devices[peer.device]?.interfaces[peer.iface];
  if (peerIface && (peerIface.duplex === 'full' || peerIface.duplex === 'half')) return 'half';
  return 'full';
}

export function duplexMismatch(runtime: LabRuntime, deviceKey: string, ifaceName: string): boolean {
  const peer = peerOf(runtime, deviceKey, ifaceName);
  if (!peer) return false;
  const iface = runtime.devices[deviceKey]?.interfaces[ifaceName];
  const peerIface = runtime.devices[peer.device]?.interfaces[peer.iface];
  if (!iface || !peerIface) return false;
  if (!iface.adminUp || !peerIface.adminUp) return false;
  return effectiveDuplex(runtime, deviceKey, ifaceName) !== effectiveDuplex(runtime, peer.device, peer.iface);
}

export function effectiveSpeed(runtime: LabRuntime, deviceKey: string, ifaceName: string): string {
  const iface = runtime.devices[deviceKey]?.interfaces[ifaceName];
  if (!iface) return 'auto';
  if (iface.speed !== 'auto') return iface.speed;
  const peer = peerOf(runtime, deviceKey, ifaceName);
  if (peer) {
    const peerIface = runtime.devices[peer.device]?.interfaces[peer.iface];
    if (peerIface && peerIface.speed !== 'auto') return peerIface.speed;
  }
  return iface.name.startsWith('FastEthernet') ? '100' : '1000';
}

export function maskForIface(iface: IfaceState): string | null {
  if (!iface.ip || !iface.mask) return null;
  return iface.mask;
}

export function prefixForIface(iface: IfaceState): number | null {
  if (!iface.ip || !iface.mask) return null;
  return prefixFromMask(iface.mask);
}

export function networkForIface(iface: IfaceState): string | null {
  if (!iface.ip || !iface.mask) return null;
  const n = parseIpv4(iface.ip);
  const p = prefixFromMask(iface.mask);
  if (n === null || p === null) return null;
  return `${formatIpv4((n & maskFromPrefix(p)) >>> 0)}/${p}`;
}

/* ------------------------------------------------------------------ */
/* OSPF helpers (simplified broadcast multi-access model)              */
/* ------------------------------------------------------------------ */

export interface OspfEffective {
  processId: number;
  area: number;
  hello: number;
  priority: number;
}

export function matchNetwork(ip: string, network: string, wildcard: string): boolean {
  const a = parseIpv4(ip);
  const n = parseIpv4(network);
  const w = parseIpv4(wildcard);
  if (a === null || n === null || w === null) return false;
  const mask = ~w >>> 0;
  return ((a & mask) >>> 0) === ((n & mask) >>> 0);
}

export function ospfOnIface(device: DeviceState, iface: IfaceState): OspfEffective | null {
  if (iface.ospf) {
    return {
      processId: iface.ospf.processId,
      area: iface.ospf.area,
      hello: iface.ospf.hello ?? 10,
      priority: iface.ospf.priority ?? 1,
    };
  }
  if (device.ospf && iface.ip) {
    for (const net of device.ospf.networks) {
      if (matchNetwork(iface.ip, net.network, net.wildcard)) {
        return { processId: device.ospf.processId, area: net.area, hello: 10, priority: 1 };
      }
    }
  }
  return null;
}

export function routerIdOf(device: DeviceState): string {
  if (device.ospf?.routerId) return device.ospf.routerId;
  // Fallback: highest IPv4 address that is up, like IOS.
  let best: number = -1;
  for (const iface of Object.values(device.interfaces)) {
    if (!iface.ip || !iface.adminUp) continue;
    const n = parseIpv4(iface.ip);
    if (n !== null && n > best) best = n;
  }
  return best >= 0 ? formatIpv4(best) : '0.0.0.0';
}

export interface OspfNeighborInfo {
  neighborDevice: string;
  neighborId: string;
  priority: number;
  state: string;
  address: string;
  localIface: string;
  deadTime: string;
}

interface IfaceOspfRef {
  deviceKey: string;
  iface: IfaceState;
  cfg: OspfEffective;
  ip: string;
  prefix: number;
}

function collectOspfRefs(runtime: LabRuntime): IfaceOspfRef[] {
  const refs: IfaceOspfRef[] = [];
  for (const [deviceKey, device] of Object.entries(runtime.devices)) {
    if (device.kind !== 'router') continue;
    for (const iface of Object.values(device.interfaces)) {
      if (!iface.ip || iface.switchport) continue;
      const prefix = prefixForIface(iface);
      if (prefix === null) continue;
      if (!linkUp(runtime, deviceKey, iface.name)) continue;
      const cfg = ospfOnIface(device, iface);
      if (!cfg) continue;
      refs.push({ deviceKey, iface, cfg, ip: iface.ip, prefix });
    }
  }
  return refs;
}

/** OSPF neighbors of one device, computed from both ends of each adjacency. */
export function ospfNeighbors(runtime: LabRuntime, deviceKey: string): OspfNeighborInfo[] {
  const device = runtime.devices[deviceKey];
  if (!device) return [];
  const refs = collectOspfRefs(runtime);
  const mine = refs.filter((r) => r.deviceKey === deviceKey);
  const out: OspfNeighborInfo[] = [];
  for (const a of mine) {
    // All router interfaces in the same subnet with the same area and hello timer.
    const group = refs.filter(
      (r) =>
        r.deviceKey !== a.deviceKey &&
        r.prefix === a.prefix &&
        r.cfg.area === a.cfg.area &&
        r.cfg.hello === a.cfg.hello &&
        sameSubnet(a.ip, r.ip, a.prefix),
    );
    if (group.length === 0) continue;
    const all = [a, ...group];
    const ranked = [...all].sort((x, y) => {
      if (y.cfg.priority !== x.cfg.priority) return y.cfg.priority - x.cfg.priority;
      const rx = routerIdOf(runtime.devices[x.deviceKey]);
      const ry = routerIdOf(runtime.devices[y.deviceKey]);
      return parseIpv4(ry)! - parseIpv4(rx)!;
    });
    const dr = ranked[0];
    const bdr = ranked[1];
    for (const n of group) {
      const neighborId = routerIdOf(runtime.devices[n.deviceKey]);
      let state: string;
      if (n === dr) state = 'FULL/DR';
      else if (n === bdr) state = 'FULL/BDR';
      else state = a === dr || a === bdr ? 'FULL/DROTHER' : '2WAY/DROTHER';
      out.push({
        neighborDevice: n.deviceKey,
        neighborId,
        priority: n.cfg.priority,
        state,
        address: n.ip,
        localIface: a.iface.name,
        deadTime: '00:00:36',
      });
    }
  }
  // Stable order by interface then neighbor ID.
  out.sort((x, y) => x.localIface.localeCompare(y.localIface) || x.neighborId.localeCompare(y.neighborId));
  return out;
}

/** Does this device have a full adjacency with the given neighbor device? */
export function hasFullAdjacency(runtime: LabRuntime, deviceKey: string, neighborDevice: string): boolean {
  return ospfNeighbors(runtime, deviceKey).some(
    (n) => n.neighborDevice === neighborDevice && n.state.startsWith('FULL'),
  );
}

/* ------------------------------------------------------------------ */
/* Prompt                                                              */
/* ------------------------------------------------------------------ */

export function promptFor(device: DeviceState, mode: CliMode): string {
  const h = device.hostname;
  switch (mode.kind) {
    case 'user':
      return `${h}>`;
    case 'priv':
      return `${h}#`;
    case 'global':
      return `${h}(config)#`;
    case 'interface':
      return `${h}(config-if)#`;
    case 'router':
      return `${h}(config-router)#`;
    case 'line':
      return `${h}(config-line)#`;
  }
}

/* ------------------------------------------------------------------ */
/* Running-config generation                                           */
/* ------------------------------------------------------------------ */

function compressVlans(vlans: number[]): string {
  const sorted = [...new Set(vlans)].sort((a, b) => a - b);
  const parts: string[] = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    parts.push(i === j ? String(sorted[i]) : `${sorted[i]}-${sorted[j]}`);
    i = j + 1;
  }
  return parts.join(',');
}

export function formatVlanList(vlans: number[] | 'all'): string {
  if (vlans === 'all') return '1-1005';
  return compressVlans(vlans);
}

export function ifaceConfigLines(iface: IfaceState): string[] {
  const lines: string[] = [];
  if (iface.description) lines.push(` description ${iface.description}`);
  if (iface.switchport) {
    if (iface.mode === 'trunk') lines.push(' switchport mode trunk');
    if (iface.mode === 'access' && iface.accessVlan !== 1) lines.push(` switchport access vlan ${iface.accessVlan}`);
    if (iface.mode === 'trunk' && iface.nativeVlan !== 1) lines.push(` switchport trunk native vlan ${iface.nativeVlan}`);
    if (iface.mode === 'trunk' && iface.allowedVlans !== 'all')
      lines.push(` switchport trunk allowed vlan ${formatVlanList(iface.allowedVlans)}`);
    if (iface.channelGroup) lines.push(` channel-group ${iface.channelGroup.id} mode ${iface.channelGroup.mode}`);
    if (iface.portSecurity?.enabled) {
      lines.push(' switchport port-security');
      if (iface.portSecurity.maximum !== undefined && iface.portSecurity.maximum !== 1)
        lines.push(` switchport port-security maximum ${iface.portSecurity.maximum}`);
      if (iface.portSecurity.violation && iface.portSecurity.violation !== 'shutdown')
        lines.push(` switchport port-security violation ${iface.portSecurity.violation}`);
    }
    if (iface.portfast) lines.push(' spanning-tree portfast');
    if (iface.bpduguard) lines.push(' spanning-tree bpduguard enable');
    if (iface.dhcpSnoopingTrust) lines.push(' ip dhcp snooping trust');
  } else if (iface.ip && iface.mask) {
    lines.push(` ip address ${iface.ip} ${iface.mask}`);
  }
  if (iface.natRole === 'inside') lines.push(' ip nat inside');
  if (iface.natRole === 'outside') lines.push(' ip nat outside');
  if (iface.aclIn) lines.push(` ip access-group ${iface.aclIn} in`);
  if (iface.aclOut) lines.push(` ip access-group ${iface.aclOut} out`);
  for (const h of iface.helper) lines.push(` ip helper-address ${h}`);
  if (iface.ospf) {
    lines.push(` ip ospf ${iface.ospf.processId} area ${iface.ospf.area}`);
    if (iface.ospf.priority !== undefined && iface.ospf.priority !== 1)
      lines.push(` ip ospf priority ${iface.ospf.priority}`);
    if (iface.ospf.hello !== undefined && iface.ospf.hello !== 10)
      lines.push(` ip ospf hello-interval ${iface.ospf.hello}`);
  }
  if (iface.speed !== 'auto') lines.push(` speed ${iface.speed}`);
  if (iface.duplex !== 'auto') lines.push(` duplex ${iface.duplex}`);
  if (!iface.adminUp) lines.push(' shutdown');
  return lines;
}

export function runningConfigLines(device: DeviceState): string[] {
  const lines: string[] = [];
  lines.push('!');
  lines.push('version 17.3');
  lines.push('!');
  lines.push(`hostname ${device.hostname}`);
  lines.push('!');
  for (const iface of Object.values(device.interfaces)) {
    const body = ifaceConfigLines(iface);
    if (body.length === 0) continue;
    lines.push(`interface ${iface.name}`);
    lines.push(...body);
    lines.push('!');
  }
  for (const acl of device.acls) {
    for (const e of acl.entries) {
      lines.push(`access-list ${acl.id} ${e.action} ${e.rest}`);
    }
    if (acl.entries.length > 0) lines.push('!');
  }
  if (device.natInsideSource) {
    const n = device.natInsideSource;
    lines.push(`ip nat inside source list ${n.acl} interface ${n.iface}${n.overload ? ' overload' : ''}`);
    lines.push('!');
  }
  for (const r of device.staticRoutes) {
    const target = r.nextHop ?? r.iface ?? '';
    lines.push(`ip route ${r.network} ${r.mask} ${target}${r.ad !== 1 ? ` ${r.ad}` : ''}`);
  }
  if (device.staticRoutes.length > 0) lines.push('!');
  if (device.ospf) {
    lines.push(`router ospf ${device.ospf.processId}`);
    if (device.ospf.routerId) lines.push(` router-id ${device.ospf.routerId}`);
    for (const n of device.ospf.networks) lines.push(` network ${n.network} ${n.wildcard} area ${n.area}`);
    lines.push('!');
  }
  if (device.lineConPassword) {
    lines.push('line con 0');
    lines.push(` password ${device.lineConPassword}`);
    lines.push(' login');
    lines.push('!');
  }
  lines.push('end');
  return lines;
}

export function showRunningConfig(device: DeviceState): string {
  const lines = runningConfigLines(device);
  const body = lines.join('\n');
  return `Current configuration : ${body.length + 40} bytes\n${body}`;
}
