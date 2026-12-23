/**
 * Show command output generated from simulator state.
 * The text is simplified IOS-like output. It changes when the config changes.
 */
import {
  DEFAULT_VLANS,
  duplexMismatch,
  effectiveDuplex,
  effectiveSpeed,
  formatVlanList,
  ifaceLinkStatus,
  linkUp,
  networkForIface,
  ospfNeighbors,
  peerOf,
  prefixForIface,
  routerIdOf,
  shortIface,
  type DeviceState,
  type IfaceState,
  type LabRuntime,
} from './ios';
import { formatIpv4, maskFromPrefix, parseIpv4, prefixFromMask } from './subnetting';

function pad(s: string, width: number): string {
  return s.length >= width ? s : s + ' '.repeat(width - s.length);
}

function padLeft(s: string, width: number): string {
  return s.length >= width ? s : ' '.repeat(width - s.length) + s;
}

export function showIpInterfaceBrief(runtime: LabRuntime, deviceKey: string): string {
  const device = runtime.devices[deviceKey];
  const lines: string[] = [];
  lines.push(
    'Interface              IP-Address      OK? Method Status                Protocol',
  );
  for (const iface of Object.values(device.interfaces)) {
    const status = ifaceLinkStatus(runtime, deviceKey, iface.name);
    const protocol = status === 'up' ? 'up' : 'down';
    const ip = iface.ip ?? 'unassigned';
    const method = iface.ip ? 'manual' : 'unset';
    lines.push(
      `${pad(iface.name, 23)}${pad(ip, 16)}YES ${pad(method, 7)}${pad(status, 22)}${protocol}`,
    );
  }
  return lines.join('\n');
}

export interface RouteEntry {
  code: string;
  prefix: string;
  network: string;
  via?: string;
  iface?: string;
  ad: number;
  metric: number;
  learnedFrom?: string;
}

/** Compute the routing table (connected, local, static, and simple OSPF) for one router. */
export function computeRoutes(runtime: LabRuntime, deviceKey: string): { routes: RouteEntry[]; gatewayOfLastResort: string | null } {
  const device = runtime.devices[deviceKey];
  const routes: RouteEntry[] = [];
  const connectedNets = new Map<string, string>(); // "net/prefix" -> iface

  for (const iface of Object.values(device.interfaces)) {
    if (iface.switchport || !iface.ip || !iface.mask) continue;
    if (!linkUp(runtime, deviceKey, iface.name)) continue;
    const prefix = prefixFromMask(iface.mask);
    if (prefix === null) continue;
    const net = networkForIface(iface);
    if (!net) continue;
    connectedNets.set(net, iface.name);
    routes.push({ code: 'C', prefix: `${net.split('/')[0]}/${prefix}`, network: net.split('/')[0], iface: iface.name, ad: 0, metric: 0 });
    routes.push({ code: 'L', prefix: `${iface.ip}/32`, network: iface.ip, iface: iface.name, ad: 0, metric: 0 });
  }

  let gateway: string | null = null;
  for (const r of device.staticRoutes) {
    const p = prefixFromMask(r.mask);
    if (p === null) continue;
    const isDefault = r.network === '0.0.0.0' && r.mask === '0.0.0.0';
    if (isDefault && r.nextHop) gateway = r.nextHop;
    routes.push({
      code: isDefault ? 'S*' : 'S',
      prefix: `${r.network}/${p}`,
      network: r.network,
      via: r.nextHop,
      iface: r.nextHop ? undefined : r.iface,
      ad: r.ad,
      metric: 0,
    });
  }

  // OSPF: learn connected networks from neighbors with a full adjacency.
  for (const neighbor of ospfNeighbors(runtime, deviceKey)) {
    if (!neighbor.state.startsWith('FULL')) continue;
    const nDev = runtime.devices[neighbor.neighborDevice];
    if (!nDev) continue;
    for (const iface of Object.values(nDev.interfaces)) {
      if (iface.switchport || !iface.ip || !iface.mask) continue;
      if (!linkUp(runtime, neighbor.neighborDevice, iface.name)) continue;
      const net = networkForIface(iface);
      if (!net) continue;
      if (connectedNets.has(net)) continue;
      if (routes.some((x) => x.prefix === net)) continue;
      routes.push({
        code: 'O',
        prefix: net,
        network: net.split('/')[0],
        via: neighbor.address,
        iface: neighbor.localIface,
        ad: 110,
        metric: 2,
        learnedFrom: neighbor.localIface,
      });
    }
  }

  return { routes, gatewayOfLastResort: gateway };
}

