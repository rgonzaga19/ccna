import type { ReactNode } from 'react';

const box = '#1e293b';
const boxStroke = '#475569';
const accentBox = '#0c4a6e';
const accent = '#38bdf8';
const textColor = '#e2e8f0';
const muted = '#94a3b8';
const green = '#34d399';
const amber = '#fbbf24';

function Frame({ label, children }: { label: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 640 320" role="img" aria-label={label} className="h-auto w-full">
      {children}
    </svg>
  );
}

function RoutingTableLookup() {
  return (
    <Frame label="Routing table lookup: a packet to 10.2.0.5 selects the OSPF route 10.2.0.0/24 by longest prefix match">
      <rect x="16" y="14" width="220" height="46" rx="10" fill={accentBox} stroke={accent} />
      <text x="126" y="43" textAnchor="middle" fill={textColor} fontSize="15" fontWeight="600">
        Packet to 10.2.0.5
      </text>
      <line x1="126" y1="60" x2="126" y2="92" stroke={accent} strokeWidth="2" />
      <polygon points="126,96 121,88 131,88" fill={accent} />
      <rect x="16" y="96" width="608" height="178" rx="12" fill={box} stroke={boxStroke} />
      <text x="32" y="120" fill={muted} fontSize="11" fontWeight="700" letterSpacing="1">
        ROUTING TABLE (BEST ROUTES)
      </text>
      <text x="32" y="150" fill={muted} fontSize="13" fontFamily="monospace">
        {'S*  0.0.0.0/0        [1/0]    via 10.0.0.2'}
      </text>
      <text x="612" y="150" textAnchor="end" fill={muted} fontSize="11">
        default, last choice
      </text>
      <rect x="24" y="164" width="592" height="32" rx="6" fill="none" stroke={accent} strokeDasharray="4 3" />
      <text x="32" y="186" fill={textColor} fontSize="13" fontWeight="600" fontFamily="monospace">
        {'O   10.2.0.0/24     [110/2]  via 10.0.0.2'}
      </text>
      <text x="612" y="186" textAnchor="end" fill={accent} fontSize="11" fontWeight="700">
        longest match, selected
      </text>
      <text x="32" y="222" fill={muted} fontSize="13" fontFamily="monospace">
        {'C   10.1.0.0/24     directly connected, Gi0/1'}
      </text>
      <text x="32" y="258" fill={muted} fontSize="13" fontFamily="monospace">
        {'C   10.0.0.0/30     directly connected, Gi0/0'}
      </text>
      <text x="320" y="298" textAnchor="middle" fill={textColor} fontSize="12">
        Longest prefix match first. Then lower AD. Then lower metric.
      </text>
      <text x="320" y="314" textAnchor="middle" fill={muted} fontSize="11">
        The default route 0.0.0.0/0 is used only when no more specific route matches.
      </text>
    </Frame>
  );
}

function StaticRouteTypes() {
  return (
    <Frame label="Four static route forms around router R1: default route, network route, host route and floating static route">
      <rect x="16" y="20" width="250" height="58" rx="10" fill={box} stroke={boxStroke} />
      <text x="28" y="42" fill={textColor} fontSize="13" fontWeight="700">
        Default route
      </text>
      <text x="28" y="62" fill={accent} fontSize="11" fontFamily="monospace">
        ip route 0.0.0.0 0.0.0.0 10.0.0.2
      </text>
      <rect x="374" y="20" width="250" height="58" rx="10" fill={box} stroke={boxStroke} />
      <text x="386" y="42" fill={textColor} fontSize="13" fontWeight="700">
        Network route
      </text>
      <text x="386" y="62" fill={accent} fontSize="11" fontFamily="monospace">
        ip route 10.20.0.0 255.255.255.0 10.0.0.2
      </text>
      <rect x="16" y="242" width="250" height="58" rx="10" fill={box} stroke={boxStroke} />
      <text x="28" y="264" fill={textColor} fontSize="13" fontWeight="700">
        Host route
      </text>
      <text x="28" y="284" fill={accent} fontSize="11" fontFamily="monospace">
        ip route 10.20.0.5 255.255.255.255 10.0.0.2
      </text>
      <rect x="374" y="242" width="250" height="58" rx="10" fill={box} stroke={boxStroke} />
      <text x="386" y="264" fill={textColor} fontSize="13" fontWeight="700">
        Floating static (backup)
      </text>
      <text x="386" y="284" fill={amber} fontSize="11" fontFamily="monospace">
        ip route 0.0.0.0 0.0.0.0 10.0.1.2 130
      </text>
      <line x1="141" y1="78" x2="286" y2="142" stroke={muted} strokeWidth="1.5" />
      <line x1="499" y1="78" x2="354" y2="142" stroke={muted} strokeWidth="1.5" />
      <line x1="141" y1="242" x2="286" y2="178" stroke={muted} strokeWidth="1.5" />
      <line x1="499" y1="242" x2="354" y2="178" stroke={muted} strokeWidth="1.5" />
      <circle cx="320" cy="160" r="40" fill={accentBox} stroke={accent} strokeWidth="2" />
      <text x="320" y="166" textAnchor="middle" fill={textColor} fontSize="18" fontWeight="700">
        R1
      </text>
      <text x="320" y="228" textAnchor="middle" fill={muted} fontSize="11">
        Each route needs a reachable next hop.
      </text>
    </Frame>
  );
}

