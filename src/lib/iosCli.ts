/**
 * Simplified Cisco IOS command parser and executor.
 * Supports modes, abbreviations, `?` help, tab completion, `no` forms and `do` in config mode.
 */
import {
  canonicalIface,
  cloneRuntime,
  createInterface,
  formatMacIos,
  showRunningConfig,
  type CliMode,
  type DeviceState,
  type Duplex,
  type IfaceState,
  type LabRuntime,
  type Speed,
} from './ios';
import {
  showAccessLists,
  showInterfaces,
  showInterfacesTrunk,
  showIpInterfaceBrief,
  showIpOspfInterface,
  showIpRoute,
  showNatTranslations,
  showOspfNeighbors,
  showSpanningTree,
  showVlanBrief,
} from './iosShow';
import { formatIpv4, parseIpv4, prefixFromMask } from './subnetting';

export interface CmdOutcome {
  runtime: LabRuntime;
  mode: CliMode;
  output: string;
}

type ArgKind = 'iface' | 'ipv4' | 'mask' | 'int' | 'str';

interface RunCtx {
  runtime: LabRuntime;
  deviceKey: string;
  mode: CliMode;
  args: string[];
  rest: string;
  negate: boolean;
}

interface CmdNode {
  kw?: string;
  arg?: ArgKind;
  desc?: string;
  placeholder?: string;
  next?: CmdNode[];
  run?: (ctx: RunCtx) => CmdOutcome;
}

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

function out(ctx: RunCtx, output: string): CmdOutcome {
  return { runtime: ctx.runtime, mode: ctx.mode, output };
}

function withDevice(ctx: RunCtx, fn: (device: DeviceState) => void, output = ''): CmdOutcome {
  const rt = cloneRuntime(ctx.runtime);
  fn(rt.devices[ctx.deviceKey]);
  return { runtime: rt, mode: ctx.mode, output };
}

function ifaceOf(device: DeviceState, ctx: RunCtx): IfaceState | undefined {
  return ctx.mode.kind === 'interface' ? device.interfaces[ctx.mode.iface] : undefined;
}

function invalid(runtime: LabRuntime, mode: CliMode): CmdOutcome {
  return { runtime, mode, output: "% Invalid input detected at '^' marker." };
}

function areaOf(tok: string | undefined): number | null {
  if (tok === undefined) return null;
  if (/^\d+$/.test(tok)) {
    const n = Number(tok);
    return n >= 0 && n <= 4294967295 ? n : null;
  }
  const n = parseIpv4(tok);
  return n === null ? null : n;
}

/* ------------------------------------------------------------------ */
/* Handlers: mode changes                                              */
/* ------------------------------------------------------------------ */

function enableHandler(ctx: RunCtx): CmdOutcome {
  return { runtime: ctx.runtime, mode: { kind: 'priv' }, output: '' };
}
function disableHandler(ctx: RunCtx): CmdOutcome {
  return { runtime: ctx.runtime, mode: { kind: 'user' }, output: '' };
}
function enterGlobal(ctx: RunCtx): CmdOutcome {
  return { runtime: ctx.runtime, mode: { kind: 'global' }, output: '' };
}
function exitHandler(ctx: RunCtx): CmdOutcome {
  const m = ctx.mode;
  if (m.kind === 'interface' || m.kind === 'router' || m.kind === 'line')
    return { runtime: ctx.runtime, mode: { kind: 'global' }, output: '' };
  if (m.kind === 'global') return { runtime: ctx.runtime, mode: { kind: 'priv' }, output: '' };
  if (m.kind === 'priv') return { runtime: ctx.runtime, mode: { kind: 'user' }, output: '' };
  return out(ctx, '');
}
function endHandler(ctx: RunCtx): CmdOutcome {
  if (ctx.mode.kind === 'user' || ctx.mode.kind === 'priv') return out(ctx, '');
  return { runtime: ctx.runtime, mode: { kind: 'priv' }, output: '' };
}

/* ------------------------------------------------------------------ */
/* Handlers: global config                                             */
/* ------------------------------------------------------------------ */

function hostnameHandler(ctx: RunCtx): CmdOutcome {
  const name = ctx.rest.trim();
  if (!ctx.negate && !/^[A-Za-z0-9][A-Za-z0-9-]*$/.test(name)) return invalid(ctx.runtime, ctx.mode);
  return withDevice(ctx, (d) => {
    d.hostname = ctx.negate ? d.defaultHostname : name;
  });
}

function normalizeAclRest(tokens: string[]): string {
  const parts = tokens.map((t) => t.toLowerCase());
  for (let i = 0; i < parts.length - 1; i++) {
    if (parts[i] === 'eq') {
      const p = parts[i + 1];
      if (p === '80' || p === 'http') parts[i + 1] = 'www';
      if (p === '443') parts[i + 1] = 'https';
      if (p === '53') parts[i + 1] = 'domain';
    }
  }
  return parts.join(' ');
}

function aclHandler(ctx: RunCtx): CmdOutcome {
  const tokens = ctx.rest.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return out(ctx, '% Incomplete command.');
  const id = tokens[0];
  if (ctx.negate && tokens.length === 1) {
    return withDevice(ctx, (d) => {
      d.acls = d.acls.filter((a) => a.id !== id);
    });
  }
  const actionTok = (tokens[1] ?? '').toLowerCase();
  const action: 'permit' | 'deny' | null =
    actionTok && 'permit'.startsWith(actionTok) ? 'permit' : actionTok && 'deny'.startsWith(actionTok) ? 'deny' : null;
  if (!action) return invalid(ctx.runtime, ctx.mode);
  const rest = normalizeAclRest(tokens.slice(2));
  if (!ctx.negate && rest.length === 0) return invalid(ctx.runtime, ctx.mode);
  const numeric = /^\d+$/.test(id);
  const kind: 'standard' | 'extended' = numeric && Number(id) <= 99 ? 'standard' : 'extended';
  return withDevice(ctx, (d) => {
    let acl = d.acls.find((a) => a.id === id);
    if (ctx.negate) {
      if (!acl) return;
      acl.entries = acl.entries.filter((e) => !(e.action === action && e.rest === rest));
      return;
    }
    if (!acl) {
      acl = { id, kind, entries: [] };
      d.acls.push(acl);
    }
    acl.entries.push({ action, rest });
  });
}