export function showIpRoute(runtime: LabRuntime, deviceKey: string): string {
  const { routes, gatewayOfLastResort } = computeRoutes(runtime, deviceKey);
  const lines: string[] = [];
  lines.push('Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP');
  lines.push('       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area');
  lines.push('       N1 - OSPF NSSA external type 1, N2 - OSPF NSSA external type 2');
  lines.push('       E1 - OSPF external type 1, E2 - OSPF external type 2');
  lines.push('       i - IS-IS, L1 - IS-IS level-1, L2 - IS-IS level-2, ia - IS-IS inter area');
  lines.push('       * - candidate default, U - per-user static route, o - ODR');
  lines.push('       P - periodic downloaded static route');
  lines.push('');
  if (gatewayOfLastResort) {
    lines.push(`Gateway of last resort is ${gatewayOfLastResort} to network 0.0.0.0`);
  } else {
    lines.push('Gateway of last resort is not set');
  }
  lines.push('');

  const byIfPrefix = new Map<string, RouteEntry[]>();
  for (const r of routes) {
    const p = r.prefix.split('/')[1] ?? '0';
    const key = p;
    const list = byIfPrefix.get(key) ?? [];
    list.push(r);
    byIfPrefix.set(key, list);
  }

  const prefixOrder = [...byIfPrefix.keys()].sort((a, b) => Number(b) - Number(a));
  for (const key of prefixOrder) {
    const group = byIfPrefix.get(key)!;
    group.sort((a, b) => a.network.localeCompare(b.network, undefined, { numeric: true }));
    const first = group[0];
    const p = Number(key);
    const groupMasks = new Set(group.map((r) => r.prefix.split('/')[1]));
    if (p === 0 && group.some((r) => r.code === 'S*')) {
      // printed without a subnet header
    } else if (groupMasks.size > 1) {
      lines.push(`      ${first.network}/${p} is variably subnetted, ${group.length} subnets, ${groupMasks.size} masks`);
    } else if (p <= 30 || group.length > 1) {
      lines.push(`      ${first.network}/${p} is subnetted, ${group.length} subnets`);
    }
    for (const r of group) {
      const code = pad(r.code, 5);
      const netCol = padLeft(`${r.network}/${r.prefix.split('/')[1]}`, 18);
      if (r.code === 'C') {
        lines.push(`${code} ${netCol} is directly connected, ${r.iface}`);
      } else if (r.code === 'L') {
        lines.push(`${code} ${netCol} is directly connected, ${r.iface}`);
      } else if (r.via) {
        lines.push(`${code} ${netCol} [${r.ad}/${r.metric}] via ${r.via}`);
      } else if (r.iface) {
        lines.push(`${code} ${netCol} is directly connected, ${r.iface}`);
      }
    }
  }
  return lines.join('\n').trimEnd();
}

export function showVlanBrief(runtime: LabRuntime, deviceKey: string): string {
  const device = runtime.devices[deviceKey];
  const lines: string[] = [];
  lines.push('VLAN Name                             Status    Ports');
  lines.push('---- -------------------------------- --------- -------------------------------');
  for (const v of device.vlans) {
    const unsupported = v.id >= 1002 && v.id <= 1005;
    const ports = Object.values(device.interfaces)
      .filter(
        (i) =>
          i.switchport &&
          i.mode === 'access' &&
          i.accessVlan === v.id &&
          linkUp(runtime, deviceKey, i.name),
      )
      .map((i) => shortIface(i.name));
    const portText = ports.length > 0 ? ports.join(', ') : '';
    lines.push(
      `${pad(String(v.id), 5)}${pad(v.name, 33)}${pad(unsupported ? 'act/unsup' : 'active', 10)}${portText}`,
    );
  }
  lines.push('');
  lines.push(`VLAN Type  SAID       MTU   Parent RingNo BridgeNo Stp  BrdgMode Trans1 Trans2`);
  lines.push('---- ----- ---------- ----- ------ ------ -------- ---- -------- ------ ------');
  lines.push('1    enet  100001     1500  -      -      -        -    -        1002   1003');
  return lines.join('\n');
}

