/**
 * Lab definitions, simulator runtime builder, state validator and solution diff.
 * Each lab is data-driven JSON. The validator checks final device state, never typed text.
 */
import { z } from 'zod';
import { labTypeSchema, topicIdSchema } from './schemas';
import {
  canonicalIface,
  createDevice,
  duplexMismatch,
  effectiveDuplex,
  hasFullAdjacency,
  linkUp,
  ospfNeighbors,
  ospfOnIface,
  runningConfigLines,
  shortIface,
  type DeviceState,
  type LabLink,
  type LabRuntime,
} from './ios';
import { applyConfigLines } from './iosCli';
import l01 from '../data/content/labs/c-trunk-native.json';
import l02 from '../data/content/labs/c-lacp.json';
import l03 from '../data/content/labs/c-ospf.json';
import l04 from '../data/content/labs/c-nat.json';
import l05 from '../data/content/labs/t-duplex.json';
import l06 from '../data/content/labs/t-vlan-native.json';
import l07 from '../data/content/labs/t-static-route.json';
import l08 from '../data/content/labs/t-ospf-hello.json';
import l09 from '../data/content/labs/t-acl-relay.json';
import l10 from '../data/content/labs/i-route-table.json';
import l11 from '../data/content/labs/i-interface-errors.json';
import l12 from '../data/content/labs/i-ospf-neighbor.json';

/* ------------------------------------------------------------------ */
/* Schema                                                              */
/* ------------------------------------------------------------------ */

const deviceSpecSchema = z.object({
  name: z.string().min(1),
  kind: z.enum(['router', 'switch']),
  interfaces: z.array(z.string()).default([]),
  vlans: z.array(z.object({ id: z.number().int().min(1).max(4094), name: z.string().min(1) })).optional(),
});

export const CHECK_TYPES = [
  'ip-address',
  'interface-up',
  'interface-down',
  'switchport-mode',
  'access-vlan',
  'native-vlan',
  'allowed-vlan',
  'duplex',
  'duplex-match',
  'speed',
  'channel-group',
  'ospf-network',
  'ospf-router-id',
  'ospf-interface-area',
  'ospf-interface-priority',
  'ospf-interface-hello',
  'ospf-neighbor',
  'static-route',
  'default-route',
  'acl-entry',
  'acl-direction',
  'nat-role',
  'nat-overload',
  'helper-address',
] as const;

export type CheckType = (typeof CHECK_TYPES)[number];

const checkSchema = z.object({
  device: z.string().min(1),
  type: z.enum(CHECK_TYPES),
  label: z.string().optional(),
  interface: z.string().optional(),
  ip: z.string().optional(),
  mask: z.string().optional(),
  duplex: z.enum(['auto', 'full', 'half']).optional(),
  speed: z.enum(['auto', '10', '100', '1000']).optional(),
  mode: z.enum(['access', 'trunk', 'active', 'passive', 'on']).optional(),
  vlan: z.number().int().optional(),
  group: z.number().int().optional(),
  network: z.string().optional(),
  wildcard: z.string().optional(),
  area: z.number().int().optional(),
  routerId: z.string().optional(),
  priority: z.number().int().optional(),
  hello: z.number().int().optional(),
  neighbor: z.string().optional(),
  nextHop: z.string().optional(),
  acl: z.string().optional(),
  index: z.number().int().optional(),
  entry: z.string().optional(),
  direction: z.enum(['in', 'out']).optional(),
  role: z.enum(['inside', 'outside']).optional(),
  helper: z.string().optional(),
});

export type LabCheck = z.infer<typeof checkSchema>;

const interpretSchema = z.object({
  question: z.string().min(1),
  options: z.array(z.object({ id: z.string().min(1), text: z.string().min(1) })).min(2),
  answerId: z.string().min(1),
  explanation: z.string().min(1),
  whyWrong: z.record(z.string(), z.string()).optional(),
});

export type LabInterpret = z.infer<typeof interpretSchema>;

