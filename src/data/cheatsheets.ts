export interface CheatSheetSection {
  heading: string;
  intro?: string;
  columns?: string[];
  rows?: string[][];
  bullets?: string[];
}

export interface CheatSheet {
  id: string;
  domainId: string;
  topicIds: string[];
  title: string;
  summary: string;
  sections: CheatSheetSection[];
}

export const cheatSheets: CheatSheet[] = [
  {
    id: 'subnet-table',
    domainId: '1.0',
    topicIds: ['1.3'],
    title: 'IPv4 subnet table',
    summary: 'Prefix, mask, wildcard mask, usable hosts and block size for common IPv4 prefixes.',
    sections: [
      {
        heading: 'Subnet table',
        columns: ['Prefix', 'Mask', 'Wildcard', 'Usable hosts', 'Block size'],
        rows: [
          ['/24', '255.255.255.0', '0.0.0.255', '254', '256'],
          ['/25', '255.255.255.128', '0.0.0.127', '126', '128'],
          ['/26', '255.255.255.192', '0.0.0.63', '62', '64'],
          ['/27', '255.255.255.224', '0.0.0.31', '30', '32'],
          ['/28', '255.255.255.240', '0.0.0.15', '14', '16'],
          ['/29', '255.255.255.248', '0.0.0.7', '6', '8'],
          ['/30', '255.255.255.252', '0.0.0.3', '2', '4'],
          ['/31', '255.255.255.254', '0.0.0.1', '2 (point-to-point, RFC 3021)', '2'],
          ['/32', '255.255.255.255', '0.0.0.0', '1 (host route)', '1'],
        ],
      },
      {
        heading: 'Memory aids',
        bullets: [
          'Block size (magic number) = 256 minus the mask octet. Example: /26 uses 192, so 256 - 192 = 64.',
          'Network addresses go up by the block size: 0, 64, 128, 192.',
          'Broadcast address = next network address minus 1.',
          'Wildcard mask = 255.255.255.255 minus the subnet mask.',
          'Private ranges: 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16. APIPA: 169.254.0.0/16. Loopback: 127.0.0.0/8.',
        ],
      },
    ],
  },
  {
    id: 'wireless-bands',
    domainId: '1.0',
    topicIds: ['1.5'],
    title: 'Wireless bands and channels',
    summary: '2.4 GHz, 5 GHz and 6 GHz channels, channel width, security protocols and interference.',
    sections: [
      {
        heading: 'Bands and channels',
        columns: ['Band', 'Common channels', 'Notes'],
        rows: [
          [
            '2.4 GHz',
            '1 to 11 (US/FCC), 1 to 13 (Europe/ETSI)',
            'Non-overlapping channels: 1, 6, 11. 20 MHz channels. Longer range, more interference.',
          ],
          [
            '5 GHz',
            'UNII-1 to UNII-3, for example 36, 40, 44, 48, 52, 56, 60, 64, 100 to 144, 149 to 161, 165',
            'More channels. 20, 40, 80 or 160 MHz width. DFS on some channels. Shorter range than 2.4 GHz.',
          ],
          ['6 GHz', 'Wi-Fi 6E', 'More spectrum. 20, 40, 80 or 160 MHz width. Shorter range.'],
        ],
      },
      {
        heading: 'Security protocols',
        bullets: [
          'WPA3 is the strongest: SAE handshake, GCMP encryption. WPA2 with AES-CCMP is still acceptable.',
          'WEP, WPA (TKIP) and open networks are weak or have no encryption.',
          'WPA2/WPA3-Enterprise uses 802.1X with a RADIUS server. Personal uses a pre-shared key.',
        ],
      },
      {
        heading: 'RF and interference',
        bullets: [
          'Higher frequency means more attenuation and shorter range.',
          '2.4 GHz channels overlap unless you use 1, 6 and 11. Adjacent-channel overlap causes interference.',
          'Co-channel interference comes from another AP on the same channel.',
          'Common 2.4 GHz interferers: microwave ovens, Bluetooth, cordless phones, nearby APs.',
          'Channel width: wider channels give more throughput but use more spectrum and see more interference.',
        ],
      },
    ],
  },
  {
    id: 'stp-port-states',
    domainId: '2.0',
    topicIds: ['2.5'],
    title: 'Rapid PVST+ states, roles and election',
    summary: 'STP port states and roles, root bridge election, port cost, and guard features.',
    sections: [
      {
        heading: 'Rapid PVST+ port states',
        columns: ['State', 'Learns MACs', 'Forwards frames', 'Notes'],
        rows: [
          ['Discarding', 'No', 'No', 'Includes the blocked (alternate) state. Receives BPDUs.'],
          ['Learning', 'Yes', 'No', 'Builds the MAC table before forwarding.'],
          ['Forwarding', 'Yes', 'Yes', 'Normal forwarding state.'],
        ],
      },
      {
        heading: 'Port roles',
        columns: ['Role', 'Meaning'],
        rows: [
          ['Root port', 'One per non-root switch. Best path to the root bridge.'],
          ['Designated port', 'One per segment. Forwards traffic for the segment.'],
          ['Alternate port', 'Blocked backup path to the root bridge.'],
          ['Backup port', 'Blocked backup path to a designated port. Rare.'],
          ['Disabled', 'Port is shut down or not participating.'],
        ],
      },
      {
        heading: 'Root bridge and path selection',
        bullets: [
          'Root bridge = lowest bridge ID = priority (default 32768) + extended system ID (VLAN ID) + MAC address.',
          'Lower priority number wins. Lower MAC address breaks a priority tie.',
          'Root port = lowest path cost to the root, then lowest sender bridge ID, then lowest sender port ID.',
          'STP cost (short method): 10 Mbps = 100, 100 Mbps = 19, 1 Gbps = 4, 10 Gbps = 2.',
        ],
      },
      {
        heading: 'Guard features',
        bullets: [
          'PortFast: edge port skips Discarding and Learning and goes straight to Forwarding.',
          'BPDU guard: err-disables a PortFast port that receives a BPDU.',
          'Root guard: keeps a port as designated and blocks superior BPDUs (stops a new root bridge).',
          'Loop guard: blocks a port that stops receiving BPDUs, so a root port cannot become designated and create a loop.',
        ],
      },
    ],
  },
  {
    id: 'ad-values',
    domainId: '3.0',
    topicIds: ['3.1'],
    title: 'Administrative distance (AD) values',
    summary: 'Default AD for common route sources, and the order of route selection.',
    sections: [
      {
        heading: 'Default administrative distance',
        columns: ['Route source', 'Default AD'],
        rows: [
          ['Connected', '0'],
          ['Static', '1'],
          ['eBGP', '20'],
          ['EIGRP (internal)', '90'],
          ['IGRP (legacy)', '100'],
          ['OSPF', '110'],
          ['IS-IS', '115'],
          ['RIP', '120'],
          ['EIGRP (external)', '170'],
          ['iBGP', '200'],
        ],
      },
      {
        heading: 'Rules of thumb',
        bullets: [
          'Longest prefix match comes first. AD is compared only when two routes have the same prefix.',
          'Lower AD wins. Lower metric wins between routes from the same protocol.',
          'A floating static route is a static route with an AD higher than the main route, for example 130.',
          'Change a static route AD with the number at the end: `ip route 0.0.0.0 0.0.0.0 10.0.1.2 130`.',
          'Brackets in `show ip route` show `[AD/metric]`.',
        ],
      },
    ],
  },
  {
    id: 'ospf-states',
    domainId: '3.0',
    topicIds: ['3.3'],
    title: 'OSPF neighbor states, timers and election',
    summary: 'OSPF neighbor states from Down to Full, timers, multicast addresses, DR/BDR election and router ID.',
    sections: [
      {
        heading: 'Neighbor states',
        columns: ['State', 'What happens'],
        rows: [
          ['Down', 'No hello received from the neighbor yet.'],
          ['Init', 'Hello received, but the router does not see its own router ID in the hello.'],
          ['2-Way', 'Bidirectional communication. Two DROther routers stop here.'],
          ['ExStart', 'Master and slave negotiation. MTU is checked here.'],
          ['Exchange', 'Routers exchange database description (DBD) packets.'],
          ['Loading', 'Routers request and receive missing LSAs.'],
          ['Full', 'Adjacency complete. Both routers have the same link-state database.'],
        ],
      },
      {
        heading: 'Timers and multicast',
        columns: ['Network type', 'Hello', 'Dead', 'Multicast'],
        rows: [
          ['Broadcast', '10 s', '40 s', '224.0.0.5 (all), 224.0.0.6 (DR/BDR)'],
          ['Point-to-point', '10 s', '40 s', '224.0.0.5'],
          ['NBMA / non-broadcast', '30 s', '120 s', 'Unicast to configured neighbors'],
        ],
      },
      {
        heading: 'DR/BDR and router ID',
        bullets: [
          'DR election: highest interface priority (default 1), then highest router ID. Priority 0 never becomes DR or BDR.',
          'The election is not preemptive. A current DR keeps the role until it fails or the OSPF process restarts.',
          'Point-to-point links have no DR or BDR. Neighbors go straight to Full.',
          'Router ID order: manual `router-id`, then highest loopback IPv4 address, then highest active interface IPv4 address.',
          'OSPFv3 uses FF02::5 and FF02::6, is enabled per interface with `ipv6 ospf 1 area 0`, and still needs an IPv4-format router ID.',
        ],
      },
    ],
  },
  {
    id: 'acl-rules',
    domainId: '4.0',
    topicIds: ['4.6'],
    title: 'IPv4 ACL rules of thumb',
    summary: 'Standard and extended ACL numbers, matching, placement, wildcard masks and verification.',
    sections: [
      {
        heading: 'Standard vs extended',
        columns: ['Item', 'Standard ACL', 'Extended ACL'],
        rows: [
          ['Numbered ranges', '1 to 99, 1300 to 1999', '100 to 199, 2000 to 2699'],
          ['Matches', 'Source IP address only', 'Source, destination, protocol and port'],
          ['Place near', 'The destination', 'The source'],
          ['Named syntax', '`ip access-list standard NAME`', '`ip access-list extended NAME`'],
          ['Apply', '`ip access-group NAME in|out`', '`ip access-group NAME in|out`'],
        ],
      },
      {
        heading: 'Rules of thumb',
        bullets: [
          'Every ACL ends with an implicit `deny any`. Add an explicit permit if traffic must pass.',
          'First match wins. Put specific entries before general entries. Order matters.',
          'Wildcard mask: 0 means the bit must match, 255 means the bit is ignored. Example: `10.0.0.0 0.0.0.255` matches all of 10.0.0.0/24.',
          'One ACL per interface, per direction, per protocol. Traffic is checked against the ACL applied to that interface and direction.',
          'Standard ACLs filter on source only, so place them near the destination to avoid blocking other traffic.',
          'Extended ACLs can filter on source, destination, protocol and port, so place them near the source.',
          'Use `show access-lists` to see match counters and `show ip interface` to see which ACL is applied where.',
          'Use sequence numbers or a `remark` to document named ACL entries.',
        ],
      },
    ],
  },
  {
    id: 'common-ports',
    domainId: '4.0',
    topicIds: ['4.1', '4.2', '4.4'],
    title: 'Common TCP and UDP port numbers',
    summary: 'Port numbers for common network services, including management and file transfer.',
    sections: [
      {
        heading: 'Port numbers',
        columns: ['Port', 'Transport', 'Service', 'Notes'],
        rows: [
          ['20', 'TCP', 'FTP data', 'Data channel'],
          ['21', 'TCP', 'FTP control', 'Commands'],
          ['22', 'TCP', 'SSH', 'Also SFTP and SCP for secure copy'],
          ['23', 'TCP', 'Telnet', 'Cleartext, avoid'],
          ['25', 'TCP', 'SMTP', 'Mail transfer'],
          ['53', 'UDP/TCP', 'DNS', 'UDP for queries, TCP for zone transfers and large replies'],
          ['67', 'UDP', 'DHCPv4 server', 'Server listens on 67'],
          ['68', 'UDP', 'DHCPv4 client', 'Client listens on 68'],
          ['69', 'UDP', 'TFTP', 'No authentication'],
          ['80', 'TCP', 'HTTP', 'Web'],
          ['110', 'TCP', 'POP3', 'Mail retrieval'],
          ['123', 'UDP', 'NTP', 'Time sync'],
          ['143', 'TCP', 'IMAP', 'Mail retrieval'],
          ['161', 'UDP', 'SNMP', 'Polls and queries'],
          ['162', 'UDP', 'SNMP traps', 'Notifications from agents'],
          ['389', 'TCP/UDP', 'LDAP', 'Directory service'],
          ['443', 'TCP', 'HTTPS', 'Web over TLS'],
          ['514', 'UDP', 'Syslog', 'Log messages'],
          ['636', 'TCP', 'LDAPS', 'LDAP over TLS'],
        ],
      },
      {
        heading: 'Rules of thumb',
        bullets: [
          'SSH (TCP 22) carries SFTP and SCP. TFTP is UDP 69 and has no login.',
          'FTP uses two ports: TCP 21 for control and TCP 20 for data.',
          'SNMP polls use UDP 161. Traps use UDP 162.',
        ],
      },
    ],
  },
  {
    id: 'dns-records',
    domainId: '4.0',
    topicIds: ['4.4'],
    title: 'DNS record types',
    summary: 'A, AAAA, CNAME, MX, NS and PTR records, with examples and lookup commands.',
    sections: [
      {
        heading: 'Record types',
        columns: ['Type', 'What it maps', 'Example'],
        rows: [
          ['A', 'Host name to IPv4 address', '`www.example.com. 300 IN A 192.0.2.10`'],
          ['AAAA', 'Host name to IPv6 address', '`www.example.com. 300 IN AAAA 2001:db8::10`'],
          ['CNAME', 'Alias name to canonical name', '`web.example.com. IN CNAME www.example.com.`'],
          ['MX', 'Domain to mail server and preference', '`example.com. IN MX 10 mail.example.com.`'],
          ['NS', 'Domain to authoritative name servers', '`example.com. IN NS ns1.example.com.`'],
          ['PTR', 'IP address to host name (reverse DNS)', '`10.2.0.192.in-addr.arpa. IN PTR host.example.com.`'],
        ],
      },
      {
        heading: 'Rules of thumb',
        bullets: [
          'A and AAAA answer forward lookups: name to address. PTR answers reverse lookups: address to name.',
          'CNAME points one name to another name. A CNAME cannot share a name with other records.',
          'MX has a preference number. Lower is preferred. The A or AAAA record of the mail server resolves the name.',
          'NS records list the name servers that are authoritative for the zone.',
          'Check with `nslookup`, `dig`, or `ipconfig /all` and `ipconfig /flushdns` on Windows.',
        ],
      },
    ],
  },
  {
    id: 'syslog-severity',
    domainId: '5.0',
    topicIds: ['5.6'],
    title: 'Syslog severity levels 0 to 7',
    summary: 'Syslog severity levels, message format, facilities and logging commands.',
    sections: [
      {
        heading: 'Severity levels',
        columns: ['Level', 'Name', 'Meaning'],
        rows: [
          ['0', 'Emergencies', 'System is unusable'],
          ['1', 'Alerts', 'Immediate action is needed'],
          ['2', 'Critical', 'Critical condition'],
          ['3', 'Errors', 'Error condition'],
          ['4', 'Warnings', 'Warning condition'],
          ['5', 'Notifications', 'Normal but significant event, for example an interface line protocol up or down'],
          ['6', 'Informational', 'Normal message'],
          ['7', 'Debugging', 'Debug output'],
        ],
      },
      {
        heading: 'Message format',
        bullets: [
          'Format: `%FACILITY-SEVERITY-MNEMONIC: message`.',
          'Example: `%LINEPROTO-5-UPDOWN: Line protocol on Interface GigabitEthernet0/1, changed state to up`.',
          'Facility is the source of the message, for example LINEPROTO, SYS, OSPF, LINK, or SEC_LOGIN.',
          'Level 0 is the most severe and level 7 is the least severe. Mnemonic: Every Awesome Cisco Engineer Will Need Ice cream Daily (0 to 7).',
          '`logging trap <level>` sets the lowest severity sent to a syslog server. `logging console` and `logging buffered` set local destinations.',
          '`show logging` shows the local log buffer.',
        ],
      },
    ],
  },
];

export function getCheatSheet(id: string): CheatSheet | undefined {
  return cheatSheets.find((s) => s.id === id);
}