export function showInterfacesTrunk(runtime: LabRuntime, deviceKey: string): string {
  const device = runtime.devices[deviceKey];
  const trunks = Object.values(device.interfaces).filter(
    (i) => i.switchport && i.mode === 'trunk' && linkUp(runtime, deviceKey, i.name),
  );
  const lines: string[] = [];
  lines.push('Port        Mode         Encapsulation  Status        Native vlan');
  for (const t of trunks) {
    lines.push(`${pad(shortIface(t.name), 12)}${pad('on', 13)}${pad('802.1q', 15)}${pad('trunking', 14)}${t.nativeVlan}`);
  }
  lines.push('');
  lines.push('Port        Vlans allowed on trunk');
  for (const t of trunks) lines.push(`${pad(shortIface(t.name), 12)}${formatVlanList(t.allowedVlans)}`);
  lines.push('');
  lines.push('Port        Vlans allowed and active in management domain');
  for (const t of trunks) lines.push(`${pad(shortIface(t.name), 12)}${activeVlansFor(device, t)}`);
  lines.push('');
  lines.push('Port        Vlans in spanning tree forwarding state and not pruned');
  for (const t of trunks) lines.push(`${pad(shortIface(t.name), 12)}${activeVlansFor(device, t)}`);
  return lines.join('\n');
}

function activeVlansFor(device: DeviceState, iface: IfaceState): string {
  const ids = device.vlans.map((v) => v.id).filter((id) => id <= 1001);
  const allowed = iface.allowedVlans === 'all' ? ids : ids.filter((id) => (iface.allowedVlans as number[]).includes(id));
  return allowed.join(',');
}

export function showSpanningTree(runtime: LabRuntime, deviceKey: string): string {
  const device = runtime.devices[deviceKey];
  const vlanIds = device.vlans.map((v) => v.id).filter((id) => id <= 1001);
  const lines: string[] = [];
  for (const vid of vlanIds) {
    const ports = Object.values(device.interfaces).filter((i) => {
      if (!i.switchport || !linkUp(runtime, deviceKey, i.name)) return false;
      if (i.mode === 'access') return i.accessVlan === vid;
      return i.allowedVlans === 'all' || i.allowedVlans.includes(vid);
    });
    if (ports.length === 0 && vid !== 1) continue;
    const prio = 32769;
    lines.push(`VLAN${String(vid).padStart(4, '0')}`);
    lines.push('  Spanning tree enabled protocol rstp');
    lines.push(`  Root ID    Priority    ${prio}`);
    lines.push(`             Address     ${device.mac}`);
    lines.push('             This bridge is the root');
    lines.push('             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec');
    lines.push('');
    lines.push(`  Bridge ID  Priority    ${prio}  (priority 32768 sys-id-ext ${vid})`);
    lines.push(`             Address     ${device.mac}`);
    lines.push('             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec');
    lines.push('');
    lines.push('Interface           Role Sts Cost      Prio.Nbr Type');
    lines.push('------------------- ---- --- --------- -------- --------------------------------');
    ports.forEach((p, i) => {
      const type = p.mode === 'trunk' ? 'P2p' : p.portfast ? 'P2p Edge' : 'Shr';
      lines.push(`${pad(shortIface(p.name), 20)}${pad('Desg', 5)}${pad('FWD', 4)}${pad('4', 10)}${pad(`128.${i + 1}`, 9)}${type}`);
    });
    lines.push('');
  }
  return lines.join('\n').trimEnd();
}

export function showOspfNeighbors(runtime: LabRuntime, deviceKey: string): string {
  const neighbors = ospfNeighbors(runtime, deviceKey);
  const lines: string[] = [];
  lines.push('Neighbor ID     Pri   State           Dead Time   Address         Interface');
  for (const n of neighbors) {
    lines.push(
      `${pad(n.neighborId, 16)}${pad(String(n.priority), 6)}${pad(n.state, 16)}${pad(n.deadTime, 12)}${pad(n.address, 16)}${n.localIface}`,
    );
  }
  return lines.join('\n');
}

export function showAccessLists(device: DeviceState): string {
  if (device.acls.length === 0) return '';
  const lines: string[] = [];
  const standard = device.acls.filter((a) => a.kind === 'standard');
  const extended = device.acls.filter((a) => a.kind === 'extended');
  for (const acl of standard) {
    lines.push(`Standard IP access list ${acl.id}`);
    acl.entries.forEach((e, i) => {
      const text = e.rest.replace(/^(\S+)\s+(\S+)\s+(\S+)(.*)$/, (_m, addr, wild, tail) =>
        /^\d+\.\d+\.\d+\.\d+$/.test(wild) ? `${addr}, wildcard bits ${wild}${tail}` : `${addr} ${wild}${tail}`,
      );
      lines.push(`    ${(i + 1) * 10} ${e.action} ${text}`);
    });
  }
  for (const acl of extended) {
    lines.push(`Extended IP access list ${acl.id}`);
    acl.entries.forEach((e, i) => {
      lines.push(`    ${(i + 1) * 10} ${e.action} ${e.rest}`);
    });
  }
  return lines.join('\n');
}