function ipRouteHandler(ctx: RunCtx): CmdOutcome {
  const tokens = ctx.rest.trim().split(/\s+/).filter(Boolean);
  const network = ctx.args[0];
  const mask = ctx.args[1];
  const target = tokens[0] ?? '';
  if (!target) return out(ctx, '% Incomplete command.');
  const ip = parseIpv4(target);
  let nextHop: string | undefined;
  let iface: string | undefined;
  if (ip !== null) {
    nextHop = formatIpv4(ip);
  } else {
    const c = canonicalIface(target);
    if (c && ctx.runtime.devices[ctx.deviceKey].interfaces[c]) iface = c;
    else return invalid(ctx.runtime, ctx.mode);
  }
  let ad = 1;
  if (tokens[1] !== undefined) {
    ad = Number(tokens[1]);
    if (!Number.isInteger(ad) || ad < 1 || ad > 255) return invalid(ctx.runtime, ctx.mode);
  }
  return withDevice(ctx, (d) => {
    if (ctx.negate) {
      d.staticRoutes = d.staticRoutes.filter(
        (r) => !(r.network === network && r.mask === mask && r.nextHop === nextHop && r.iface === iface),
      );
      return;
    }
    if (!d.staticRoutes.some((r) => r.network === network && r.mask === mask && r.nextHop === nextHop && r.iface === iface && r.ad === ad)) {
      d.staticRoutes.push({ network, mask, nextHop, iface, ad });
    }
  });
}

function natSourceHandler(ctx: RunCtx): CmdOutcome {
  const tokens = ctx.rest.trim().split(/\s+/).filter(Boolean);
  const acl = tokens[0];
  if (!acl || !tokens[1] || !tokens[1].toLowerCase().startsWith('int')) return invalid(ctx.runtime, ctx.mode);
  const iface = canonicalIface(tokens[2] ?? '');
  if (!iface || !ctx.runtime.devices[ctx.deviceKey].interfaces[iface]) return invalid(ctx.runtime, ctx.mode);
  const overload = tokens.slice(3).some((t) => t.toLowerCase().startsWith('ov'));
  return withDevice(ctx, (d) => {
    if (ctx.negate) {
      if (d.natInsideSource?.acl === acl) d.natInsideSource = undefined;
      return;
    }
    d.natInsideSource = { acl, iface, overload };
  });
}

/* ------------------------------------------------------------------ */
/* Handlers: interface config                                          */
/* ------------------------------------------------------------------ */

function aclGroupHandler(ctx: RunCtx): CmdOutcome {
  const tokens = ctx.rest.trim().split(/\s+/).filter(Boolean);
  const acl = tokens[0];
  const dirTok = (tokens[1] ?? '').toLowerCase();
  const dir: 'in' | 'out' | null = dirTok && 'in'.startsWith(dirTok) ? 'in' : dirTok && 'out'.startsWith(dirTok) ? 'out' : null;
  if (!acl || !dir) return invalid(ctx.runtime, ctx.mode);
  return withDevice(ctx, (d) => {
    const i = ifaceOf(d, ctx);
    if (!i) return;
    if (ctx.negate) {
      if (dir === 'in' && i.aclIn === acl) i.aclIn = undefined;
      if (dir === 'out' && i.aclOut === acl) i.aclOut = undefined;
    } else if (dir === 'in') {
      i.aclIn = acl;
    } else {
      i.aclOut = acl;
    }
  });
}

function ipOspfHandler(ctx: RunCtx): CmdOutcome {
  const tokens = ctx.rest.trim().split(/\s+/).filter(Boolean);
  const first = (tokens[0] ?? '').toLowerCase();
  const second = tokens[1] ?? '';
  if (first.length >= 3 && 'priority'.startsWith(first)) {
    if (ctx.negate) {
      return withDevice(ctx, (d) => {
        const i = ifaceOf(d, ctx);
        if (i?.ospf) i.ospf.priority = undefined;
      });
    }
    const n = Number(second);
    if (!Number.isInteger(n) || n < 0 || n > 255) return invalid(ctx.runtime, ctx.mode);
    return withDevice(ctx, (d) => {
      const i = ifaceOf(d, ctx);
      if (!i) return;
      if (i.ospf) i.ospf.priority = n;
      else i.ospf = { processId: 1, area: 0, priority: n };
    });
  }
  if (first.length >= 3 && 'hello-interval'.startsWith(first)) {
    if (ctx.negate) {
      return withDevice(ctx, (d) => {
        const i = ifaceOf(d, ctx);
        if (i?.ospf) i.ospf.hello = undefined;
      });
    }
    const n = Number(second);
    if (!Number.isInteger(n) || n < 1 || n > 65535) return invalid(ctx.runtime, ctx.mode);
    return withDevice(ctx, (d) => {
      const i = ifaceOf(d, ctx);
      if (!i) return;
      if (i.ospf) i.ospf.hello = n;
      else i.ospf = { processId: 1, area: 0, hello: n };
    });
  }
  // <process> area <area>
  const pid = Number(first);
  if (!Number.isInteger(pid) || pid < 1 || pid > 65535) return invalid(ctx.runtime, ctx.mode);
  if (!second.toLowerCase().startsWith('a') || tokens[2] === undefined) return invalid(ctx.runtime, ctx.mode);
  const area = areaOf(tokens[2]);
  if (area === null) return invalid(ctx.runtime, ctx.mode);
  return withDevice(ctx, (d) => {
    const i = ifaceOf(d, ctx);
    if (!i) return;
    if (ctx.negate) {
      if (i.ospf && i.ospf.area === area) i.ospf = undefined;
      return;
    }
    if (i.ospf) i.ospf = { ...i.ospf, processId: pid, area };
    else i.ospf = { processId: pid, area };
  });
}

