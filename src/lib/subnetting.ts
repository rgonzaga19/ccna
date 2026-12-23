/**
 * Subnetting and addressing drill engine (topics 1.3 and 1.4).
 * Every answer is computed by the functions in this file. Nothing is hard-coded.
 */

export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function pick<T>(rng: Rng, arr: readonly T[]): T {
  return arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))];
}

function shuffle<T>(rng: Rng, arr: readonly T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

let problemCounter = 0;
function newId(rng: Rng): string {
  problemCounter += 1;
  return `drill-${Math.floor(rng() * 0xffffffff).toString(36)}-${problemCounter}`;
}

/* ------------------------------------------------------------------ */
/* IPv4                                                                */
/* ------------------------------------------------------------------ */

export function parseIpv4(ip: string): number | null {
  const parts = ip.trim().split('.');
  if (parts.length !== 4) return null;
  let n = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    if (part.length > 1 && part.startsWith('0')) return null;
    const v = Number(part);
    if (v > 255) return null;
    n = n * 256 + v;
  }
  return n >>> 0;
}

export function formatIpv4(n: number): string {
  const v = n >>> 0;
  return `${(v >>> 24) & 255}.${(v >>> 16) & 255}.${(v >>> 8) & 255}.${v & 255}`;
}

export function maskFromPrefix(prefix: number): number {
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
    throw new Error(`Invalid IPv4 prefix: ${prefix}`);
  }
  return prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
}

export function wildcardFromPrefix(prefix: number): number {
  return ~maskFromPrefix(prefix) >>> 0;
}

/** Returns the prefix length for a contiguous mask, or null when the mask is not valid. */
export function prefixFromMask(mask: string | number): number | null {
  const n = typeof mask === 'string' ? parseIpv4(mask) : mask >>> 0;
  if (n === null) return null;
  const inv = ~n >>> 0;
  // A valid mask has all 1s then all 0s, so inverted + 1 must be a power of two.
  if (((inv + 1) & inv) !== 0) return null;
  let count = 0;
  let v = n;
  while (v & 0x80000000) {
    count += 1;
    v = (v << 1) >>> 0;
  }
  return count;
}

export interface SubnetInfo {
  ip: string;
  prefix: number;
  network: string;
  broadcast: string;
  firstHost: string;
  lastHost: string;
  mask: string;
  wildcard: string;
  totalAddresses: number;
  usableHosts: number;
}

/**
 * All address math for one IPv4 address with a prefix.
 * /31 (RFC 3021 point-to-point): 2 usable hosts, first = network, last = broadcast.
 * /32 (host route): 1 usable address, network = broadcast = host.
 */
export function subnetInfo(ip: string, prefix: number): SubnetInfo {
  const n = parseIpv4(ip);
  if (n === null) throw new Error(`Invalid IPv4 address: ${ip}`);
  const mask = maskFromPrefix(prefix);
  const wildcard = ~mask >>> 0;
  const network = (n & mask) >>> 0;
  const totalAddresses = 2 ** (32 - prefix);
  const broadcast = (network + totalAddresses - 1) >>> 0;
  const special = prefix >= 31;
  const first = special ? network : network + 1;
  const last = special ? broadcast : broadcast - 1;
  const usableHosts = special ? totalAddresses : totalAddresses - 2;
  return {
    ip: formatIpv4(n),
    prefix,
    network: formatIpv4(network),
    broadcast: formatIpv4(broadcast),
    firstHost: formatIpv4(first),
    lastHost: formatIpv4(last),
    mask: formatIpv4(mask),
    wildcard: formatIpv4(wildcard),
    totalAddresses,
    usableHosts,
  };
}

/**
 * Do two IPv4 addresses sit in the same subnet for this prefix?
 */
export function sameSubnet(ipA: string, ipB: string, prefix: number): boolean {
  const a = parseIpv4(ipA);
  const b = parseIpv4(ipB);
  if (a === null || b === null) throw new Error('Invalid IPv4 address');
  const mask = maskFromPrefix(prefix);
  return ((a & mask) >>> 0) === ((b & mask) >>> 0);
}

/**
 * Longest prefix (smallest subnet) that gives at least `hosts` usable addresses on a LAN.
 * Uses the standard LAN rule usable = 2^h - 2, so the smallest block is /30 (2 usable).
 */
export function smallestPrefix(hosts: number): number {
  const need = Math.ceil(hosts);
  if (!Number.isFinite(hosts) || need < 1 || need > 2 ** 30 - 2) {
    throw new Error(`Invalid host count: ${hosts}`);
  }
  for (let prefix = 30; prefix >= 0; prefix--) {
    const usable = 2 ** (32 - prefix) - 2;
    if (usable >= need) return prefix;
  }
  throw new Error(`Invalid host count: ${hosts}`);
}

export type Ipv4Category = 'public' | 'private' | 'apipa' | 'loopback';

export function addressCategory(ip: string): Ipv4Category {
  const n = parseIpv4(ip);
  if (n === null) throw new Error(`Invalid IPv4 address: ${ip}`);
  const a = (n >>> 24) & 255;
  const b = (n >>> 16) & 255;
  if (a === 127) return 'loopback';
  if (a === 169 && b === 254) return 'apipa';
  if (a === 10) return 'private';
  if (a === 172 && b >= 16 && b <= 31) return 'private';
  if (a === 192 && b === 168) return 'private';
  return 'public';
}

/* ------------------------------------------------------------------ */
/* Magic number and binary views                                       */
/* ------------------------------------------------------------------ */