export const simLabSchema = z.object({
  id: z.string().min(1),
  topicId: topicIdSchema,
  title: z.string().min(1),
  type: labTypeSchema,
  difficulty: z.number().int().min(1).max(3),
  summary: z.string().default(''),
  objective: z.string().default(''),
  devices: z.array(deviceSpecSchema).default([]),
  links: z.array(z.tuple([z.string(), z.string()])).default([]),
  startingConfigs: z.record(z.string(), z.string()).default({}),
  solutionConfigs: z.record(z.string(), z.string()).default({}),
  expectedEndState: z.array(checkSchema).default([]),
  hints: z.array(z.string()).default([]),
  exhibit: z.string().optional(),
  interpret: interpretSchema.optional(),
  fault: z.string().optional(),
  sourceRefs: z.array(z.string()).optional(),
  reviewed: z.boolean().default(false),
});

export type SimLab = z.infer<typeof simLabSchema>;

/* ------------------------------------------------------------------ */
/* Loader                                                              */
/* ------------------------------------------------------------------ */

const importedLabs: unknown = [l01, l02, l03, l04, l05, l06, l07, l08, l09, l10, l11, l12];
// Each lab file is a JSON array (one or more labs) so the content validator can read it.
const rawLabs: unknown[] = (importedLabs as unknown[]).flatMap((entry) => (Array.isArray(entry) ? entry : [entry]));

function parseLabs(raw: unknown[]): SimLab[] {
  return raw.map((item, i) => {
    const parsed = simLabSchema.safeParse(item);
    if (!parsed.success) {
      const label = item && typeof item === 'object' && 'id' in item ? String((item as { id: unknown }).id) : `#${i}`;
      throw new Error(`Invalid lab (${label}): ${parsed.error.message}`);
    }
    const lab = parsed.data;
    if (lab.type === 'interpret') {
      if (!lab.exhibit || !lab.interpret) throw new Error(`Interpret lab ${lab.id} needs exhibit and interpret data`);
      if (!lab.interpret.options.some((o) => o.id === lab.interpret!.answerId)) {
        throw new Error(`Interpret lab ${lab.id}: answerId not in options`);
      }
    } else {
      if (lab.devices.length === 0) throw new Error(`Lab ${lab.id} needs devices`);
      if (lab.expectedEndState.length === 0) throw new Error(`Lab ${lab.id} needs expectedEndState checks`);
      if (lab.hints.length < 3) throw new Error(`Lab ${lab.id} needs 3 hints (nudge, specific, solution)`);
    }
    return lab;
  });
}

export const builtinLabs: SimLab[] = parseLabs(rawLabs);

export function getLab(id: string): SimLab | undefined {
  return builtinLabs.find((l) => l.id === id);
}

export const LAB_TYPE_LABELS: Record<SimLab['type'], string> = {
  configure: 'Configure',
  troubleshoot: 'Troubleshoot',
  interpret: 'Interpret',
};

/* ------------------------------------------------------------------ */
/* Runtime builder                                                     */
/* ------------------------------------------------------------------ */

function parseEndpoint(value: string): { device: string; iface: string } | null {
  const idx = value.indexOf(':');
  if (idx < 0) return null;
  const device = value.slice(0, idx).trim();
  const iface = canonicalIface(value.slice(idx + 1));
  return iface ? { device, iface } : null;
}

export function buildLabRuntime(lab: SimLab): LabRuntime {
  const devices: Record<string, DeviceState> = {};
  for (const d of lab.devices) {
    devices[d.name] = createDevice({
      name: d.name,
      kind: d.kind,
      interfaces: d.interfaces,
      vlans: d.vlans,
    });
  }
  const links: LabLink[] = [];
  for (const [a, b] of lab.links) {
    const pa = parseEndpoint(a);
    const pb = parseEndpoint(b);
    if (pa && pb) links.push({ a: pa, b: pb });
  }
  let runtime: LabRuntime = { devices, links };
  for (const [key, cfg] of Object.entries(lab.startingConfigs)) {
    if (!runtime.devices[key]) throw new Error(`Lab ${lab.id}: startingConfigs has unknown device "${key}"`);
    runtime = applyConfigLines(runtime, key, cfg);
  }
  return runtime;
}

export function buildSolutionRuntime(lab: SimLab): LabRuntime {
  let runtime = buildLabRuntime(lab);
  for (const [key, cfg] of Object.entries(lab.solutionConfigs)) {
    runtime = applyConfigLines(runtime, key, cfg);
  }
  return runtime;
}

/* ------------------------------------------------------------------ */
/* Validator                                                           */
/* ------------------------------------------------------------------ */