export function showNatTranslations(runtime: LabRuntime, deviceKey: string): string {
  const device = runtime.devices[deviceKey];
  const lines: string[] = [];
  lines.push('Pro  Inside global      Inside local       Outside local      Outside global');
  const nat = device.natInsideSource;
  if (!nat) return lines.join('\n');
  // Only show translations when the config is valid: ACL exists and both roles are set on up interfaces.
  const acl = device.acls.find((a) => a.id === nat.acl);
  if (!acl) return lines.join('\n');
  const insideIface = Object.values(device.interfaces).find((i) => i.natRole === 'inside' && i.adminUp && i.ip);
  const outsideIface = Object.values(device.interfaces).find((i) => i.natRole === 'outside' && i.adminUp && i.ip);
  if (!insideIface || !outsideIface) return lines.join('\n');
  const globalIp = outsideIface.ip!;
  let hostIp: string | null = null;
  for (const e of acl.entries) {
    if (e.action !== 'permit') continue;
    const m = /^(\d+\.\d+\.\d+\.\d+)\s+(\d+\.\d+\.\d+\.\d+)/.exec(e.rest);
    if (!m) continue;
    const net = parseIpv4(m[1]);
    const wild = parseIpv4(m[2]);
    if (net === null || wild === null) continue;
    // Pick a host address inside the permitted range.
    const masksize = ~wild >>> 0;
    const size = (masksize === 0xffffffff ? 1 : masksize + 1);
    const offset = size > 10 ? 10 : Math.floor(size / 2);
    hostIp = formatIpv4(net + offset);
    break;
  }
  if (!hostIp) return lines.join('\n');
  const prefix = prefixForIface(outsideIface) ?? 24;
  const hostInt = parseIpv4(hostIp)!;
  const portBase = 1024 + (hostInt % 500);
  lines.push(`tcp  ${pad(globalIp, 19)}${pad(hostIp, 19)}${pad('10.1.0.10', 19)}10.1.0.10:80`);
  lines.push(`tcp  ${pad(`${globalIp}:${portBase}`, 19)}${pad(`${hostIp}:${portBase}`, 19)}${pad('10.1.0.10:80', 19)}10.1.0.10:80`);
  void prefix;
  return lines.join('\n');
}