function ordinal(n: number): string {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

/** Magic number ("block size") hint for a prefix. */
export function magicNumberHint(prefix: number): string {
  const block = 2 ** (32 - prefix);
  if (prefix === 0 || prefix === 32) return `Block size = ${block} address${block === 1 ? '' : 'es'}.`;
  if (prefix % 8 === 0) {
    const octet = prefix / 8; // 0-based index of the octet that resets to 0
    return `Magic number = ${block}. The mask ends on an octet boundary, so the ${ordinal(octet + 1)} octet is always 0 and each next subnet adds ${block}.`;
  }
  const octet = Math.floor(prefix / 8);
  const step = 2 ** (8 - (prefix % 8));
  const multiples: number[] = [];
  for (let v = 0; v <= 255; v += step) multiples.push(v);
  return `Magic number = ${step} in the ${ordinal(octet + 1)} octet (256 minus the mask value in that octet). Multiples: ${multiples.join(', ')}. The network address uses the largest multiple that is not more than the IP.`;
}

export interface BinaryRow {
  label: string;
  bits: string;
}

export interface BinaryView {
  caption: string;
  rows: BinaryRow[];
}

function toBits(n: number): string {
  return (n >>> 0).toString(2).padStart(32, '0');
}

function spaceOctets(bits: string): string {
  return bits.replace(/(.{8})(?=.)/g, '$1 ');
}

export function ipv4BinaryView(ip: string, prefix: number): BinaryView {
  const n = parseIpv4(ip);
  if (n === null) throw new Error(`Invalid IPv4 address: ${ip}`);
  const mask = maskFromPrefix(prefix);
  const network = (n & mask) >>> 0;
  return {
    caption: `${ip}/${prefix}: the first ${prefix} bits are network bits, the last ${32 - prefix} are host bits.`,
    rows: [
      { label: 'Address', bits: spaceOctets(toBits(n)) },
      { label: 'Mask', bits: spaceOctets(toBits(mask)) },
      { label: 'Network', bits: spaceOctets(toBits(network)) },
    ],
  };
}

export function ipv6BinaryView(addr: string): BinaryView {
  const g = parseIpv6(addr);
  if (!g) throw new Error(`Invalid IPv6 address: ${addr}`);
  const bins = g.map((v) => v.toString(2).padStart(16, '0'));
  return {
    caption: 'Each hex digit is 4 bits. The left 64 bits are the prefix, the right 64 bits are the interface ID.',
    rows: [
      { label: 'Hex', bits: g.map((v) => v.toString(16).padStart(4, '0')).join(' ') },
      { label: 'Binary', bits: `${bins.slice(0, 4).join(' ')} | ${bins.slice(4).join(' ')}` },
    ],
  };
}

/* ------------------------------------------------------------------ */
/* VLSM                                                                */
/* ------------------------------------------------------------------ */

export interface VlsmRequest {
  name: string;
  hosts: number;
}

export interface VlsmAllocation {
  name: string;
  hosts: number;
  prefix: number;
  mask: string;
  blockSize: number;
  network: string;
  firstHost: string;
  lastHost: string;
  broadcast: string;
}

/**
 * Allocate variable-length blocks inside one base network.
 * Requests are sorted largest first. Each block starts on a multiple of its own size.
 */
export function vlsmAllocate(baseIp: string, basePrefix: number, requests: VlsmRequest[]): VlsmAllocation[] {
  const baseInt = parseIpv4(baseIp);
  if (baseInt === null) throw new Error(`Invalid IPv4 address: ${baseIp}`);
  const baseNet = (baseInt & maskFromPrefix(basePrefix)) >>> 0;
  const baseEnd = baseNet + 2 ** (32 - basePrefix) - 1;
  const sized = requests.map((r, index) => {
    const prefix = smallestPrefix(r.hosts);
    return { ...r, prefix, blockSize: 2 ** (32 - prefix), index };
  });
  sized.sort((a, b) => b.blockSize - a.blockSize || a.index - b.index);
  let cursor = baseNet;
  const out: VlsmAllocation[] = [];
  for (const r of sized) {
    const rem = cursor % r.blockSize;
    if (rem !== 0) cursor += r.blockSize - rem;
    if (cursor + r.blockSize - 1 > baseEnd) {
      throw new Error(`VLSM allocation does not fit in ${formatIpv4(baseNet)}/${basePrefix}`);
    }
    const info = subnetInfo(formatIpv4(cursor), r.prefix);
    out.push({
      name: r.name,
      hosts: r.hosts,
      prefix: r.prefix,
      mask: info.mask,
      blockSize: r.blockSize,
      network: info.network,
      firstHost: info.firstHost,
      lastHost: info.lastHost,
      broadcast: info.broadcast,
    });
    cursor += r.blockSize;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* IPv6                                                                */
/* ------------------------------------------------------------------ */

export function parseIpv6(input: string): number[] | null {
  const s = input.trim().toLowerCase();
  if (s === '' || s.includes('%')) return null;
  const parts = s.split('::');
  if (parts.length > 2) return null;
  const parseGroups = (str: string): number[] | null => {
    if (str === '') return [];
    const out: number[] = [];
    for (const g of str.split(':')) {
      if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
      out.push(parseInt(g, 16));
    }
    return out;
  };
  if (parts.length === 1) {
    const g = parseGroups(parts[0]);
    return g && g.length === 8 ? g : null;
  }
  const head = parseGroups(parts[0]);
  const tail = parseGroups(parts[1]);
  if (!head || !tail) return null;
  const missing = 8 - head.length - tail.length;
  if (missing < 1) return null;
  return [...head, ...Array<number>(missing).fill(0), ...tail];
}

export function expandIpv6(addr: string): string {
  const g = parseIpv6(addr);
  if (!g) throw new Error(`Invalid IPv6 address: ${addr}`);
  return g.map((v) => v.toString(16).padStart(4, '0')).join(':');
}

/** RFC 5952 shortening: lowercase, no leading zeros, one "::" for the longest zero run (first on tie). */
export function shortenIpv6(addr: string): string {
  const g = parseIpv6(addr);
  if (!g) throw new Error(`Invalid IPv6 address: ${addr}`);
  const hex = g.map((v) => v.toString(16));
  let bestStart = -1;
  let bestLen = 0;
  let i = 0;
  while (i < 8) {
    if (g[i] === 0) {
      let j = i;
      while (j < 8 && g[j] === 0) j++;
      const len = j - i;
      if (len > bestLen) {
        bestStart = i;
        bestLen = len;
      }
      i = j;
    } else {
      i++;
    }
  }
  if (bestLen < 2) return hex.join(':');
  const before = hex.slice(0, bestStart).join(':');
  const after = hex.slice(bestStart + bestLen).join(':');
  return `${before}::${after}`;
}

export type Ipv6Type =
  | 'global-unicast'
  | 'link-local'
  | 'unique-local'
  | 'multicast'
  | 'loopback'
  | 'unspecified'
  | 'other';

export function ipv6Type(addr: string): Ipv6Type {
  const g = parseIpv6(addr);
  if (!g) throw new Error(`Invalid IPv6 address: ${addr}`);
  const first = g[0];
  if (g.every((v) => v === 0)) return 'unspecified';
  if (g.slice(0, 7).every((v) => v === 0) && g[7] === 1) return 'loopback';
  if ((first & 0xfe00) === 0xfc00) return 'unique-local';
  if ((first & 0xffc0) === 0xfe80) return 'link-local';
  if ((first & 0xe000) === 0x2000) return 'global-unicast';
  if ((first & 0xff00) === 0xff00) return 'multicast';
  return 'other';
}

export function parseMac(mac: string): number[] | null {
  const hex = mac.trim().toLowerCase().replace(/[:\-.\s]/g, '');
  if (!/^[0-9a-f]{12}$/.test(hex)) return null;
  const out: number[] = [];
  for (let i = 0; i < 12; i += 2) out.push(parseInt(hex.slice(i, i + 2), 16));
  return out;
}

export function formatMac(bytes: number[]): string {
  return bytes.map((b) => b.toString(16).padStart(2, '0')).join(':');
}

/**
 * Modified EUI-64 interface ID from a MAC address:
 * flip the U/L bit (bit 7, XOR 0x02) of the first byte, then insert ff:fe in the middle.
 */
export function eui64InterfaceId(mac: string): string {
  const b = parseMac(mac);
  if (!b) throw new Error(`Invalid MAC address: ${mac}`);
  const groups = [
    ((b[0] ^ 0x02) << 8) | b[1],
    (b[2] << 8) | 0xff,
    (0xfe << 8) | b[3],
    (b[4] << 8) | b[5],
  ];
  return groups.map((v) => v.toString(16).padStart(4, '0')).join(':');
}

/** Build a shortened IPv6 address from a /64 prefix and a MAC address (modified EUI-64). */
export function ipv6WithEui64(prefix: string, mac: string): string {
  const [ipPart, lenPart] = prefix.split('/');
  const len = lenPart === undefined ? 64 : Number(lenPart);
  const p = parseIpv6(ipPart);
  if (!p || len !== 64) throw new Error(`Expected a /64 prefix, got: ${prefix}`);
  const b = parseMac(mac);
  if (!b) throw new Error(`Invalid MAC address: ${mac}`);
  const iid = [
    ((b[0] ^ 0x02) << 8) | b[1],
    (b[2] << 8) | 0xff,
    (0xfe << 8) | b[3],
    (b[4] << 8) | b[5],
  ];
  const groups = [...p.slice(0, 4), ...iid];
  return shortenIpv6(groups.map((v) => v.toString(16).padStart(4, '0')).join(':'));
}

/* ------------------------------------------------------------------ */
/* Drill problems                                                      */
/* ------------------------------------------------------------------ */

export type SubnetSkillId =
  | 'ipv4-basic'
  | 'smallest-prefix'
  | 'vlsm'
  | 'same-subnet'
  | 'address-type'
  | 'ipv6';

export const SUBNET_SKILLS: { id: SubnetSkillId; label: string; description: string }[] = [
  { id: 'ipv4-basic', label: 'IPv4 subnet math', description: 'Network, broadcast, first/last host, mask, wildcard' },
  { id: 'smallest-prefix', label: 'Smallest prefix', description: 'Pick the smallest prefix for a host count' },
  { id: 'vlsm', label: 'VLSM', description: 'Allocate a /24 across 4 LANs and 2 point-to-point links' },
  { id: 'same-subnet', label: 'Subnet fault', description: 'Find the wrong mask or IP from a ping symptom' },
  { id: 'address-type', label: 'Address types', description: 'Public, private, APIPA, or loopback' },
  { id: 'ipv6', label: 'IPv6', description: 'Shorten, expand, type, EUI-64, prefix and subnet ID' },
];

export type DrillFieldKind =
  | 'ipv4'
  | 'mask'
  | 'prefix'
  | 'prefix-ipv4'
  | 'ipv6-full'
  | 'ipv6-short'
  | 'ipv6-prefix'
  | 'hex'
  | 'eui64'
  | 'text';

export interface DrillField {
  id: string;
  label: string;
  kind: DrillFieldKind;
  /** The canonical (correct) answer, shown after grading. */
  answer: string;
  placeholder?: string;
}

export interface DrillChoice {
  id: string;
  text: string;
}

export type DrillFormat = 'fields' | 'choice';

export interface DrillProblem {
  id: string;
  skill: SubnetSkillId;
  title: string;
  prompt: string;
  given: string[];
  format: DrillFormat;
  fields: DrillField[];
  choices: DrillChoice[];
  answerId?: string;
  solution: string[];
  magicHint: string;
  binary?: BinaryView;
}

/** Normalize a typed answer for comparison. Returns null when the input is not valid for the field kind. */
export function normalizeDrillAnswer(kind: DrillFieldKind, value: string): string | null {
  const raw = value.trim();
  switch (kind) {
    case 'ipv4':
    case 'mask': {
      const n = parseIpv4(raw);
      return n === null ? null : formatIpv4(n);
    }
    case 'prefix': {
      const m = /^\/?(\d{1,2})$/.exec(raw);
      if (!m) return null;
      const p = Number(m[1]);
      return p >= 0 && p <= 32 ? String(p) : null;
    }
    case 'prefix-ipv4': {
      const m = /^(\d{1,3}(?:\.\d{1,3}){3})\s*\/\s*(\d{1,2})$/.exec(raw);
      if (!m) return null;
      const n = parseIpv4(m[1]);
      const p = Number(m[2]);
      if (n === null || p > 32) return null;
      return `${formatIpv4(n)}/${p}`;
    }
    case 'ipv6-full': {
      const t = raw.toLowerCase();
      return /^[0-9a-f]{4}(?::[0-9a-f]{4}){7}$/.test(t) ? t : null;
    }
    case 'ipv6-short': {
      const t = raw.toLowerCase();
      return parseIpv6(t) ? t : null;
    }
    case 'ipv6-prefix': {
      const parts = raw.split('/');
      if (parts.length !== 2) return null;
      const t = parts[0].trim().toLowerCase();
      if (!parseIpv6(t)) return null;
      const len = Number(parts[1].trim());
      if (!Number.isInteger(len) || len < 0 || len > 128) return null;
      return `${expandIpv6(t)}/${len}`;
    }
    case 'hex': {
      const m = /^(?:0x)?([0-9a-f]+)$/i.exec(raw.replace(/\s+/g, ''));
      if (!m) return null;
      return parseInt(m[1], 16).toString(16);
    }
    case 'eui64': {
      const hex = raw.toLowerCase().replace(/[:\-\s.]/g, '');
      return /^[0-9a-f]{16}$/.test(hex) ? hex : null;
    }
    case 'text':
      return raw.toLowerCase().replace(/\s+/g, ' ');
  }
}

export interface DrillPartResult {
  id: string;
  label: string;
  userAnswer: string;
  correctAnswer: string;
  correct: boolean;
}

export interface DrillGrade {
  correct: boolean;
  parts: DrillPartResult[];
}

/** Grade a response. Field problems use field ids as keys; choice problems use the key "choice". */
export function gradeDrill(problem: DrillProblem, response: Record<string, string>): DrillGrade {
  if (problem.format === 'choice') {
    const selectedId = response.choice ?? '';
    const selected = problem.choices.find((c) => c.id === selectedId);
    const answer = problem.choices.find((c) => c.id === problem.answerId);
    const correct = selectedId !== '' && selectedId === problem.answerId;
    return {
      correct,
      parts: [
        {
          id: 'choice',
          label: 'Your answer',
          userAnswer: selected ? selected.text : '',
          correctAnswer: answer ? answer.text : '',
          correct,
        },
      ],
    };
  }
  const parts: DrillPartResult[] = problem.fields.map((field) => {
    const user = response[field.id] ?? '';
    const expected = normalizeDrillAnswer(field.kind, field.answer);
    const got = normalizeDrillAnswer(field.kind, user);
    const correct = got !== null && expected !== null && got === expected;
    return { id: field.id, label: field.label, userAnswer: user.trim(), correctAnswer: field.answer, correct };
  });
  return { correct: parts.every((p) => p.correct), parts };
}

/* ------------------------------------------------------------------ */
/* Generators                                                          */
/* ------------------------------------------------------------------ */

function randomPrivateIp(rng: Rng): string {
  const which = randInt(rng, 0, 2);
  if (which === 0) return `10.${randInt(rng, 0, 255)}.${randInt(rng, 0, 255)}.${randInt(rng, 1, 254)}`;
  if (which === 1) return `172.${randInt(rng, 16, 31)}.${randInt(rng, 0, 255)}.${randInt(rng, 1, 254)}`;
  return `192.168.${randInt(rng, 0, 255)}.${randInt(rng, 1, 254)}`;
}

/** A random private network address aligned to the given prefix (24, 25 or 26). */
function randomPrivateNetwork(rng: Rng, prefix: number): number {
  const base =
    randInt(rng, 0, 2) === 0
      ? parseIpv4(`10.${randInt(rng, 0, 255)}.${randInt(rng, 0, 255)}.${randInt(rng, 0, 254)}`)!
      : randInt(rng, 0, 1) === 0
        ? parseIpv4(`172.${randInt(rng, 16, 31)}.${randInt(rng, 0, 255)}.${randInt(rng, 0, 254)}`)!
        : parseIpv4(`192.168.${randInt(rng, 0, 254)}.${randInt(rng, 0, 254)}`)!;
  return (base & maskFromPrefix(prefix)) >>> 0;
}

function genIpv4Basic(rng: Rng): DrillProblem {
  const prefix = pick(rng, [16, 20, 22, 24, 24, 25, 25, 26, 26, 27, 27, 28, 28, 29, 30]);
  const ip = randomPrivateIp(rng);
  const info = subnetInfo(ip, prefix);
  const blockSize = 2 ** (32 - prefix);
  const n = parseIpv4(ip)!;
  let roundStep: string;
  if (prefix >= 24) {
    const lastOctet = n & 255;
    roundStep = `In the 4th octet, round ${lastOctet} down to a multiple of ${blockSize}: ${lastOctet} → ${lastOctet - (lastOctet % blockSize)}. Network = ${info.network}.`;
  } else if (prefix >= 16) {
    const third = (n >>> 8) & 255;
    const step = 2 ** (24 - prefix);
    roundStep = `In the 3rd octet, round ${third} down to a multiple of ${step}: ${third} → ${third - (third % step)}. Network = ${info.network}.`;
  } else {
    roundStep = `Round the IP down to a multiple of ${blockSize}. Network = ${info.network}.`;
  }
  return {
    id: newId(rng),
    skill: 'ipv4-basic',
    title: 'IPv4 subnet math',
    prompt: `For ${ip}/${prefix}, find the network address, broadcast address, first and last host, subnet mask, and wildcard mask.`,
    given: [`Address: ${ip}/${prefix}`],
    format: 'fields',
    fields: [
      { id: 'network', label: 'Network address', kind: 'ipv4', answer: info.network, placeholder: 'e.g. 192.168.1.0' },
      { id: 'broadcast', label: 'Broadcast address', kind: 'ipv4', answer: info.broadcast, placeholder: 'e.g. 192.168.1.255' },
      { id: 'first', label: 'First usable host', kind: 'ipv4', answer: info.firstHost },
      { id: 'last', label: 'Last usable host', kind: 'ipv4', answer: info.lastHost },
      { id: 'mask', label: 'Subnet mask', kind: 'mask', answer: info.mask, placeholder: 'e.g. 255.255.255.0' },
      { id: 'wildcard', label: 'Wildcard mask', kind: 'mask', answer: info.wildcard, placeholder: 'e.g. 0.0.0.255' },
    ],
    choices: [],
    solution: [
      `Block size = 2^(32 - ${prefix}) = ${blockSize} addresses per subnet.`,
      roundStep,
      `Broadcast = network + block size - 1 = ${info.network} + ${blockSize - 1} = ${info.broadcast}.`,
      `Host range: ${info.firstHost} to ${info.lastHost} = ${info.usableHosts} usable hosts.`,
      `Mask = /${prefix} = ${info.mask}. Wildcard = 255.255.255.255 minus the mask = ${info.wildcard}.`,
    ],
    magicHint: magicNumberHint(prefix),
    binary: ipv4BinaryView(ip, prefix),
  };
}

function genSmallestPrefix(rng: Rng): DrillProblem {
  const hosts = randInt(rng, 1, 700);
  const prefix = smallestPrefix(hosts);
  const hostBits = 32 - prefix;
  const usable = 2 ** hostBits - 2;
  const smaller = hostBits > 1 ? 2 ** (hostBits - 1) - 2 : 0;
  const mask = formatIpv4(maskFromPrefix(prefix));
  return {
    id: newId(rng),
    skill: 'smallest-prefix',
    title: 'Smallest prefix',
    prompt: `A LAN needs at least ${hosts} usable host addresses. What is the smallest prefix that fits, and what is its subnet mask?`,
    given: [`Usable hosts needed: ${hosts}`],
    format: 'fields',
    fields: [
      { id: 'prefix', label: 'Smallest prefix (e.g. /26)', kind: 'prefix', answer: `/${prefix}`, placeholder: '/yy' },
      { id: 'mask', label: 'Subnet mask', kind: 'mask', answer: mask, placeholder: 'e.g. 255.255.255.0' },
    ],
    choices: [],
    solution: [
      'Usable hosts = 2^h - 2, where h is the number of host bits.',
      `h = ${hostBits - 1}: 2^${hostBits - 1} - 2 = ${smaller} hosts — too small for ${hosts}.`,
      `h = ${hostBits}: 2^${hostBits} - 2 = ${usable} hosts — enough.`,
      `Prefix = 32 - ${hostBits} = /${prefix}. Mask = ${mask}.`,
    ],
    magicHint: `Powers of two: 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024. Find the smallest power of two that is at least ${hosts} + 2, then prefix = 32 - exponent.`,
  };
}

function genVlsm(rng: Rng): DrillProblem {
  const basePattern = randInt(rng, 0, 2);
  const baseNetwork =
    basePattern === 0
      ? `10.${randInt(rng, 0, 255)}.${randInt(rng, 0, 255)}.0`
      : basePattern === 1
        ? `172.${randInt(rng, 16, 31)}.${randInt(rng, 0, 255)}.0`
        : `192.168.${randInt(rng, 1, 254)}.0`;
  const baseIp = `${baseNetwork}`;
  const sizes = shuffle(rng, [
    { min: 63, max: 126 },
    { min: 31, max: 62 },
    { min: 15, max: 30 },
    { min: 7, max: 14 },
  ]);
  const lans = ['LAN A', 'LAN B', 'LAN C', 'LAN D'].map((name, i) => ({
    name,
    hosts: randInt(rng, sizes[i].min, sizes[i].max),
  }));
  const requests: VlsmRequest[] = [...lans, { name: 'WAN 1', hosts: 2 }, { name: 'WAN 2', hosts: 2 }];
  const allocations = vlsmAllocate(baseIp, 24, requests);
  const byName = new Map(allocations.map((a) => [a.name, a]));
  return {
    id: newId(rng),
    skill: 'vlsm',
    title: 'VLSM allocation',
    prompt: `Allocate ${baseIp}/24 across the 4 LANs and 2 point-to-point links. For each one, give the network/prefix. Use the smallest block that fits, largest block first.`,
    given: [`Base network: ${baseIp}/24`, ...requests.map((r) => `${r.name}: ${r.hosts} hosts`)],
    format: 'fields',
    fields: requests.map((r, i) => {
      const a = byName.get(r.name)!;
      return {
        id: `alloc-${i + 1}`,
        label: `${r.name} (${r.hosts} hosts) — network/prefix`,
        kind: 'prefix-ipv4' as const,
        answer: `${a.network}/${a.prefix}`,
        placeholder: 'x.x.x.x/yy',
      };
    }),
    choices: [],
    solution: [
      'VLSM rule: put the largest LAN first, then work down in size. Each subnet starts at a multiple of its own block size.',
      ...allocations.map(
        (a) =>
          `${a.name} (${a.hosts} hosts): needs /${a.prefix} (block ${a.blockSize}) → ${a.network}/${a.prefix}, hosts ${a.firstHost}–${a.lastHost}, broadcast ${a.broadcast}.`,
      ),
      'Point-to-point links only need 2 addresses, so they each get /30 (block 4).',
      `Check: every block fits inside ${baseIp}/24 and no blocks overlap.`,
    ],
    magicHint: 'Magic numbers inside a /24: /25 = 128, /26 = 64, /27 = 32, /28 = 16, /29 = 8, /30 = 4. Start each new subnet on a multiple of its block size.',
  };
}

function genSameSubnet(rng: Rng): DrillProblem {
  const prefix = pick(rng, [24, 25, 26]);
  const blockSize = 2 ** (32 - prefix);
  const baseNet = randomPrivateNetwork(rng, prefix);
  const variant = pick(rng, ['server-mask', 'server-ip', 'gateway-mask']);

  // Host sits in the first half of the subnet; the server sits in the second half.
  const hostOffset = randInt(rng, 10, Math.min(blockSize / 2 - 2, 110));
  const serverOffset = randInt(rng, blockSize / 2 + 1, blockSize - 3);
  const hostIp = baseNet + hostOffset;
  const gatewayIp = baseNet + 1;
  const serverIp = baseNet + serverOffset;

  let gatewayPrefix = prefix;
  let serverPrefix = prefix;
  let serverAddr = serverIp;
  let faultDevice: 'Server' | 'Gateway' = 'Server';
  if (variant === 'server-mask') {
    serverPrefix = prefix + 1;
  } else if (variant === 'server-ip') {
    const foreignOffset = randInt(rng, 2, blockSize - 2);
    serverAddr = (baseNet + blockSize + foreignOffset) >>> 0;
  } else {
    gatewayPrefix = prefix + 1;
    faultDevice = 'Gateway';
  }

  const hostLine = `${formatIpv4(hostIp)}/${prefix}`;
  const gatewayLine = `${formatIpv4(gatewayIp)}/${gatewayPrefix}`;
  const serverLine = `${formatIpv4(serverAddr)}/${serverPrefix}`;
  const correctLine = faultDevice === 'Server' ? `${formatIpv4(serverIp)}/${prefix}` : `${formatIpv4(gatewayIp)}/${prefix}`;

  const otherDevice = faultDevice === 'Server' ? 'Gateway' : 'Server';
  const otherFix = otherDevice === 'Gateway' ? `${formatIpv4(gatewayIp)}/${prefix - 1}` : `${formatIpv4(serverIp)}/${prefix - 1}`;
  const choices = shuffle(rng, [
    { id: 'correct', text: `${faultDevice} should be ${correctLine}` },
    { id: 'host-fix', text: `Host should be ${formatIpv4(hostIp)}/${prefix - 1}` },
    { id: 'other-fix', text: `${otherDevice} should be ${otherFix}` },
    { id: 'no-fault', text: 'No fault — all three devices are in the same subnet' },
  ]);

  const networkOf = (line: string) => {
    const [ip, p] = line.split('/');
    return `${subnetInfo(ip, Number(p)).network}/${p}`;
  };
  const faultStep =
    variant === 'server-mask'
      ? `Server: the /${serverPrefix} mask is too small. It does not match the /${prefix} subnet, so the server treats the host as remote. The server mask must be /${prefix}.`
      : variant === 'server-ip'
        ? `Server: the IP ${formatIpv4(serverAddr)} is outside ${formatIpv4(baseNet)}/${prefix}. The server IP must be in the same subnet, for example ${formatIpv4(serverIp)}/${prefix}.`
        : `Gateway: the /${gatewayPrefix} mask is too small. The gateway sees the server ${formatIpv4(serverIp)} as remote and does not forward its traffic. The gateway mask must be /${prefix}.`;

  return {
    id: newId(rng),
    skill: 'same-subnet',
    title: 'Subnet fault',
    prompt:
      'A host can ping its default gateway but cannot ping a server. All three devices must be in the same subnet. Which single config line is wrong, and what should it be?',
    given: [`Host: ${hostLine}`, `Gateway: ${gatewayLine}`, `Server: ${serverLine}`],
    format: 'choice',
    fields: [],
    choices,
    answerId: 'correct',
    solution: [
      `Host ${hostLine}: with its own mask it is in network ${networkOf(hostLine)}.`,
      `Gateway ${gatewayLine}: with its own mask it is in network ${networkOf(gatewayLine)}.`,
      `Server ${serverLine}: with its own mask it is in network ${networkOf(serverLine)}.`,
      `Correct subnet: ${formatIpv4(baseNet)}/${prefix}.`,
      faultStep,
      'Symptom check: the host can ping the gateway (same subnet) but not the server.',
    ],
    magicHint: `With a /${prefix} mask the block size is ${blockSize} addresses. Every device must use the same mask /${prefix}.`,
    binary: ipv4BinaryView(formatIpv4(hostIp), prefix),
  };
}

function genAddressType(rng: Rng): DrillProblem {
  const kind = pick(rng, ['private', 'private', 'private', 'public', 'public', 'public', 'apipa', 'loopback']);
  let ip: string;
  if (kind === 'private') {
    const which = pick(rng, [0, 1, 2]);
    ip =
      which === 0
        ? `10.${randInt(rng, 0, 255)}.${randInt(rng, 0, 255)}.${randInt(rng, 1, 254)}`
        : which === 1
          ? `172.${randInt(rng, 16, 31)}.${randInt(rng, 0, 255)}.${randInt(rng, 1, 254)}`
          : `192.168.${randInt(rng, 0, 255)}.${randInt(rng, 1, 254)}`;
  } else if (kind === 'apipa') {
    ip = `169.254.${randInt(rng, 0, 255)}.${randInt(rng, 1, 254)}`;
  } else if (kind === 'loopback') {
    ip = `127.${randInt(rng, 0, 255)}.${randInt(rng, 0, 255)}.${randInt(rng, 1, 254)}`;
  } else {
    const special = randInt(rng, 0, 4);
    if (special === 0) ip = `172.${pick(rng, [15, 32, 48])}.${randInt(rng, 0, 255)}.${randInt(rng, 1, 254)}`;
    else if (special === 1) ip = `192.${pick(rng, [167, 169, 172])}.${randInt(rng, 0, 255)}.${randInt(rng, 1, 254)}`;
    else if (special === 2) ip = `169.${pick(rng, [253, 1, 100])}.${randInt(rng, 0, 255)}.${randInt(rng, 1, 254)}`;
    else
      ip = `${pick(rng, [1, 3, 8, 11, 23, 31, 44, 52, 66, 81, 99, 104, 113, 128, 139, 151, 157, 170, 185, 198, 203, 212, 216, 223])}.${randInt(rng, 0, 255)}.${randInt(rng, 0, 255)}.${randInt(rng, 1, 254)}`;
  }
  const actual = addressCategory(ip);
  const a = Number(ip.split('.')[0]);
  const b = Number(ip.split('.')[1]);
  let why: string;
  if (actual === 'loopback') {
    why = `${ip} starts with 127. 127.0.0.0/8 is reserved for loopback.`;
  } else if (actual === 'apipa') {
    why = `${ip} starts with 169.254. 169.254.0.0/16 is APIPA (link-local), used when no DHCP server answers.`;
  } else if (actual === 'private') {
    if (a === 10) why = `${ip} is inside 10.0.0.0/8 — a private range.`;
    else if (a === 172) why = `The second octet ${b} is in 16–31, so ${ip} is inside 172.16.0.0/12 — a private range.`;
    else why = `${ip} is inside 192.168.0.0/16 — a private range.`;
  } else {
    why = `${ip} is not in 127.0.0.0/8 (loopback), 169.254.0.0/16 (APIPA), 10.0.0.0/8, 172.16.0.0/12, or 192.168.0.0/16 (private), so it is a public address.`;
  }
  const choices = shuffle(rng, [
    { id: 'public', text: 'Public' },
    { id: 'private', text: 'Private (RFC 1918)' },
    { id: 'apipa', text: 'APIPA (169.254.0.0/16)' },
    { id: 'loopback', text: 'Loopback (127.0.0.0/8)' },
  ]);
  return {
    id: newId(rng),
    skill: 'address-type',
    title: 'IPv4 address type',
    prompt: `Classify this IPv4 address: ${ip}`,
    given: [`Address: ${ip}`],
    format: 'choice',
    fields: [],
    choices,
    answerId: actual,
    solution: ['Check in this order: loopback → APIPA → private → public.', why],
    magicHint: 'Loopback 127/8 · APIPA 169.254/16 · Private 10/8, 172.16–172.31, 192.168/16 · everything else is public.',
  };
}

function randHextet(rng: Rng): number {
  return randInt(rng, 1, 0xffff);
}

function genIpv6Expand(rng: Rng): DrillProblem {
  const templateChoice = randInt(rng, 0, 4);
  let groups: number[];
  if (templateChoice === 0) groups = [0x2001, 0x0db8, randHextet(rng), randHextet(rng), 0, 0, 0, randHextet(rng)];
  else if (templateChoice === 1) groups = [0xfe80, 0, 0, 0, randHextet(rng), randHextet(rng), randHextet(rng), randHextet(rng)];
  else if (templateChoice === 2) groups = [0x2001, 0x0db8, randHextet(rng), 0, 0, 0, 0, randHextet(rng)];
  else if (templateChoice === 3)
    groups = [0x2001, 0x0db8, randInt(rng, 1, 0x0fff), randInt(rng, 1, 0x0fff), 0x0102, 0x0304, 0x0506, 0x0708];
  else groups = [0xfd00, 0, 0, 0, 0, 0, 0, randHextet(rng)];
  const expanded = groups.map((v) => v.toString(16).padStart(4, '0')).join(':');
  const shortened = shortenIpv6(expanded);
  let explicit = 8;
  if (shortened.includes('::')) {
    explicit = shortened
      .split('::')
      .reduce((sum, part) => sum + (part === '' ? 0 : part.split(':').length), 0);
  }
  return {
    id: newId(rng),
    skill: 'ipv6',
    title: 'IPv6 expansion',
    prompt: 'Expand this IPv6 address to full 8-group notation (4 hex digits in each group).',
    given: [`Shortened: ${shortened}`],
    format: 'fields',
    fields: [{ id: 'expanded', label: 'Expanded address', kind: 'ipv6-full', answer: expanded, placeholder: 'xxxx:xxxx:xxxx:xxxx:xxxx:xxxx:xxxx:xxxx' }],
    choices: [],
    solution: [
      `Start from the shortened form: ${shortened}.`,
      `The "::" stands for ${8 - explicit} group(s) of zeros.`,
      `Write every group with 4 hex digits: ${expanded}.`,
      'A full IPv6 address always has 8 groups (128 bits).',
    ],
    magicHint: 'Count the groups you can see. "::" fills the gap with zero groups until you have 8 groups. Then pad each group to 4 digits.',
    binary: ipv6BinaryView(expanded),
  };
}

function genIpv6Shorten(rng: Rng): DrillProblem {
  const templateChoice = randInt(rng, 0, 3);
  let groups: number[];
  if (templateChoice === 0) groups = [0x2001, 0x0db8, randHextet(rng), randHextet(rng), 0, 0, 0, randHextet(rng)];
  else if (templateChoice === 1) groups = [0xfe80, 0, 0, 0, randHextet(rng), randHextet(rng), randHextet(rng), randHextet(rng)];
  else if (templateChoice === 2) groups = [0x2001, 0x0db8, 0, 0, randHextet(rng), 0, 0, randHextet(rng)];
  else groups = [0x2001, 0x0db8, randInt(rng, 1, 0x0fff), randInt(rng, 1, 0x0fff), 0x0102, 0x0304, 0x0506, 0x0708];
  const expanded = groups.map((v) => v.toString(16).padStart(4, '0')).join(':');
  const shortened = shortenIpv6(expanded);
  const noPad = groups.map((v) => v.toString(16)).join(':');
  let bestLen = 0;
  let i = 0;
  while (i < 8) {
    if (groups[i] === 0) {
      let j = i;
      while (j < 8 && groups[j] === 0) j++;
      if (j - i > bestLen) bestLen = j - i;
      i = j;
    } else {
      i++;
    }
  }
  const shortenStep =
    bestLen >= 2
      ? `Find the longest run of zero groups (here ${bestLen} groups) and replace it with "::" → ${shortened}.`
      : `There is no run of two or more zero groups, so no "::" is used → ${shortened}.`;
  return {
    id: newId(rng),
    skill: 'ipv6',
    title: 'IPv6 shortening',
    prompt: 'Shorten this IPv6 address with the RFC 5952 rules: lowercase, no leading zeros, and one "::" for the longest run of zero groups.',
    given: [`Full: ${expanded}`],
    format: 'fields',
    fields: [{ id: 'shortened', label: 'Shortened address', kind: 'ipv6-short', answer: shortened, placeholder: 'e.g. 2001:db8::1' }],
    choices: [],
    solution: [
      `Full address: ${expanded}.`,
      `Drop leading zeros in each group: ${noPad}.`,
      shortenStep,
      'Use lowercase hex. Only one "::" is allowed, and it must replace the longest run (the first run if there is a tie).',
    ],
    magicHint: 'First drop leading zeros. Then look for the longest run of all-zero groups. Two or more zero groups become "::".',
    binary: ipv6BinaryView(expanded),
  };
}

function genIpv6Type(rng: Rng): DrillProblem {
  const which = pick(rng, ['global-unicast', 'link-local', 'unique-local'] as const);
  let groups: number[];
  let rangeText: string;
  if (which === 'global-unicast') {
    const first = randInt(rng, 0x2000, 0x3fff);
    groups = [first, randHextet(rng), randHextet(rng), 0, 0, 0, 0, randHextet(rng)];
    rangeText = `2000::/3 covers first hextets 2000–3fff. ${first.toString(16)} is in that range → global unicast.`;
  } else if (which === 'link-local') {
    const first = 0xfe80 | randInt(rng, 0, 0x3f);
    groups = [first, 0, 0, 0, randHextet(rng), randHextet(rng), randHextet(rng), randHextet(rng)];
    rangeText = `fe80::/10 covers first hextets fe80–febf. ${first.toString(16)} is in that range → link-local.`;
  } else {
    const first = pick(rng, [0xfc00 + randInt(rng, 0, 0xff), 0xfd00 + randInt(rng, 0, 0xff)]);
    groups = [first, randHextet(rng), randHextet(rng), 0, 0, 0, 0, randHextet(rng)];
    rangeText = `fc00::/7 covers first hextets fc00–fdff. ${first.toString(16)} is in that range → unique local (ULA).`;
  }
  const address = shortenIpv6(groups.map((v) => v.toString(16).padStart(4, '0')).join(':'));
  const choices = shuffle(rng, [
    { id: 'global-unicast', text: 'Global unicast' },
    { id: 'link-local', text: 'Link-local' },
    { id: 'unique-local', text: 'Unique local (ULA)' },
  ]);
  return {
    id: newId(rng),
    skill: 'ipv6',
    title: 'IPv6 address type',
    prompt: `What type of IPv6 address is ${address}?`,
    given: [`Address: ${address}`],
    format: 'choice',
    fields: [],
    choices,
    answerId: which,
    solution: [`The first hextet is ${groups[0].toString(16)}.`, rangeText],
    magicHint: 'Look only at the first hextet: 2000–3fff = global unicast · fe80–febf = link-local · fc00–fdff = unique local.',
    binary: ipv6BinaryView(address),
  };
}

function hex2(n: number): string {
  return n.toString(16).padStart(2, '0');
}

function genIpv6Eui64(rng: Rng): DrillProblem {
  const bytes = Array.from({ length: 6 }, () => randInt(rng, 0, 255));
  bytes[0] &= 0xfe; // unicast MAC: clear the I/G bit
  const mac = formatMac(bytes);
  const iid = eui64InterfaceId(mac);
  const linkLocal = ipv6WithEui64('fe80::/64', mac);
  const flipped = bytes[0] ^ 0x02;
  return {
    id: newId(rng),
    skill: 'ipv6',
    title: 'Modified EUI-64',
    prompt: 'Build the modified EUI-64 interface ID from this MAC address.',
    given: [`MAC: ${mac}`],
    format: 'fields',
    fields: [
      {
        id: 'iid',
        label: 'Interface ID (4 groups of 4 hex digits)',
        kind: 'eui64',
        answer: iid,
        placeholder: 'xxxx:xxxx:xxxx:xxxx',
      },
    ],
    choices: [],
    solution: [
      `MAC bytes: ${mac}.`,
      `Flip the 7th bit (the U/L bit): first byte ${hex2(bytes[0])} XOR 02 = ${hex2(flipped)}.`,
      `Insert ff:fe in the middle: ${hex2(flipped)}:${hex2(bytes[1])}:${hex2(bytes[2])}:ff:fe:${hex2(bytes[3])}:${hex2(bytes[4])}:${hex2(bytes[5])}.`,
      `Group the 8 bytes into 4 hextets: ${iid}.`,
      `With a /64 prefix such as fe80::/64, the full link-local address is ${linkLocal}.`,
    ],
    magicHint: 'EUI-64: flip bit 7 of the first byte (XOR 02), then put ff:fe between the 3rd and 4th MAC bytes. Group the result into 4 hextets.',
  };
}

function genIpv6Prefix(rng: Rng): DrillProblem {
  const g0 = pick(rng, [0x2001, 0x2600, 0x2a00]);
  const g1 = 0x0db8;
  const g2 = randHextet(rng);
  const subnetId = pick(rng, [randInt(rng, 1, 0x0fff), randInt(rng, 1, 0x00ff), randInt(rng, 1, 0x000f)]);
  const iid = [randHextet(rng), randHextet(rng), randHextet(rng), randHextet(rng)];
  const groups = [g0, g1, g2, subnetId, ...iid];
  const expanded = groups.map((v) => v.toString(16).padStart(4, '0')).join(':');
  const address = shortenIpv6(expanded);
  const prefixGroups = [g0, g1, g2, subnetId, 0, 0, 0, 0];
  const prefixExpanded = prefixGroups.map((v) => v.toString(16).padStart(4, '0')).join(':');
  const prefixShort = shortenIpv6(prefixExpanded);
  const subnetHex = subnetId.toString(16);
  const iidShort = shortenIpv6([0, 0, 0, 0, ...iid].map((v) => v.toString(16).padStart(4, '0')).join(':'));
  const hexGroups = (arr: number[]) => arr.map((v) => v.toString(16).padStart(4, '0')).join(':');
  return {
    id: newId(rng),
    skill: 'ipv6',
    title: 'IPv6 prefix and subnet ID',
    prompt: `For ${address}/64, find the subnet ID (the 4th hextet) and the /64 prefix.`,
    given: [`Address: ${address}/64`],
    format: 'fields',
    fields: [
      { id: 'subnet', label: 'Subnet ID (4th hextet, hexadecimal)', kind: 'hex', answer: subnetHex, placeholder: 'e.g. 1a' },
      { id: 'prefix', label: 'Prefix (/64, first 64 bits)', kind: 'ipv6-prefix', answer: `${prefixShort}/64`, placeholder: 'e.g. 2001:db8:acad:1::/64' },
    ],
    choices: [],
    solution: [
      `Full address: ${expanded}.`,
      'A /64 splits the address in half: the first 4 hextets are the prefix, the last 4 hextets are the interface ID.',
      `First 3 hextets ${hexGroups([g0, g1, g2])} are the global routing prefix.`,
      `4th hextet ${subnetId.toString(16).padStart(4, '0')} is the subnet ID → ${subnetHex}.`,
      `Set the interface ID to zeros to get the prefix: ${prefixShort}/64.`,
      `Interface ID: ${iidShort}.`,
    ],
    magicHint: 'In a /64, the 4th hextet is the subnet ID. The prefix is the first 4 hextets with all zeros after them, then shortened.',
    binary: ipv6BinaryView(expanded),
  };
}

function genIpv6(rng: Rng): DrillProblem {
  const variant = pick(rng, ['expand', 'shorten', 'type', 'eui64', 'prefix'] as const);
  switch (variant) {
    case 'expand':
      return genIpv6Expand(rng);
    case 'shorten':
      return genIpv6Shorten(rng);
    case 'type':
      return genIpv6Type(rng);
    case 'eui64':
      return genIpv6Eui64(rng);
    case 'prefix':
      return genIpv6Prefix(rng);
  }
}

/** Generate one drill problem. Pass an Rng (e.g. mulberry32(seed)) for deterministic output. */
export function generateDrill(skill: SubnetSkillId | 'all' = 'all', rng: Rng = Math.random): DrillProblem {
  const chosen: SubnetSkillId =
    skill === 'all' ? SUBNET_SKILLS[Math.min(SUBNET_SKILLS.length - 1, Math.floor(rng() * SUBNET_SKILLS.length))].id : skill;
  switch (chosen) {
    case 'ipv4-basic':
      return genIpv4Basic(rng);
    case 'smallest-prefix':
      return genSmallestPrefix(rng);
    case 'vlsm':
      return genVlsm(rng);
    case 'same-subnet':
      return genSameSubnet(rng);
    case 'address-type':
      return genAddressType(rng);
    case 'ipv6':
      return genIpv6(rng);
  }
}