function OspfDrBdr() {
  const routers = [
    { cx: 110, name: 'R1', role: 'DR', id: '1.1.1.1', lead: true },
    { cx: 250, name: 'R2', role: 'BDR', id: '2.2.2.2', lead: true },
    { cx: 390, name: 'R3', role: 'DROther', id: '3.3.3.3', lead: false },
    { cx: 530, name: 'R4', role: 'DROther', id: '4.4.4.4', lead: false },
  ];
  return (
    <Frame label="OSPF broadcast segment with one Designated Router, one Backup Designated Router and two DROther routers">
      <text x="320" y="32" textAnchor="middle" fill={textColor} fontSize="14" fontWeight="700">
        Broadcast segment: DR and BDR are elected
      </text>
      <line x1="50" y1="118" x2="590" y2="118" stroke={boxStroke} strokeWidth="6" strokeLinecap="round" />
      {routers.map((r) => (
        <g key={r.name}>
          <circle cx={r.cx} cy="118" r="34" fill={r.lead ? accentBox : box} stroke={r.lead ? accent : boxStroke} strokeWidth="2" />
          <text x={r.cx} y="114" textAnchor="middle" fill={textColor} fontSize="14" fontWeight="700">
            {r.name}
          </text>
          <text x={r.cx} y="132" textAnchor="middle" fill={r.lead ? accent : muted} fontSize="11">
            {r.role}
          </text>
          <text x={r.cx} y="176" textAnchor="middle" fill={muted} fontSize="12" fontFamily="monospace">
            {r.id}
          </text>
        </g>
      ))}
      <text x="320" y="212" textAnchor="middle" fill={textColor} fontSize="12">
        Election: highest priority (default 1), then highest router ID. Priority 0 never becomes DR or BDR.
      </text>
      <text x="320" y="232" textAnchor="middle" fill={muted} fontSize="12">
        The election is not preemptive. Clear the OSPF process to force a new election.
      </text>
      <text x="320" y="266" textAnchor="middle" fill={textColor} fontSize="12">
        DR and BDR form Full adjacencies with all routers. DROther pairs stay at 2-Way.
      </text>
      <text x="320" y="288" textAnchor="middle" fill={muted} fontSize="11">
        Hellos go to 224.0.0.5. DR and BDR also listen on 224.0.0.6.
      </text>
    </Frame>
  );
}