function interfaceDetail(runtime: LabRuntime, deviceKey: string, device: DeviceState, iface: IfaceState): string[] {
  const lines: string[] = [];
  const status = ifaceLinkStatus(runtime, deviceKey, iface.name);
  const proto = status === 'up' ? 'up' : 'down';
  const suffix = status === 'up' ? ' (connected)' : '';
  lines.push(`${iface.name} is ${status}, line protocol is ${proto}${suffix}`);
  lines.push(`  Hardware is ${iface.name.startsWith('FastEthernet') ? 'iFE' : 'iGbE'}, address is ${device.mac} (bia ${device.mac})`);
  if (iface.description) lines.push(`  Description: ${iface.description}`);
  if (iface.ip && iface.mask) {
    const p = prefixFromMask(iface.mask);
    lines.push(`  Internet address is ${iface.ip}/${p ?? '??'}`);
  }
  if (iface.switchport) {
    lines.push(`  Switchport: Enabled`);
    if (iface.mode === 'trunk') lines.push(`  Trunking Native Mode VLAN: ${iface.nativeVlan} (default)`);
    else lines.push(`  Access Mode VLAN: ${iface.accessVlan}`);
  }
  lines.push('  MTU 1500 bytes, BW 1000000 Kbit/sec, DLY 10 usec,');
  lines.push('     reliability 255/255, txload 1/255, rxload 1/255');
  lines.push('  Encapsulation ARPA, loopback not set');
  lines.push('  Keepalive set (10 sec)');
  const duplex = effectiveDuplex(runtime, deviceKey, iface.name);
  const speed = effectiveSpeed(runtime, deviceKey, iface.name);
  lines.push(`  ${duplex === 'full' ? 'Full' : 'Half'}-duplex, ${speed}Mb/s, link type is auto, media type is RJ45`);
  lines.push('  input flow-control is off, output flow-control is unsupported');
  lines.push('  ARP type: ARPA, ARP Timeout 04:00:00');
  lines.push('  Last input 00:00:05, output 00:00:00, output hang never');
  lines.push('  Last clearing of "show interface" counters never');
  lines.push('  Input queue: 0/2000/0/0 (size/max/drops/flushes); Total output drops: 0');
  lines.push('  Queueing strategy: fifo');
  lines.push('  Output queue: 0/40 (size/max)');
  lines.push('  5 minute input rate 0 bits/sec, 1 packets/sec');
  lines.push('  5 minute output rate 0 bits/sec, 1 packets/sec');

  const up = status === 'up';
  const mismatch = up && duplexMismatch(runtime, deviceKey, iface.name);
  const peer = peerOf(runtime, deviceKey, iface.name);
  const peerIface = peer ? runtime.devices[peer.device]?.interfaces[peer.iface] : undefined;
  const peerDuplex = peer && peerIface ? effectiveDuplex(runtime, peer.device, peer.iface) : null;
  const localHalf = mismatch && duplex === 'half';

  const inPkts = up ? 1240 + ((iface.name.length * 37) % 400) : 0;
  const outPkts = up ? 1180 + ((iface.name.length * 53) % 400) : 0;
  lines.push(`     ${inPkts} packets input, ${inPkts * 74} bytes, 0 no buffer`);
  lines.push(`     Received ${Math.round(inPkts / 3)} broadcasts (0 IP multicasts)`);
  lines.push('     0 runts, 0 giants, 0 throttles');
  if (localHalf) {
    lines.push('     15 input errors, 0 CRC, 0 frame, 0 overrun, 0 ignored');
    lines.push('     0 watchdog, 0 multicast, 0 pause input');
    lines.push('     0 input packets with dribble condition detected');
    lines.push(`     ${outPkts} packets output, ${outPkts * 74} bytes, 0 underruns`);
    lines.push('     0 output errors, 0 collisions, 47 late collisions');
    lines.push('     12 deferred, 0 lost carrier, 0 no carrier, 0 pause output');
  } else if (mismatch) {
    lines.push('     23 input errors, 18 CRC, 0 frame, 0 overrun, 0 ignored');
    lines.push('     0 watchdog, 0 multicast, 0 pause input');
    lines.push('     0 input packets with dribble condition detected');
    lines.push(`     ${outPkts} packets output, ${outPkts * 74} bytes, 0 underruns`);
    lines.push('     0 output errors, 0 collisions, 0 late collisions');
    lines.push('     0 deferred, 0 lost carrier, 0 no carrier, 0 pause output');
  } else {
    lines.push('     0 input errors, 0 CRC, 0 frame, 0 overrun, 0 ignored');
    lines.push('     0 watchdog, 0 multicast, 0 pause input');
    lines.push('     0 input packets with dribble condition detected');
    lines.push(`     ${outPkts} packets output, ${outPkts * 74} bytes, 0 underruns`);
    lines.push('     0 output errors, 0 collisions, 0 late collisions');
    lines.push('     0 deferred, 0 lost carrier, 0 no carrier, 0 pause output');
  }
  if (mismatch && peerDuplex) {
    lines.push(`  Duplex mismatch: local ${duplex}-duplex, far end ${peerDuplex}-duplex`);
  }
  return lines;
}

export function showInterfaces(runtime: LabRuntime, deviceKey: string, ifaceName?: string): string {
  const device = runtime.devices[deviceKey];
  const ifaces = ifaceName ? [device.interfaces[ifaceName]].filter(Boolean) : Object.values(device.interfaces);
  const blocks: string[] = [];
  for (const iface of ifaces) {
    blocks.push(interfaceDetail(runtime, deviceKey, device, iface).join('\n'));
  }
  return blocks.join('\n\n');
}

export function showIpOspfInterface(runtime: LabRuntime, deviceKey: string): string {
  const device = runtime.devices[deviceKey];
  const lines: string[] = [];
  for (const iface of Object.values(device.interfaces)) {
    if (!iface.ip || iface.switchport || !iface.ospf) continue;
    const p = prefixFromMask(iface.mask ?? '0.0.0.0') ?? 24;
    lines.push(`${iface.name} is up, line protocol is up`);
    lines.push(`  Internet Address ${iface.ip}/${p}, Area ${iface.ospf.area}`);
    lines.push(`  Process ID ${iface.ospf.processId}, Router ID ${routerIdOf(device)}, Network Type BROADCAST, Cost: 1`);
    lines.push(`  Transmit Delay is 1 sec, State DR, Priority ${iface.ospf.priority ?? 1}`);
    lines.push(`  Hello ${iface.ospf.hello ?? 10} sec, Dead 40 sec`);
    lines.push('');
  }
  return lines.join('\n').trimEnd();
}

export const SHOW_HELP = 'Show commands are generated from the simulated device state.';

void DEFAULT_VLANS;
void maskFromPrefix;