function speedHandler(ctx: RunCtx): CmdOutcome {
  const raw = (ctx.rest.trim().split(/\s+/)[0] ?? '').toLowerCase();
  let value: Speed | null = null;
  if (ctx.negate || raw === 'auto' || (raw.length >= 1 && 'auto'.startsWith(raw) && raw !== '100' && raw !== '10')) {
    value = 'auto';
  } else if (raw === '10' || raw === '100' || raw === '1000') {
    value = raw;
  }
  if (raw === '' && !ctx.negate) return out(ctx, '% Incomplete command.');
  if (value === null) return invalid(ctx.runtime, ctx.mode);
  return withDevice(ctx, (d) => {
    const i = ifaceOf(d, ctx);
    if (i) i.speed = value;
  });
}

function duplexHandler(ctx: RunCtx): CmdOutcome {
  const raw = (ctx.rest.trim().split(/\s+/)[0] ?? '').toLowerCase();
  if (raw === '' && !ctx.negate) return out(ctx, '% Incomplete command.');
  let value: Duplex | null = null;
  if (ctx.negate) value = 'auto';
  else if (raw && 'auto'.startsWith(raw)) value = 'auto';
  else if (raw && 'full'.startsWith(raw)) value = 'full';
  else if (raw && 'half'.startsWith(raw)) value = 'half';
  if (value === null) return invalid(ctx.runtime, ctx.mode);
  return withDevice(ctx, (d) => {
    const i = ifaceOf(d, ctx);
    if (i) i.duplex = value;
  });
}

function parseVlanList(text: string): number[] | 'all' | null {
  const s = text.trim().toLowerCase();
  if (s === 'all') return 'all';
  const out: number[] = [];
  for (const part of s.split(',')) {
    const range = /^(\d+)(?:-(\d+))?$/.exec(part.trim());
    if (!range) return null;
    const from = Number(range[1]);
    const to = range[2] === undefined ? from : Number(range[2]);
    if (from < 1 || to > 4094 || from > to) return null;
    for (let v = from; v <= to; v++) out.push(v);
  }
  return out.length ? out : null;
}

function channelGroupHandler(ctx: RunCtx): CmdOutcome {
  if (ctx.negate) {
    return withDevice(ctx, (d) => {
      const i = ifaceOf(d, ctx);
      if (i) i.channelGroup = undefined;
    });
  }
  const tokens = ctx.rest.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return out(ctx, '% Incomplete command.');
  const id = Number(tokens[0]);
  if (!Number.isInteger(id) || id < 1 || id > 48) return invalid(ctx.runtime, ctx.mode);
  if (!tokens[1] || !'mode'.startsWith(tokens[1].toLowerCase()) || !tokens[2]) return invalid(ctx.runtime, ctx.mode);
  const modeTok = tokens[2].toLowerCase();
  const mode = 'active'.startsWith(modeTok) ? 'active' : 'passive'.startsWith(modeTok) ? 'passive' : 'on'.startsWith(modeTok) ? 'on' : null;
  if (!mode) return invalid(ctx.runtime, ctx.mode);
  return withDevice(ctx, (d) => {
    const i = ifaceOf(d, ctx);
    if (i) i.channelGroup = { id, mode };
  });
}

/* ------------------------------------------------------------------ */
/* Handlers: router and line config                                    */
/* ------------------------------------------------------------------ */

function networkHandler(ctx: RunCtx): CmdOutcome {
  const network = ctx.args[0];
  const wildcard = ctx.args[1];
  const area = areaOf(ctx.rest.trim());
  if (area === null) return invalid(ctx.runtime, ctx.mode);
  return withDevice(ctx, (d) => {
    if (!d.ospf) d.ospf = { processId: ctx.mode.kind === 'router' ? ctx.mode.processId : 1, networks: [] };
    if (ctx.negate) {
      d.ospf.networks = d.ospf.networks.filter((n) => !(n.network === network && n.wildcard === wildcard && n.area === area));
      return;
    }
    if (!d.ospf.networks.some((n) => n.network === network && n.wildcard === wildcard && n.area === area)) {
      d.ospf.networks.push({ network, wildcard, area });
    }
  });
}

function routerIdHandler(ctx: RunCtx): CmdOutcome {
  return withDevice(ctx, (d) => {
    if (!d.ospf) d.ospf = { processId: ctx.mode.kind === 'router' ? ctx.mode.processId : 1, networks: [] };
    d.ospf.routerId = ctx.negate ? undefined : ctx.args[0];
  });
}

function descriptionHandler(ctx: RunCtx): CmdOutcome {
  const text = ctx.rest.trim();
  if (!ctx.negate && text === '') return out(ctx, '% Incomplete command.');
  return withDevice(ctx, (d) => {
    const i = ifaceOf(d, ctx);
    if (!i) return;
    i.description = ctx.negate ? undefined : text;
  });
}

function linePasswordHandler(ctx: RunCtx): CmdOutcome {
  return withDevice(ctx, (d) => {
    d.lineConPassword = ctx.negate ? undefined : ctx.rest.trim();
  });
}

/* ------------------------------------------------------------------ */
/* Handler: no / do                                                    */
/* ------------------------------------------------------------------ */

function noHandler(ctx: RunCtx): CmdOutcome {
  const tokens = ctx.rest.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return out(ctx, '% Incomplete command.');
  return runTokens(ctx.runtime, ctx.deviceKey, ctx.mode, tokens, ctx.rest, true);
}

function doHandler(ctx: RunCtx): CmdOutcome {
  const tokens = ctx.rest.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return out(ctx, '% Incomplete command.');
  const res = runTokens(ctx.runtime, ctx.deviceKey, { kind: 'priv' }, tokens, ctx.rest, false);
  return { runtime: res.runtime, mode: ctx.mode, output: res.output };
}

/* ------------------------------------------------------------------ */
/* Command trees                                                       */
/* ------------------------------------------------------------------ */