function HsrpFailover() {
  return (
    <Frame label="HSRP failover: hosts use virtual IP 192.168.10.1, R1 is Active, R2 is Standby and takes over if R1 fails">
      <rect x="14" y="110" width="150" height="64" rx="10" fill={box} stroke={boxStroke} />
      <text x="89" y="132" textAnchor="middle" fill={textColor} fontSize="13" fontWeight="700">
        Hosts
      </text>
      <text x="89" y="150" textAnchor="middle" fill={muted} fontSize="11">
        default gateway
      </text>
      <text x="89" y="166" textAnchor="middle" fill={accent} fontSize="11" fontFamily="monospace">
        192.168.10.1
      </text>
      <rect x="215" y="112" width="110" height="60" rx="10" fill={box} stroke={boxStroke} />
      <text x="270" y="147" textAnchor="middle" fill={textColor} fontSize="13" fontWeight="700">
        Switch
      </text>
      <line x1="164" y1="142" x2="215" y2="142" stroke={accent} strokeWidth="2" />
      <line x1="325" y1="130" x2="430" y2="78" stroke={accent} strokeWidth="2" />
      <line x1="325" y1="154" x2="430" y2="244" stroke={muted} strokeWidth="2" />
      <text x="270" y="196" textAnchor="middle" fill={accent} fontSize="12" fontWeight="600">
        VIP 192.168.10.1
      </text>
      <text x="270" y="212" textAnchor="middle" fill={muted} fontSize="11">
        virtual MAC 0000.0C9F.F00A
      </text>
      <rect x="430" y="28" width="196" height="84" rx="10" fill={accentBox} stroke={accent} strokeWidth="2" />
      <text x="444" y="52" fill={green} fontSize="14" fontWeight="700">
        R1: Active
      </text>
      <text x="444" y="74" fill={textColor} fontSize="12">
        priority 110, preempt on
      </text>
      <text x="444" y="94" fill={muted} fontSize="12" fontFamily="monospace">
        192.168.10.2
      </text>
      <rect x="430" y="208" width="196" height="84" rx="10" fill={box} stroke={boxStroke} />
      <text x="444" y="232" fill={amber} fontSize="14" fontWeight="700">
        R2: Standby
      </text>
      <text x="444" y="254" fill={textColor} fontSize="12">
        priority 100, preempt off
      </text>
      <text x="444" y="274" fill={muted} fontSize="12" fontFamily="monospace">
        192.168.10.3
      </text>
      <path d="M430 250 C 384 250, 384 70, 430 70" fill="none" stroke={amber} strokeWidth="2" strokeDasharray="5 4" />
      <polygon points="430,70 422,68 426,77" fill={amber} />
      <text x="394" y="164" textAnchor="middle" fill={amber} fontSize="11" fontWeight="700">
        failover
      </text>
      <text x="14" y="250" fill={muted} fontSize="12">
        If R1 stops sending hellos,
      </text>
      <text x="14" y="268" fill={muted} fontSize="12">
        the hold timer expires and
      </text>
      <text x="14" y="286" fill={muted} fontSize="12">
        R2 becomes Active.
      </text>
    </Frame>
  );
}

function StpPortRoles() {
  return (
    <Frame label="STP port roles on three switches: SW1 is the root bridge, SW2 and SW3 use root ports, one port is an alternate blocked port">
      <text x="320" y="30" textAnchor="middle" fill={textColor} fontSize="14" fontWeight="700">
        SW1 is the root bridge (lowest bridge ID)
      </text>
      <line x1="152" y1="106" x2="298" y2="212" stroke={boxStroke} strokeWidth="3" />
      <line x1="166" y1="84" x2="474" y2="84" stroke={boxStroke} strokeWidth="3" />
      <line x1="342" y1="212" x2="490" y2="106" stroke={boxStroke} strokeWidth="3" />
      <circle cx="130" cy="84" r="36" fill={accentBox} stroke={accent} strokeWidth="2" />
      <text x="130" y="80" textAnchor="middle" fill={textColor} fontSize="14" fontWeight="700">
        SW1
      </text>
      <text x="130" y="97" textAnchor="middle" fill={accent} fontSize="11">
        Root
      </text>
      <circle cx="320" cy="236" r="36" fill={box} stroke={boxStroke} strokeWidth="2" />
      <text x="320" y="232" textAnchor="middle" fill={textColor} fontSize="14" fontWeight="700">
        SW2
      </text>
      <text x="320" y="249" textAnchor="middle" fill={muted} fontSize="10">
        Non-root
      </text>
      <circle cx="510" cy="84" r="36" fill={box} stroke={boxStroke} strokeWidth="2" />
      <text x="510" y="80" textAnchor="middle" fill={textColor} fontSize="14" fontWeight="700">
        SW3
      </text>
      <text x="510" y="97" textAnchor="middle" fill={muted} fontSize="10">
        Non-root
      </text>
      <text x="225" y="146" textAnchor="middle" fill={muted} fontSize="11">
        Gi0/1 DP
      </text>
      <text x="225" y="170" textAnchor="middle" fill={muted} fontSize="11">
        Gi0/2 RP
      </text>
      <text x="320" y="72" textAnchor="middle" fill={muted} fontSize="11">
        DP to RP
      </text>
      <text x="440" y="164" textAnchor="middle" fill={amber} fontSize="11">
        Alt (blocked)
      </text>
      <text x="320" y="294" textAnchor="middle" fill={textColor} fontSize="11">
        Root port: best path to the root. Designated port: forwards on a segment. Alternate port: blocked backup path.
      </text>
      <text x="320" y="312" textAnchor="middle" fill={muted} fontSize="11">
        Rapid PVST+ states: Discarding, Learning, Forwarding. PortFast edge ports go straight to Forwarding.
      </text>
    </Frame>
  );
}