export interface LabCheckResult {
  label: string;
  passed: boolean;
  detail: string;
}

export interface LabValidation {
  passed: boolean;
  checks: LabCheckResult[];
}

function checkLabel(c: LabCheck, device: DeviceState, ifaceName?: string | null): string {
  if (c.label) return c.label;
  const dev = device.key;
  const ifn = ifaceName ? shortIface(ifaceName) : '';
  switch (c.type) {
    case 'ip-address':
      return `${dev} ${ifn}: IP address ${c.ip} ${c.mask}`;
    case 'interface-up':
      return `${dev} ${ifn} is up (no shutdown)`;
    case 'interface-down':
      return `${dev} ${ifn} is shutdown`;
    case 'switchport-mode':
      return `${dev} ${ifn}: switchport mode ${c.mode}`;
    case 'access-vlan':
      return `${dev} ${ifn}: access VLAN ${c.vlan}`;
    case 'native-vlan':
      return `${dev} ${ifn}: trunk native VLAN ${c.vlan}`;
    case 'allowed-vlan':
      return `${dev} ${ifn}: trunk allows VLAN ${c.vlan}`;
    case 'duplex':
      return `${dev} ${ifn}: duplex ${c.duplex}`;
    case 'duplex-match':
      return `${dev} ${ifn}: link has no duplex mismatch`;
    case 'speed':
      return `${dev} ${ifn}: speed ${c.speed}`;
    case 'channel-group':
      return `${dev} ${ifn}: channel-group ${c.group} mode ${c.mode}`;
    case 'ospf-network':
      return `${dev}: router ospf advertises ${c.network} ${c.wildcard} area ${c.area}`;
    case 'ospf-router-id':
      return `${dev}: OSPF router ID ${c.routerId}`;
    case 'ospf-interface-area':
      return `${dev} ${ifn}: OSPF area ${c.area}`;
    case 'ospf-interface-priority':
      return `${dev} ${ifn}: OSPF priority ${c.priority}`;
    case 'ospf-interface-hello':
      return `${dev} ${ifn}: OSPF hello interval ${c.hello}`;
    case 'ospf-neighbor':
      return `${dev}: FULL OSPF adjacency with ${c.neighbor}`;
    case 'static-route':
      return `${dev}: static route ${c.network} ${c.mask} via ${c.nextHop ?? 'interface'}`;
    case 'default-route':
      return `${dev}: default route via ${c.nextHop}`;
    case 'acl-entry':
      return `${dev}: ACL ${c.acl} line ${(c.index ?? 0) + 1} is "${c.entry}"`;
    case 'acl-direction':
      return `${dev} ${ifn}: ACL ${c.acl} applied ${c.direction === 'in' ? 'inbound' : 'outbound'}`;
    case 'nat-role':
      return `${dev} ${ifn}: NAT ${c.role}`;
    case 'nat-overload':
      return `${dev}: NAT overload uses ACL ${c.acl} via ${c.interface ?? 'the outside interface'}`;
    case 'helper-address':
      return `${dev} ${ifn}: DHCP helper ${c.helper}`;
  }
}