function showNode(): CmdNode {
  return {
    kw: 'show',
    desc: 'Show running system information',
    next: [
      {
        kw: 'running-config',
        desc: 'Current operating configuration',
        run: (ctx) => out(ctx, showRunningConfig(ctx.runtime.devices[ctx.deviceKey])),
      },
      {
        kw: 'ip',
        desc: 'IP information',
        next: [
          {
            kw: 'interface',
            desc: 'Interface status and configuration',
            next: [
              {
                kw: 'brief',
                desc: 'Brief summary of IP status and configuration',
                run: (ctx) => out(ctx, showIpInterfaceBrief(ctx.runtime, ctx.deviceKey)),
              },
            ],
          },
          { kw: 'route', desc: 'IP routing table', run: (ctx) => out(ctx, showIpRoute(ctx.runtime, ctx.deviceKey)) },
          {
            kw: 'ospf',
            desc: 'OSPF information',
            next: [
              { kw: 'neighbor', desc: 'Neighbor list', run: (ctx) => out(ctx, showOspfNeighbors(ctx.runtime, ctx.deviceKey)) },
              { kw: 'interface', desc: 'OSPF interface information', run: (ctx) => out(ctx, showIpOspfInterface(ctx.runtime, ctx.deviceKey)) },
            ],
          },
          {
            kw: 'nat',
            desc: 'NAT information',
            next: [
              { kw: 'translations', desc: 'NAT translations', run: (ctx) => out(ctx, showNatTranslations(ctx.runtime, ctx.deviceKey)) },
            ],
          },
        ],
      },
      {
        kw: 'vlan',
        desc: 'VLAN information',
        next: [
          { kw: 'brief', desc: 'VTP VLAN status', run: (ctx) => out(ctx, showVlanBrief(ctx.runtime, ctx.deviceKey)) },
        ],
      },
      {
        kw: 'interfaces',
        desc: 'Interface status and configuration',
        run: (ctx) => out(ctx, showInterfaces(ctx.runtime, ctx.deviceKey)),
        next: [
          { kw: 'trunk', desc: 'Trunk status and configuration', run: (ctx) => out(ctx, showInterfacesTrunk(ctx.runtime, ctx.deviceKey)) },
          {
            arg: 'iface',
            desc: 'Interface name (e.g. Gi0/1)',
            run: (ctx) => out(ctx, showInterfaces(ctx.runtime, ctx.deviceKey, ctx.args[ctx.args.length - 1])),
          },
        ],
      },
      { kw: 'spanning-tree', desc: 'Spanning tree status', run: (ctx) => out(ctx, showSpanningTree(ctx.runtime, ctx.deviceKey)) },
      { kw: 'access-lists', desc: 'List of access lists', run: (ctx) => out(ctx, showAccessLists(ctx.runtime.devices[ctx.deviceKey])) },
    ],
  };
}

const exitNode: CmdNode = { kw: 'exit', desc: 'Exit from the current mode', run: exitHandler };
const endNode: CmdNode = { kw: 'end', desc: 'Exit from configuration mode', run: endHandler };
const noNode: CmdNode = {
  kw: 'no',
  desc: 'Negate a command or set its defaults',
  next: [{ arg: 'str', placeholder: 'Command', desc: 'Negated command', run: noHandler }],
};
const doNode: CmdNode = {
  kw: 'do',
  desc: 'Run an EXEC command in config mode',
  next: [{ arg: 'str', placeholder: 'EXEC command', desc: 'EXEC command to run', run: doHandler }],
};