function NatInsideOutside() {
  return (
    <Frame label="NAT inside and outside interfaces: inside local 10.0.0.2 is translated to inside global 203.0.113.5">
      <text x="320" y="30" textAnchor="middle" fill={muted} fontSize="12">
        NAT translates the private inside local address to a public inside global address
      </text>
      <rect x="14" y="120" width="150" height="64" rx="10" fill={box} stroke={boxStroke} />
      <text x="89" y="144" textAnchor="middle" fill={textColor} fontSize="13" fontWeight="700">
        Inside host
      </text>
      <text x="89" y="164" textAnchor="middle" fill={accent} fontSize="12" fontFamily="monospace">
        10.0.0.2
      </text>
      <rect x="230" y="86" width="170" height="136" rx="12" fill={accentBox} stroke={accent} strokeWidth="2" />
      <text x="315" y="112" textAnchor="middle" fill={textColor} fontSize="14" fontWeight="700">
        NAT router
      </text>
      <text x="315" y="138" textAnchor="middle" fill={textColor} fontSize="12">
        Gi0/0 = inside
      </text>
      <text x="315" y="156" textAnchor="middle" fill={muted} fontSize="12" fontFamily="monospace">
        10.0.0.1
      </text>
      <text x="315" y="182" textAnchor="middle" fill={textColor} fontSize="12">
        Gi0/1 = outside
      </text>
      <text x="315" y="200" textAnchor="middle" fill={muted} fontSize="12" fontFamily="monospace">
        203.0.113.1
      </text>
      <rect x="470" y="120" width="156" height="64" rx="10" fill={box} stroke={boxStroke} />
      <text x="548" y="144" textAnchor="middle" fill={textColor} fontSize="13" fontWeight="700">
        Internet server
      </text>
      <text x="548" y="164" textAnchor="middle" fill={accent} fontSize="12" fontFamily="monospace">
        198.51.100.10
      </text>
      <line x1="164" y1="142" x2="230" y2="142" stroke={accent} strokeWidth="2" />
      <polygon points="230,142 221,137 221,147" fill={accent} />
      <line x1="400" y1="142" x2="470" y2="142" stroke={accent} strokeWidth="2" />
      <polygon points="470,142 461,137 461,147" fill={accent} />
      <rect x="14" y="240" width="612" height="66" rx="10" fill={box} stroke={boxStroke} />
      <text x="28" y="264" fill={textColor} fontSize="11" fontFamily="monospace">
        {'10.0.0.2:51612 (inside local) -> 203.0.113.5:51612 (inside global)'}
      </text>
      <text x="28" y="284" fill={muted} fontSize="11" fontFamily="monospace">
        {'-> 198.51.100.10:443 (outside global). Return traffic uses the table in reverse.'}
      </text>
    </Frame>
  );
}