function evaluateCheck(runtime: LabRuntime, c: LabCheck): LabCheckResult {
  const device = runtime.devices[c.device];
  const ifaceName = c.interface ? canonicalIface(c.interface) : null;
  const iface = ifaceName && device ? device.interfaces[ifaceName] : undefined;
  const label = device ? checkLabel(c, device, ifaceName) : `${c.device}: device not found`;
  const fail = (detail: string): LabCheckResult => ({ label, passed: false, detail });

  if (!device) return fail('device not found');
  if (c.interface && !iface) return fail(`interface ${c.interface} not found`);

  switch (c.type) {
    case 'ip-address': {
      const actual = iface!.ip && iface!.mask ? `${iface!.ip} ${iface!.mask}` : 'no IP address';
      return { label, passed: iface!.ip === c.ip && iface!.mask === c.mask, detail: `Actual: ${actual}` };
    }
    case 'interface-up':
      return { label, passed: iface!.adminUp, detail: iface!.adminUp ? 'Interface is up' : 'Interface is administratively down' };
    case 'interface-down':
      return { label, passed: !iface!.adminUp, detail: iface!.adminUp ? 'Interface is still up' : 'Interface is shutdown' };
    case 'switchport-mode':
      return { label, passed: iface!.mode === c.mode, detail: `Actual: mode ${iface!.mode}` };
    case 'access-vlan':
      return {
        label,
        passed: iface!.mode === 'access' && iface!.accessVlan === c.vlan,
        detail: `Actual: mode ${iface!.mode}, access VLAN ${iface!.accessVlan}`,
      };
    case 'native-vlan':
      return {
        label,
        passed: iface!.mode === 'trunk' && iface!.nativeVlan === c.vlan,
        detail: `Actual: mode ${iface!.mode}, native VLAN ${iface!.nativeVlan}`,
      };
    case 'allowed-vlan':
      return {
        label,
        passed: iface!.allowedVlans === 'all' || (Array.isArray(iface!.allowedVlans) && iface!.allowedVlans.includes(c.vlan!)),
        detail: `Actual: allowed VLANs ${iface!.allowedVlans === 'all' ? 'all' : iface!.allowedVlans.join(',')}`,
      };
    case 'duplex':
      return { label, passed: iface!.duplex === c.duplex, detail: `Actual: duplex ${iface!.duplex}` };
    case 'duplex-match': {
      if (!linkUp(runtime, c.device, ifaceName!)) return fail('Interface is down (check shutdown and cabling)');
      const bad = duplexMismatch(runtime, c.device, ifaceName!);
      const local = effectiveDuplex(runtime, c.device, ifaceName!);
      return {
        label,
        passed: !bad,
        detail: bad ? `Actual: local is ${local}-duplex, far end does not match` : `Actual: ${local}-duplex at both ends`,
      };
    }
    case 'speed':
      return { label, passed: iface!.speed === c.speed, detail: `Actual: speed ${iface!.speed}` };
    case 'channel-group': {
      const cg = iface!.channelGroup;
      return {
        label,
        passed: cg?.id === c.group && cg?.mode === c.mode,
        detail: `Actual: ${cg ? `channel-group ${cg.id} mode ${cg.mode}` : 'not in a channel group'}`,
      };
    }
    case 'ospf-network': {
      const ok = device.ospf?.networks.some(
        (n) => n.network === c.network && n.wildcard === c.wildcard && n.area === c.area,
      );
      return {
        label,
        passed: !!ok,
        detail: `Actual: ${device.ospf ? device.ospf.networks.map((n) => `${n.network} ${n.wildcard} area ${n.area}`).join('; ') || 'no networks' : 'no OSPF process'}`,
      };
    }
    case 'ospf-router-id':
      return { label, passed: device.ospf?.routerId === c.routerId, detail: `Actual: ${device.ospf?.routerId ?? 'not configured'}` };
    case 'ospf-interface-area': {
      const eff = ospfOnIface(device, iface!);
      return { label, passed: eff?.area === c.area, detail: `Actual: ${eff ? `area ${eff.area}` : 'OSPF not enabled on interface'}` };
    }
    case 'ospf-interface-priority': {
      const eff = ospfOnIface(device, iface!);
      return {
        label,
        passed: eff?.priority === c.priority,
        detail: `Actual: ${eff ? `priority ${eff.priority}` : 'OSPF not enabled on interface'}`,
      };
    }
    case 'ospf-interface-hello': {
      const eff = ospfOnIface(device, iface!);
      return {
        label,
        passed: eff?.hello === c.hello,
        detail: `Actual: ${eff ? `hello interval ${eff.hello}` : 'OSPF not enabled on interface'}`,
      };
    }
    case 'ospf-neighbor': {
      const neigh = ospfNeighbors(runtime, c.device);
      const ok = hasFullAdjacency(runtime, c.device, c.neighbor!);
      const states = neigh.filter((n) => n.neighborDevice === c.neighbor).map((n) => n.state);
      return {
        label,
        passed: ok,
        detail: `Actual: ${states.length ? `${c.neighbor} state ${states.join(', ')}` : `no neighbor ${c.neighbor}`}`,
      };
    }
    case 'static-route': {
      const ok = device.staticRoutes.some(
        (r) => r.network === c.network && r.mask === c.mask && r.nextHop === c.nextHop,
      );
      return {
        label,
        passed: ok,
        detail: `Actual: ${device.staticRoutes.map((r) => `${r.network} ${r.mask} ${r.nextHop ?? r.iface}`).join('; ') || 'no static routes'}`,
      };
    }
    case 'default-route': {
      const ok = device.staticRoutes.some(
        (r) => r.network === '0.0.0.0' && r.mask === '0.0.0.0' && r.nextHop === c.nextHop,
      );
      return { label, passed: ok, detail: `Actual: ${ok ? `default route via ${c.nextHop}` : 'no matching default route'}` };
    }
    case 'acl-entry': {
      const acl = device.acls.find((a) => a.id === c.acl);
      const entry = acl?.entries[c.index ?? 0];
      const text = entry ? `${entry.action} ${entry.rest}` : '';
      return {
        label,
        passed: text === c.entry,
        detail: `Actual: ${text || '(no entry)'}`,
      };
    }
    case 'acl-direction': {
      const acl = c.direction === 'in' ? iface!.aclIn : iface!.aclOut;
      return { label, passed: acl === c.acl, detail: `Actual: ${acl ? `ACL ${acl}` : 'no ACL applied'}` };
    }
    case 'nat-role':
      return { label, passed: iface!.natRole === c.role, detail: `Actual: ${iface!.natRole ?? 'not set'}` };
    case 'nat-overload': {
      const nat = device.natInsideSource;
      const ok = !!nat && nat.acl === c.acl && nat.iface === (canonicalIface(c.interface ?? '') ?? nat.iface) && nat.overload;
      return {
        label,
        passed: ok,
        detail: `Actual: ${nat ? `list ${nat.acl} interface ${shortIface(nat.iface)}${nat.overload ? ' overload' : ''}` : 'no NAT source rule'}`,
      };
    }
    case 'helper-address':
      return {
        label,
        passed: iface!.helper.includes(c.helper!),
        detail: `Actual: ${iface!.helper.length ? iface!.helper.join(', ') : 'no helper address'}`,
      };
  }
}