function globalNodes(): CmdNode[] {
  const interfaceNode: CmdNode = {
    kw: 'interface',
    desc: 'Select an interface to configure',
    next: [
      {
        arg: 'iface',
        placeholder: 'Interface name',
        desc: 'Interface to configure',
        run: (ctx) => ({ runtime: ctx.runtime, mode: { kind: 'interface', iface: ctx.args[0] }, output: '' }),
      },
    ],
  };
  const routerNode: CmdNode = {
    kw: 'router',
    desc: 'Enable a routing process',
    next: [
      {
        kw: 'ospf',
        desc: 'Open Shortest Path First (OSPF)',
        next: [
          {
            arg: 'int',
            placeholder: 'Process ID',
            desc: 'OSPF process ID (1-65535)',
            run: (ctx) => {
              const pid = Number(ctx.args[0]);
              if (!Number.isInteger(pid) || pid < 1 || pid > 65535) return invalid(ctx.runtime, ctx.mode);
              if (ctx.negate) {
                return withDevice(ctx, (d) => {
                  if (d.ospf?.processId === pid) d.ospf = undefined;
                });
              }
              const rt = cloneRuntime(ctx.runtime);
              const d = rt.devices[ctx.deviceKey];
              if (!d.ospf || d.ospf.processId !== pid) d.ospf = { processId: pid, networks: [] };
              return { runtime: rt, mode: { kind: 'router', processId: pid }, output: '' };
            },
          },
        ],
      },
    ],
  };
  const lineNode: CmdNode = {
    kw: 'line',
    desc: 'Configure a terminal line',
    next: [
      {
        arg: 'str',
        placeholder: 'con 0 | vty 0 4',
        desc: 'Line type and number',
        run: (ctx) => {
          const s = ctx.rest.trim().toLowerCase();
          let line: string | null = null;
          if (/^(con|console)(\s|$)/.test(s)) line = 'con 0';
          else if (/^vty(\s|$)/.test(s)) line = 'vty 0 4';
          if (!line) return invalid(ctx.runtime, ctx.mode);
          if (ctx.negate) return withDevice(ctx, (d) => { d.lineConPassword = undefined; });
          return { runtime: ctx.runtime, mode: { kind: 'line', line }, output: '' };
        },
      },
    ],
  };
  const accessListNode: CmdNode = {
    kw: 'access-list',
    desc: 'Add an access list entry',
    next: [{ arg: 'str', placeholder: '<number> permit|deny ...', desc: 'ACL number and entry', run: aclHandler }],
  };
  const ipNode: CmdNode = {
    kw: 'ip',
    desc: 'Global IP configuration subcommands',
    next: [
      {
        kw: 'route',
        desc: 'Establish static routes',
        next: [
          {
            arg: 'ipv4',
            placeholder: 'Destination prefix',
            desc: 'Destination network',
            next: [
              {
                arg: 'mask',
                placeholder: 'Destination prefix mask',
                desc: 'Destination subnet mask',
                next: [{ arg: 'str', placeholder: 'Next hop or interface [AD]', desc: 'Next hop address or exit interface', run: ipRouteHandler }],
              },
            ],
          },
        ],
      },
      {
        kw: 'nat',
        desc: 'NAT configuration commands',
        next: [
          {
            kw: 'inside',
            desc: 'Inside interface for address translation',
            next: [
              {
                kw: 'source',
                desc: 'Source address translation',
                next: [
                  {
                    kw: 'list',
                    desc: 'Specify access list',
                    next: [{ arg: 'str', placeholder: '<ACL> interface <if> [overload]', desc: 'ACL, interface, overload', run: natSourceHandler }],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
  return [
    {
      kw: 'hostname',
      desc: "Set system's network name",
      next: [{ arg: 'str', placeholder: 'Hostname', desc: 'New hostname', run: hostnameHandler }],
    },
    interfaceNode,
    routerNode,
    lineNode,
    accessListNode,
    ipNode,
    noNode,
    doNode,
    exitNode,
    endNode,
  ];
}

function ipAddressHandler(ctx: RunCtx): CmdOutcome {
  if (!ctx.negate && (ctx.args.length < 2 || !ctx.args[0] || !ctx.args[1])) return out(ctx, '% Incomplete command.');
  return withDevice(ctx, (d) => {
    const i = ifaceOf(d, ctx);
    if (!i) return;
    if (ctx.negate) {
      i.ip = undefined;
      i.mask = undefined;
    } else {
      i.ip = ctx.args[0];
      i.mask = ctx.args[1];
    }
  });
}

function switchportModeHandler(ctx: RunCtx): CmdOutcome {
  let mode: 'access' | 'trunk';
  if (ctx.negate) {
    mode = 'access';
  } else {
    const raw = (ctx.rest.trim().split(/\s+/)[0] ?? '').toLowerCase();
    if (raw === '') return out(ctx, '% Incomplete command.');
    if ('access'.startsWith(raw)) mode = 'access';
    else if ('trunk'.startsWith(raw)) mode = 'trunk';
    else return invalid(ctx.runtime, ctx.mode);
  }
  return withDevice(ctx, (d) => {
    const i = ifaceOf(d, ctx);
    if (i) i.mode = mode;
  });
}

function accessVlanHandler(ctx: RunCtx): CmdOutcome {
  if (!ctx.negate && ctx.args.length === 0) return out(ctx, '% Incomplete command.');
  const vlan = ctx.negate ? 1 : Number(ctx.args[0]);
  if (!Number.isInteger(vlan) || vlan < 1 || vlan > 4094) return invalid(ctx.runtime, ctx.mode);
  return withDevice(ctx, (d) => {
    const i = ifaceOf(d, ctx);
    if (i) i.accessVlan = vlan;
  });
}

function nativeVlanHandler(ctx: RunCtx): CmdOutcome {
  if (!ctx.negate && ctx.args.length === 0) return out(ctx, '% Incomplete command.');
  const vlan = ctx.negate ? 1 : Number(ctx.args[0]);
  if (!Number.isInteger(vlan) || vlan < 1 || vlan > 4094) return invalid(ctx.runtime, ctx.mode);
  return withDevice(ctx, (d) => {
    const i = ifaceOf(d, ctx);
    if (i) i.nativeVlan = vlan;
  });
}

function allowedVlansHandler(ctx: RunCtx): CmdOutcome {
  if (!ctx.negate && ctx.rest.trim() === '') return out(ctx, '% Incomplete command.');
  const list = ctx.negate ? ('all' as const) : parseVlanList(ctx.rest);
  if (list === null) return invalid(ctx.runtime, ctx.mode);
  return withDevice(ctx, (d) => {
    const i = ifaceOf(d, ctx);
    if (i) i.allowedVlans = list;
  });
}

function interfaceNodes(): CmdNode[] {
  const ipNode: CmdNode = {
    kw: 'ip',
    desc: 'Interface Internet Protocol config commands',
    next: [
      {
        kw: 'address',
        desc: 'Set the IP address of an interface',
        run: ipAddressHandler,
        next: [
          {
            arg: 'ipv4',
            placeholder: 'IP address',
            desc: 'Interface IP address',
            next: [
              {
                arg: 'mask',
                placeholder: 'Subnet mask',
                desc: 'Interface subnet mask',
                run: ipAddressHandler,
              },
            ],
          },
        ],
      },
      {
        kw: 'helper-address',
        desc: 'Specify a destination address for UDP broadcasts',
        next: [
          {
            arg: 'ipv4',
            placeholder: 'IP address',
            desc: 'DHCP server address',
            run: (ctx) =>
              withDevice(ctx, (d) => {
                const i = ifaceOf(d, ctx);
                if (!i) return;
                if (ctx.negate) i.helper = i.helper.filter((h) => h !== ctx.args[0]);
                else if (!i.helper.includes(ctx.args[0])) i.helper.push(ctx.args[0]);
              }),
          },
        ],
      },
      {
        kw: 'nat',
        desc: 'NAT interface commands',
        next: [
          {
            kw: 'inside',
            desc: 'Set NAT inside',
            run: (ctx) =>
              withDevice(ctx, (d) => {
                const i = ifaceOf(d, ctx);
                if (!i) return;
                if (ctx.negate) {
                  if (i.natRole === 'inside') i.natRole = null;
                } else i.natRole = 'inside';
              }),
          },
          {
            kw: 'outside',
            desc: 'Set NAT outside',
            run: (ctx) =>
              withDevice(ctx, (d) => {
                const i = ifaceOf(d, ctx);
                if (!i) return;
                if (ctx.negate) {
                  if (i.natRole === 'outside') i.natRole = null;
                } else i.natRole = 'outside';
              }),
          },
        ],
      },
      {
        kw: 'access-group',
        desc: 'Specify access control for packets',
        next: [{ arg: 'str', placeholder: '<ACL> in|out', desc: 'ACL and direction', run: aclGroupHandler }],
      },
      {
        kw: 'ospf',
        desc: 'OSPF interface configuration',
        next: [
          {
            arg: 'str',
            placeholder: '<process> area <area> | priority <n> | hello-interval <n>',
            desc: 'OSPF interface parameters',
            run: ipOspfHandler,
          },
        ],
      },
      {
        kw: 'dhcp',
        desc: 'DHCP snooping trust',
        next: [
          {
            kw: 'snooping',
            desc: 'DHCP snooping trust',
            next: [
              {
                kw: 'trust',
                desc: 'Trust DHCP snooping on this port',
                run: (ctx) =>
                  withDevice(ctx, (d) => {
                    const i = ifaceOf(d, ctx);
                    if (i) i.dhcpSnoopingTrust = !ctx.negate;
                  }),
              },
            ],
          },
        ],
      },
    ],
  };

  const switchportNode: CmdNode = {
    kw: 'switchport',
    desc: 'Set switching mode characteristics',
    next: [
      {
        kw: 'mode',
        desc: 'Set trunking mode of the interface',
        run: switchportModeHandler,
        next: [{ arg: 'str', placeholder: 'access | trunk', desc: 'Port mode', run: switchportModeHandler }],
      },
      {
        kw: 'access',
        desc: 'Set access mode characteristics of the interface',
        next: [
          {
            kw: 'vlan',
            desc: 'Set VLAN when interface is in access mode',
            run: accessVlanHandler,
            next: [{ arg: 'int', placeholder: 'VLAN ID (1-4094)', desc: 'VLAN ID', run: accessVlanHandler }],
          },
        ],
      },
      {
        kw: 'trunk',
        desc: 'Set trunking characteristics of the interface',
        next: [
          {
            kw: 'native',
            desc: 'Set trunking native characteristics',
            next: [
              {
                kw: 'vlan',
                desc: 'Set native VLAN ID for trunking',
                run: nativeVlanHandler,
                next: [{ arg: 'int', placeholder: 'VLAN ID (1-4094)', desc: 'Native VLAN ID', run: nativeVlanHandler }],
              },
            ],
          },
          {
            kw: 'allowed',
            desc: 'Allowed VLANs on the trunk',
            next: [
              {
                kw: 'vlan',
                desc: 'Set allowed VLAN list',
                run: allowedVlansHandler,
                next: [{ arg: 'str', placeholder: 'all | 10,20,30-40', desc: 'VLAN list', run: allowedVlansHandler }],
              },
            ],
          },
          {
            kw: 'port-security',
            desc: 'Set port security characteristics',
            run: (ctx) =>
              withDevice(ctx, (d) => {
                const i = ifaceOf(d, ctx);
                if (!i) return;
                if (ctx.negate) i.portSecurity = undefined;
                else i.portSecurity = { enabled: true };
              }),
            next: [
              {
                kw: 'maximum',
                desc: 'Set the maximum number of secure MAC addresses',
                next: [
                  {
                    arg: 'int',
                    placeholder: 'Number (1-4096)',
                    desc: 'Maximum addresses',
                    run: (ctx) => {
                      const n = ctx.negate ? 1 : Number(ctx.args[0]);
                      if (!Number.isInteger(n) || n < 1 || n > 4096) return invalid(ctx.runtime, ctx.mode);
                      return withDevice(ctx, (d) => {
                        const i = ifaceOf(d, ctx);
                        if (!i) return;
                        i.portSecurity = { enabled: true, ...i.portSecurity, maximum: n };
                      });
                    },
                  },
                ],
              },
              {
                kw: 'violation',
                desc: 'Set the violation mode',
                next: [
                  {
                    arg: 'str',
                    placeholder: 'shutdown | restrict | protect',
                    desc: 'Violation mode',
                    run: (ctx) => {
                      const raw = (ctx.rest.trim().split(/\s+/)[0] ?? '').toLowerCase();
                      if (raw === '' && !ctx.negate) return out(ctx, '% Incomplete command.');
                      const mode = ctx.negate
                        ? 'shutdown'
                        : 'shutdown'.startsWith(raw)
                          ? 'shutdown'
                          : 'restrict'.startsWith(raw)
                            ? 'restrict'
                            : 'protect'.startsWith(raw)
                              ? 'protect'
                              : null;
                      if (!mode) return invalid(ctx.runtime, ctx.mode);
                      return withDevice(ctx, (d) => {
                        const i = ifaceOf(d, ctx);
                        if (!i) return;
                        i.portSecurity = { enabled: true, ...i.portSecurity, violation: mode };
                      });
                    },
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  };

  return [
    {
      kw: 'description',
      desc: 'Interface specific description',
      run: descriptionHandler,
      next: [{ arg: 'str', placeholder: 'Text', desc: 'Description text', run: descriptionHandler }],
    },
    {
      kw: 'shutdown',
      desc: 'Shutdown the selected interface',
      run: (ctx) =>
        withDevice(ctx, (d) => {
          const i = ifaceOf(d, ctx);
          if (i) i.adminUp = ctx.negate;
        }),
    },
    ipNode,
    {
      kw: 'speed',
      desc: 'Configure speed operation',
      run: speedHandler,
      next: [{ arg: 'str', placeholder: 'auto | 10 | 100 | 1000', desc: 'Speed', run: speedHandler }],
    },
    {
      kw: 'duplex',
      desc: 'Configure duplex operation',
      run: duplexHandler,
      next: [{ arg: 'str', placeholder: 'auto | full | half', desc: 'Duplex mode', run: duplexHandler }],
    },
    switchportNode,
    {
      kw: 'channel-group',
      desc: 'Add the interface to a channel group',
      run: channelGroupHandler,
      next: [{ arg: 'str', placeholder: '<id> mode active|passive|on', desc: 'Channel group and LACP mode', run: channelGroupHandler }],
    },
    {
      kw: 'spanning-tree',
      desc: 'Spanning tree subsystem',
      next: [
        {
          kw: 'portfast',
          desc: 'Enable an interface to move directly to forwarding',
          run: (ctx) =>
            withDevice(ctx, (d) => {
              const i = ifaceOf(d, ctx);
              if (i) i.portfast = !ctx.negate;
            }),
        },
        {
          kw: 'bpduguard',
          desc: 'Don\'t accept BPDUs on this interface',
          next: [
            {
              kw: 'enable',
              desc: 'Enable BPDU guard on this interface',
              run: (ctx) =>
                withDevice(ctx, (d) => {
                  const i = ifaceOf(d, ctx);
                  if (i) i.bpduguard = !ctx.negate;
                }),
            },
          ],
        },
      ],
    },
    noNode,
    doNode,
    exitNode,
    endNode,
  ];
}

function routerNodes(): CmdNode[] {
  return [
    {
      kw: 'network',
      desc: 'Enable routing on an IP network',
      next: [
        {
          arg: 'ipv4',
          placeholder: 'Network',
          desc: 'Network address',
          next: [
            {
              arg: 'ipv4',
              placeholder: 'Wildcard mask',
              desc: 'Wildcard bits',
              next: [
                {
                  kw: 'area',
                  desc: 'Set the OSPF area ID',
                  next: [{ arg: 'str', placeholder: 'Area ID', desc: 'Area ID (e.g. 0)', run: networkHandler }],
                },
              ],
            },
          ],
        },
      ],
    },
    {
      kw: 'router-id',
      desc: 'Router ID for this OSPF process',
      next: [{ arg: 'ipv4', placeholder: 'A.B.C.D', desc: 'Router ID', run: routerIdHandler }],
    },
    noNode,
    doNode,
    exitNode,
    endNode,
  ];
}

function lineNodes(): CmdNode[] {
  return [
    {
      kw: 'password',
      desc: 'Set a password',
      next: [{ arg: 'str', placeholder: 'Password', desc: 'Line password', run: linePasswordHandler }],
    },
    { kw: 'login', desc: 'Enable password checking', run: (ctx) => out(ctx, '') },
    noNode,
    doNode,
    exitNode,
    endNode,
  ];
}

function rootsFor(mode: CliMode): CmdNode[] {
  const show = showNode();
  if (mode.kind === 'user') {
    return [
      { kw: 'enable', desc: 'Turn on privileged commands', run: enableHandler },
      show,
      exitNode,
    ];
  }
  if (mode.kind === 'priv') {
    return [
      {
        kw: 'configure',
        desc: 'Enter configuration mode',
        next: [{ kw: 'terminal', desc: 'Configure from the terminal', run: enterGlobal }],
      },
      { kw: 'disable', desc: 'Turn off privileged commands', run: disableHandler },
      show,
      exitNode,
    ];
  }
  if (mode.kind === 'global') return globalNodes();
  if (mode.kind === 'interface') return interfaceNodes();
  if (mode.kind === 'router') return routerNodes();
  return lineNodes();
}

/* ------------------------------------------------------------------ */
/* Tokenizer helpers                                                   */
/* ------------------------------------------------------------------ */

function tokenOffset(rawLine: string, tokens: string[], index: number): number {
  const trimmed = rawLine.trim();
  let pos = 0;
  for (let k = 0; k < index; k++) {
    const found = trimmed.indexOf(tokens[k], pos);
    if (found < 0) return 0;
    pos = found + tokens[k].length;
  }
  const found = trimmed.indexOf(tokens[index], pos);
  return found < 0 ? 0 : found;
}

function sliceFromToken(rawLine: string, tokens: string[], index: number): string {
  const trimmed = rawLine.trim();
  const off = tokenOffset(trimmed, tokens, index);
  return trimmed.slice(off);
}

function validateArg(
  kind: ArgKind,
  tok: string,
  runtime: LabRuntime,
  deviceKey: string,
): { ok: true; value: string } | { ok: false } {
  switch (kind) {
    case 'iface': {
      const c = canonicalIface(tok);
      if (c && runtime.devices[deviceKey]?.interfaces[c]) return { ok: true, value: c };
      return { ok: false };
    }
    case 'ipv4': {
      const n = parseIpv4(tok);
      return n === null ? { ok: false } : { ok: true, value: formatIpv4(n) };
    }
    case 'mask': {
      return prefixFromMask(tok) === null ? { ok: false } : { ok: true, value: tok };
    }
    case 'int': {
      return /^\d+$/.test(tok) ? { ok: true, value: tok } : { ok: false };
    }
    case 'str':
      return { ok: true, value: tok };
  }
}

function errorOut(
  runtime: LabRuntime,
  mode: CliMode,
  kind: 'invalid' | 'incomplete' | 'ambiguous',
  col: number,
  tok?: string,
): CmdOutcome {
  if (kind === 'incomplete') return { runtime, mode, output: '% Incomplete command.' };
  if (kind === 'ambiguous') return { runtime, mode, output: `% Ambiguous command:  "${tok ?? ''}"` };
  const caret = ' '.repeat(Math.max(0, col)) + '^';
  return { runtime, mode, output: `% Invalid input detected at '^' marker.\n${caret}` };
}

function runTokens(
  runtime: LabRuntime,
  deviceKey: string,
  mode: CliMode,
  tokens: string[],
  rawLine: string,
  negate: boolean,
): CmdOutcome {
  let candidates = rootsFor(mode);
  let current: CmdNode | null = null;
  const args: string[] = [];
  let rest = '';

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const lower = tok.toLowerCase();
    const kwExact = candidates.find((n) => n.kw && n.kw === lower);
    if (kwExact) {
      current = kwExact;
      candidates = kwExact.next ?? [];
      continue;
    }
    const kwPrefix = candidates.filter((n) => n.kw && n.kw.startsWith(lower));
    if (kwPrefix.length > 1) {
      return errorOut(runtime, mode, 'ambiguous', tokenOffset(rawLine, tokens, i), tok);
    }
    if (kwPrefix.length === 1) {
      current = kwPrefix[0];
      candidates = current.next ?? [];
      continue;
    }
    const argNode = candidates.find((n) => n.arg);
    if (argNode) {
      if (argNode.arg === 'str') {
        rest = sliceFromToken(rawLine, tokens, i);
        args.push(rest);
        current = argNode;
        candidates = [];
        break;
      }
      const v = validateArg(argNode.arg!, tok, runtime, deviceKey);
      if (!v.ok) return errorOut(runtime, mode, 'invalid', tokenOffset(rawLine, tokens, i));
      args.push(v.value);
      current = argNode;
      candidates = argNode.next ?? [];
      continue;
    }
    return errorOut(runtime, mode, 'invalid', tokenOffset(rawLine, tokens, i));
  }

  if (!current) return errorOut(runtime, mode, 'invalid', 0);
  if (current.run) {
    return current.run({ runtime, deviceKey, mode, args, rest, negate });
  }
  return errorOut(runtime, mode, 'incomplete', 0);
}

/* ------------------------------------------------------------------ */
/* Help and completion                                                 */
/* ------------------------------------------------------------------ */

function advancePath(mode: CliMode, pathTokens: string[]): CmdNode[] | null {
  let candidates = rootsFor(mode);
  for (const tok of pathTokens) {
    const lower = tok.toLowerCase();
    const kwExact = candidates.find((n) => n.kw && n.kw === lower);
    const kwPrefix = candidates.filter((n) => n.kw && n.kw !== lower && n.kw.startsWith(lower));
    let node: CmdNode | undefined;
    if (kwExact) node = kwExact;
    else if (kwPrefix.length === 1) node = kwPrefix[0];
    else if (kwPrefix.length > 1) return null;
    else {
      const argNode = candidates.find((n) => n.arg);
      if (argNode) node = argNode;
      else return null;
    }
    candidates = node.next ?? [];
  }
  return candidates;
}

function argLabel(node: CmdNode): string {
  switch (node.arg) {
    case 'iface':
      return '<interface>';
    case 'ipv4':
      return '<A.B.C.D>';
    case 'mask':
      return '<mask>';
    case 'int':
      return '<number>';
    default:
      return node.placeholder ? `<${node.placeholder}>` : '<value>';
  }
}

export function helpForLine(_runtime: LabRuntime, mode: CliMode, line: string): string {
  const q = line.indexOf('?');
  if (q < 0) return '';
  const before = line.slice(0, q);
  const trimmedBefore = before.trim();
  let partial = '';
  let pathTokens: string[];
  if (trimmedBefore.length === 0) {
    pathTokens = [];
  } else if (/\s$/.test(before)) {
    pathTokens = trimmedBefore.split(/\s+/);
  } else {
    const parts = trimmedBefore.split(/\s+/);
    partial = parts.pop() ?? '';
    pathTokens = parts;
  }
  const candidates = advancePath(mode, pathTokens);
  if (!candidates) return '';
  const p = partial.toLowerCase();
  const matches = candidates.filter((n) => (n.kw ? n.kw.startsWith(p) : true));
  if (matches.length === 0) return '';
  const lines = matches.map((n) => {
    const label = n.kw ?? argLabel(n);
    return `  ${label.padEnd(18)}${n.desc ?? ''}`.trimEnd();
  });
  return lines.join('\n');
}

export function completeCommand(_runtime: LabRuntime, mode: CliMode, input: string): string {
  if (!input || /\s$/.test(input) || input.includes('?')) return input;
  const tokens = input.trim().split(/\s+/);
  const last = tokens[tokens.length - 1];
  const path = tokens.slice(0, -1);
  const candidates = advancePath(mode, path);
  if (!candidates) return input;
  const lowerLast = last.toLowerCase();
  const kws = candidates.filter((n) => n.kw && n.kw.startsWith(lowerLast)).map((n) => n.kw!);
  if (kws.length === 0) return input;
  let completion = kws[0];
  if (kws.length > 1) {
    completion = kws.reduce((a, b) => {
      let i = 0;
      while (i < a.length && i < b.length && a[i] === b[i]) i++;
      return a.slice(0, i);
    });
    if (completion.length <= lowerLast.length) return input;
  }
  const prefix = input.slice(0, input.length - last.length);
  return `${prefix}${completion}${kws.length === 1 ? ' ' : ''}`;
}

/* ------------------------------------------------------------------ */
/* Public execute API                                                  */
/* ------------------------------------------------------------------ */

export function executeCommand(runtime: LabRuntime, deviceKey: string, mode: CliMode, line: string): CmdOutcome {
  const trimmed = line.trim();
  if (trimmed === '') return { runtime, mode, output: '' };
  if (trimmed.includes('?')) {
    return { runtime, mode, output: helpForLine(runtime, mode, line) };
  }
  const tokens = trimmed.split(/\s+/);
  return runTokens(runtime, deviceKey, mode, tokens, trimmed, false);
}

/** Apply a running-config-style block of commands to one device (used for starting and solution configs). */
export function applyConfigLines(runtime: LabRuntime, deviceKey: string, config: string): LabRuntime {
  let rt = runtime;
  let mode: CliMode = { kind: 'global' };
  for (const raw of config.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('!') || line === 'end') continue;
    let res = executeCommand(rt, deviceKey, mode, line);
    if (res.output.startsWith('%') && mode.kind !== 'global') {
      res = executeCommand(rt, deviceKey, { kind: 'global' }, line);
    }
    rt = res.runtime;
    mode = res.mode;
  }
  return rt;
}

/** Create a blank runtime with one device (useful in tests). */
export function newRuntime(devices: DeviceState[]): LabRuntime {
  const map: Record<string, DeviceState> = {};
  for (const d of devices) map[d.key] = d;
  return { devices: map, links: [] };
}

void createInterface;
void formatMacIos;