function TrunkVlan() {
  return (
    <Frame label="802.1Q trunk between two switches carries VLAN 10 and VLAN 20, with access ports to PCs">
      <text x="320" y="26" textAnchor="middle" fill={textColor} fontSize="14" fontWeight="700">
        Trunk links carry many VLANs. Access links carry one VLAN.
      </text>
      <rect x="10" y="34" width="130" height="44" rx="8" fill={box} stroke={boxStroke} />
      <text x="75" y="61" textAnchor="middle" fill={textColor} fontSize="12">
        PC-A, VLAN 10
      </text>
      <rect x="10" y="212" width="130" height="44" rx="8" fill={box} stroke={boxStroke} />
      <text x="75" y="239" textAnchor="middle" fill={textColor} fontSize="12">
        PC-B, VLAN 20
      </text>
      <rect x="190" y="84" width="120" height="124" rx="10" fill={accentBox} stroke={accent} strokeWidth="2" />
      <text x="250" y="114" textAnchor="middle" fill={textColor} fontSize="16" fontWeight="700">
        SW1
      </text>
      <text x="250" y="136" textAnchor="middle" fill={muted} fontSize="11">
        access Gi0/1: VLAN 10
      </text>
      <text x="250" y="156" textAnchor="middle" fill={muted} fontSize="11">
        access Gi0/2: VLAN 20
      </text>
      <text x="250" y="184" textAnchor="middle" fill={accent} fontSize="11">
        trunk Gi0/3
      </text>
      <rect x="370" y="84" width="120" height="124" rx="10" fill={accentBox} stroke={accent} strokeWidth="2" />
      <text x="430" y="114" textAnchor="middle" fill={textColor} fontSize="16" fontWeight="700">
        SW2
      </text>
      <text x="430" y="184" textAnchor="middle" fill={accent} fontSize="11">
        trunk Gi0/3
      </text>
      <rect x="520" y="124" width="110" height="44" rx="8" fill={box} stroke={boxStroke} />
      <text x="575" y="151" textAnchor="middle" fill={textColor} fontSize="12">
        PC-C, VLAN 10
      </text>
      <line x1="140" y1="56" x2="190" y2="106" stroke={muted} strokeWidth="2" />
      <text x="146" y="76" fill={muted} fontSize="10">
        access VLAN 10
      </text>
      <line x1="140" y1="234" x2="190" y2="186" stroke={muted} strokeWidth="2" />
      <text x="146" y="256" fill={muted} fontSize="10">
        access VLAN 20
      </text>
      <line x1="310" y1="146" x2="370" y2="146" stroke={accent} strokeWidth="4" />
      <text x="340" y="132" textAnchor="middle" fill={accent} fontSize="11" fontWeight="700">
        802.1Q trunk
      </text>
      <text x="340" y="172" textAnchor="middle" fill={muted} fontSize="10">
        tagged VLAN 10, 20
      </text>
      <text x="340" y="186" textAnchor="middle" fill={muted} fontSize="10">
        native VLAN 1 untagged
      </text>
      <line x1="490" y1="146" x2="520" y2="146" stroke={muted} strokeWidth="2" />
      <text x="575" y="192" textAnchor="middle" fill={muted} fontSize="10">
        access VLAN 10
      </text>
      <text x="320" y="282" textAnchor="middle" fill={textColor} fontSize="11">
        802.1Q adds a 4-byte tag with the VLAN ID. The native VLAN is sent untagged.
      </text>
      <text x="320" y="300" textAnchor="middle" fill={muted} fontSize="11">
        Both ends of a trunk must agree on the native VLAN. A mismatch causes %CDP-4-NATIVE_VLAN_MISMATCH.
      </text>
    </Frame>
  );
}

const registry: Record<string, { title: string; Component: () => ReactNode }> = {
  'routing-table-lookup': {
    title: 'Routing table lookup',
    Component: RoutingTableLookup,
  },
  'static-route-types': {
    title: 'Static route forms',
    Component: StaticRouteTypes,
  },
  'ospf-dr-bdr': {
    title: 'OSPF DR and BDR election on a broadcast segment',
    Component: OspfDrBdr,
  },
  'hsrp-failover': {
    title: 'HSRP Active and Standby failover',
    Component: HsrpFailover,
  },
  'stp-port-roles': {
    title: 'STP port roles on three switches',
    Component: StpPortRoles,
  },
  'nat-inside-outside': {
    title: 'NAT inside and outside interfaces',
    Component: NatInsideOutside,
  },
  'trunk-vlan': {
    title: '802.1Q trunk and access VLANs',
    Component: TrunkVlan,
  },
};

export function Diagram({ id }: { id: string }) {
  const entry = registry[id];
  if (!entry) {
    return <p className="text-sm text-slate-500">Diagram not available.</p>;
  }
  const { Component } = entry;
  return <Component />;
}