export function validateLab(lab: SimLab, runtime: LabRuntime): LabValidation {
  const checks = lab.expectedEndState.map((c) => evaluateCheck(runtime, c));
  return { passed: checks.length > 0 && checks.every((c) => c.passed), checks };
}

export interface InterpretResult {
  correct: boolean;
  correctAnswerText: string;
  explanation: string;
}

export function gradeInterpret(lab: SimLab, choiceId: string): InterpretResult | null {
  if (!lab.interpret) return null;
  const answer = lab.interpret.options.find((o) => o.id === lab.interpret!.answerId);
  return {
    correct: choiceId === lab.interpret.answerId,
    correctAnswerText: answer?.text ?? '',
    explanation: lab.interpret.explanation,
  };
}

/* ------------------------------------------------------------------ */
/* Compare to solution                                                 */
/* ------------------------------------------------------------------ */

export interface DeviceDiff {
  device: string;
  /** Lines in your config that the solution does not have (remove them). */
  extra: string[];
  /** Lines the solution has that your config is missing (add them). */
  missing: string[];
}

function configBody(device: DeviceState): string[] {
  return runningConfigLines(device).filter((l) => l.trim() !== '' && l.trim() !== '!');
}

export function diffWithSolution(lab: SimLab, runtime: LabRuntime): DeviceDiff[] {
  const solution = buildSolutionRuntime(lab);
  const diffs: DeviceDiff[] = [];
  for (const key of Object.keys(runtime.devices)) {
    const yours = configBody(runtime.devices[key]);
    const want = configBody(solution.devices[key]);
    const yourCount = new Map<string, number>();
    for (const line of yours) yourCount.set(line, (yourCount.get(line) ?? 0) + 1);
    const missing: string[] = [];
    for (const line of want) {
      const have = yourCount.get(line) ?? 0;
      if (have > 0) yourCount.set(line, have - 1);
      else missing.push(line);
    }
    const wantCount = new Map<string, number>();
    for (const line of want) wantCount.set(line, (wantCount.get(line) ?? 0) + 1);
    const extra: string[] = [];
    for (const line of yours) {
      const have = wantCount.get(line) ?? 0;
      if (have > 0) wantCount.set(line, have - 1);
      else extra.push(line);
    }
    if (missing.length > 0 || extra.length > 0) diffs.push({ device: key, extra, missing });
  }
  return diffs;
}
