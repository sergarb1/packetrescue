import { isHostNode, isRouterNode, isSwitchNode, type MissionNode } from '../../schemas/mission-types'
import { parse as parseIp } from '../addressing/ipv4-extra'
import { freshState, getNode, hostUnit, routerUnits, unitKey } from '../core/state'
import type { NetworkState, SimulationResult } from '../core/types'
import { listRoutes, ospfNeighbors } from '../routing/routing'
import type { RouterNode, ServerNode, SwitchNode } from '../../schemas/mission-types'
import { resolveDhcpLease } from '../services/dhcp'
import { syncTime } from '../services/ntp'
import { fetchWeb } from '../services/web'
import { createContext } from '../simulation/context'
import { switchEtherChannelGroups, wifiInterferingChannels, wifiPowerRangeM } from '../ethernet/l2'

export interface DiagnosticOption {
  id: string
  label: string
}

export interface DiagnosticOutput {
  command: string
  text: string
}

export function getDiagnosticOptions(node: MissionNode, state?: NetworkState): DiagnosticOption[] {
  if (isHostNode(node)) {
    const options: DiagnosticOption[] = [
      { id: 'ipconfig', label: 'Ver configuración IP' },
      { id: 'routes', label: 'Ver tabla de rutas' },
      { id: 'arp', label: 'Ver caché ARP' },
      { id: 'time', label: 'Ver hora y NTP' },
    ]
    if (node.kind === 'server') options.push({ id: 'services', label: 'Ver servicios' })
    const hasWeb = !!state?.nodes.some((n) => n.kind === 'server' && n.services?.web !== undefined)
    if (hasWeb) options.push({ id: 'web', label: 'Probar web (HTTP)' })
    return options
  }
  if (isSwitchNode(node)) {
    return [
      { id: 'vlans', label: 'Ver VLANs' },
      { id: 'ports', label: 'Ver puertos' },
      { id: 'mac', label: 'Ver tabla MAC' },
      { id: 'etherchannel', label: 'Ver EtherChannel' },
      { id: 'stack', label: 'Ver stack' },
      { id: 'wireless', label: 'Ver Wi-Fi' },
    ]
  }
  if (isRouterNode(node)) {
    return [
      { id: 'ipconfig', label: 'Ver interfaces' },
      { id: 'routes', label: 'Ver tabla de rutas' },
      { id: 'arp', label: 'Ver tabla ARP' },
      { id: 'ospf', label: 'Ver OSPF' },
      { id: 'acl', label: 'Ver ACL' },
    ]
  }
  return []
}

function pad(value: string, width: number): string {
  return value.length >= width ? `${value} ` : value.padEnd(width, ' ')
}

function hostIpConfig(state: NetworkState, node: MissionNode): DiagnosticOutput {
  if (!isHostNode(node)) return { command: '$ ip a', text: '' }
  const iface = node.interfaces[0]
  const lines = ['$ ip a', '']
  lines.push(`${iface.name}:`)
  lines.push(`  state ${iface.adminUp ? 'UP' : 'DOWN (administratively down)'}`)
  if (iface.dhcp) {
    lines.push('  modo DHCP')
    const lease = resolveDhcpLease(state, node.id, iface.id)
    if (lease.ok && lease.lease) {
      lines.push(`  inet ${lease.lease.ip}/${lease.lease.prefix}`)
      lines.push(`  gateway ${lease.lease.gateway}`)
      lines.push(`  dns ${lease.lease.dns}`)
      lines.push(`  concesión de ${lease.lease.serverName}`)
    } else {
      lines.push('  inet (sin dirección)')
      lines.push('  gateway (pendiente de DHCP)')
      lines.push('  dns (pendiente de DHCP)')
      lines.push('  dhcp sin respuesta del servidor')
    }
  } else {
    lines.push(`  inet ${iface.ip}/${iface.prefix}`)
    lines.push(`  gateway ${iface.gateway}`)
    lines.push(`  dns ${iface.dns ?? '(no configurado)'}`)
  }
  if (iface.ntp !== undefined) lines.push(`  ntp ${iface.ntp || '(no configurado)'}`)
  if (iface.wifiSsid !== undefined) {
    const security = iface.wifiSecurity ?? 'abierta'
    const channel = iface.wifiChannel !== undefined ? `canal ${iface.wifiChannel}` : 'canal auto'
    const power = `${iface.wifiPower ?? 'alta'} (${wifiPowerRangeM(iface.wifiPower)} m)`
    lines.push(`  wifi ${iface.wifiSsid || '(sin asociar)'} · seguridad ${security} · ${channel} · potencia ${power}`)
  }
  return { command: `$ ip a`, text: lines.join('\n') }
}

function hostRoutes(state: NetworkState, node: MissionNode): DiagnosticOutput {
  if (!isHostNode(node)) return { command: '$ ip route', text: '' }
  const iface = node.interfaces[0]
  const lines = ['$ ip route', '']
  const unit = hostUnit(state, node.id)
  if (!unit || unit.ip === '0.0.0.0') {
    lines.push('(sin ruta: la interfaz no tiene dirección IP)')
    return { command: '$ ip route', text: lines.join('\n') }
  }
  const net = parseIp(unit.ip)
  if (net.ok) {
    const info = net.info
    lines.push(`${info.network}/${info.prefix} dev ${iface.name} proto kernel scope link`)
  }
  lines.push(`default via ${unit.gateway} dev ${iface.name}`)
  return { command: '$ ip route', text: lines.join('\n') }
}

function hostTime(state: NetworkState, node: MissionNode): DiagnosticOutput {
  const lines = ['$ timedatectl', '']
  if (!isHostNode(node)) return { command: '$ timedatectl', text: '' }
  const iface = node.interfaces[0]
  lines.push(`NTP configurado: ${iface.ntp ?? '(no configurado)'}`)
  const ctx = createContext(freshState(state))
  const sync = syncTime(ctx, node.id)
  if (sync.ok) {
    lines.push(`Estado: sincronizado con ${sync.serverIp}`)
  } else {
    lines.push('Estado: reloj sin sincronizar')
    lines.push(`Causa: ${sync.failure?.reasonMessage ?? 'sin respuesta del servidor NTP'}`)
  }
  return { command: '$ timedatectl', text: lines.join('\n') }
}

function hostWeb(state: NetworkState, node: MissionNode): DiagnosticOutput {
  if (!isHostNode(node)) return { command: '$ curl', text: '' }
  const webServers = state.nodes.filter((n) => n.kind === 'server' && n.services?.web !== undefined)
  if (webServers.length === 0) return { command: '$ curl', text: '(sin servidor web en la topología)' }
  let target: string | undefined
  for (const server of webServers) {
    if (server.kind !== 'server') continue
    const ip = server.interfaces[0]?.ip
    if (!ip) continue
    const record = state.nodes
      .filter((n) => n.kind === 'server')
      .flatMap((n) => (n.kind === 'server' ? (n.services?.dns?.records ?? []) : []))
      .find((r) => r.ip === ip)
    if (record) {
      target = record.name
      break
    }
    target = ip
    break
  }
  if (!target) return { command: '$ curl', text: '(sin servidor web en la topología)' }
  const result = fetchWeb(state, node.id, target)
  const lines = [`$ curl http://${target}`, '']
  if (result.ok) {
    lines.push('HTTP/1.1 200 OK')
    lines.push(`Servidor: ${result.serverName} (${result.ip})`)
    lines.push(`Contenido: página de inicio de ${target}.`)
  } else {
    lines.push(`ERROR: ${result.failure?.reasonMessage ?? 'no se pudo cargar la web.'}`)
  }
  return { command: `$ curl http://${target}`, text: lines.join('\n') }
}

function serverServices(node: MissionNode): DiagnosticOutput {
  if (node.kind !== 'server') return { command: '$ systemctl list-units', text: '' }
  const server: ServerNode = node
  const lines = ['$ systemctl list-units', '']
  const dns = server.services?.dns
  lines.push(
    `dns: ${dns ? (dns.enabled ? `activo (${dns.records.length} registro(s))` : 'detenido') : '(no instalado)'}`,
  )
  const web = server.services?.web
  lines.push(`web: ${web ? (web.enabled ? 'activo' : 'detenido') : '(no instalado)'}`)
  const dhcp = server.services?.dhcp
  if (dhcp) {
    lines.push(
      `dhcp: ${dhcp.enabled ? `activo · rango ${dhcp.poolStart}-${dhcp.poolEnd} · puerta ${dhcp.gateway} · DNS ${dhcp.dns}` : 'detenido'}`,
    )
  } else {
    lines.push('dhcp: (no instalado)')
  }
  const ntp = server.services?.ntp
  lines.push(`ntp: ${ntp ? (ntp.enabled ? 'activo' : 'detenido') : '(no instalado)'}`)
  return { command: '$ systemctl list-units', text: lines.join('\n') }
}

function arpTable(state: NetworkState, nodeId: string): { entries: { ip: string; mac: string }[]; interfaceName: string }[] {
  const result: { entries: { ip: string; mac: string }[]; interfaceName: string }[] = []
  for (const [key, table] of Object.entries(state.runtime.arp)) {
    if (!key.startsWith(`${nodeId}:`)) continue
    const entries = Object.entries(table)
      .map(([ip, mac]) => ({ ip, mac }))
      .sort((a, b) => a.ip.localeCompare(b.ip))
    if (entries.length === 0) continue
    const node = getNode(state, nodeId)
    let interfaceName = key
    if (node && isRouterNode(node)) {
      const [, phys, sub] = key.split(':')
      const unit = routerUnits(state, node).find((u) => u.physicalInterfaceId === phys && (u.subinterfaceId ?? '-') === sub)
      interfaceName = unit?.subinterfaceName ?? unit?.physicalInterfaceName ?? phys
    } else if (node && isHostNode(node)) {
      interfaceName = node.interfaces[0]?.name ?? 'eth0'
    }
    result.push({ entries, interfaceName })
  }
  return result
}

function hostArp(state: NetworkState, nodeId: string): DiagnosticOutput {
  const lines = ['$ arp -a', '']
  const tables = arpTable(state, nodeId)
  if (tables.length === 0) {
    lines.push('(caché ARP vacía)')
  } else {
    for (const table of tables) {
      for (const entry of table.entries) {
        lines.push(`${pad(entry.ip, 16)}${entry.mac}`)
      }
    }
  }
  return { command: '$ arp -a', text: lines.join('\n') }
}

function switchVlans(node: MissionNode): DiagnosticOutput {
  if (!isSwitchNode(node)) return { command: '$ show vlan brief', text: '' }
  const sw: SwitchNode = node
  const lines = ['$ show vlan brief', '']
  for (const vlan of [...sw.vlans].sort((a, b) => a.id - b.id)) {
    const ports = sw.ports.filter((p) => p.mode === 'access' && p.accessVlan === vlan.id)
    lines.push(`VLAN ${pad(String(vlan.id), 5)}${vlan.name}`)
    lines.push(`  ${ports.length > 0 ? ports.map((p) => p.name).join(', ') : '(sin puertos de acceso)'}`)
  }
  const orphan = sw.ports.filter((p) => p.mode === 'access' && p.accessVlan !== null && !sw.vlans.some((v) => v.id === p.accessVlan))
  if (orphan.length > 0) {
    lines.push('')
    for (const port of orphan) {
      lines.push(`! ${port.name} está asignado a VLAN ${port.accessVlan}, que no existe en el switch.`)
    }
  }
  const trunks = sw.ports.filter((p) => p.mode === 'trunk')
  if (trunks.length > 0) {
    lines.push('')
    lines.push('TRUNK:')
    for (const port of trunks) {
      lines.push(
        `  ${pad(port.name, 7)}native VLAN ${port.nativeVlan ?? 1}, VLANs permitidas: ${port.allowedVlans.length > 0 ? port.allowedVlans.join(', ') : '(ninguna)'}`,
      )
    }
  }
  return { command: '$ show vlan brief', text: lines.join('\n') }
}

function switchPorts(node: MissionNode): DiagnosticOutput {
  if (!isSwitchNode(node)) return { command: '$ show interfaces status', text: '' }
  const lines = ['$ show interfaces status', '']
  lines.push(`${pad('Port', 8)}${pad('Mode', 8)}${pad('VLAN', 16)}${pad('Channel', 10)}Status`)
  for (const port of node.ports) {
    const vlanText = port.mode === 'trunk' ? (port.allowedVlans.length > 0 ? port.allowedVlans.join(',') : '(ninguna)') : String(port.accessVlan ?? '-')
    const channelText = port.channelGroup !== undefined ? `Po${port.channelGroup}` : '-'
    const status = port.adminUp ? (port.stpBlocked ? 'up (STP blocking)' : 'up') : 'administratively down'
    lines.push(`${pad(port.name, 8)}${pad(port.mode, 8)}${pad(vlanText, 16)}${pad(channelText, 10)}${status}`)
  }
  return { command: '$ show interfaces status', text: lines.join('\n') }
}

function switchEtherChannel(state: NetworkState, node: MissionNode): DiagnosticOutput {
  const lines = ['$ show etherchannel summary', '']
  if (!isSwitchNode(node)) return { command: '$ show etherchannel summary', text: '' }
  const groups = switchEtherChannelGroups(state, node.id)
  if (groups.length === 0) {
    lines.push('(sin grupos EtherChannel)')
  } else {
    for (const group of groups) {
      lines.push(`Po${group.group} (L2)  ${group.status === 'up' ? 'up' : 'suspended'}`)
      lines.push(`  miembros: ${group.members.join(', ')}`)
      if (group.status === 'suspended') {
        lines.push('  ! configuración incompatible con el otro extremo: el port-channel no reenvía tráfico')
      }
    }
  }
  return { command: '$ show etherchannel summary', text: lines.join('\n') }
}

function switchStack(state: NetworkState, node: MissionNode): DiagnosticOutput {
  const lines = ['$ show stack', '']
  if (!isSwitchNode(node)) return { command: '$ show stack', text: '' }
  const sw = node
  if (!sw.stack) {
    lines.push('Stacking: no configurado (modo autónomo)')
  } else {
    lines.push(`Stacking: ${sw.stack.enabled ? 'activado' : 'desactivado (modo autónomo)'} · miembro ${sw.stack.member}`)
  }
  const stackLinks = state.links.filter((l) => l.stack && (l.a.nodeId === sw.id || l.b.nodeId === sw.id))
  if (stackLinks.length === 0) {
    lines.push('(sin enlaces de stack)')
  } else {
    for (const link of stackLinks) {
      const local = link.a.nodeId === sw.id ? link.a : link.b
      const remote = link.a.nodeId === sw.id ? link.b : link.a
      const peer = getNode(state, remote.nodeId)
      const peerName = peer?.name ?? remote.nodeId
      const active = peer !== undefined && isSwitchNode(peer) && sw.stack?.enabled === true && peer.stack?.enabled === true
      lines.push(`  ${local.interfaceId} → ${peerName}: ${active ? 'activo' : 'inactivo (stacking desactivado en algún extremo)'}`)
    }
  }
  return { command: '$ show stack', text: lines.join('\n') }
}

function switchWireless(state: NetworkState, node: MissionNode): DiagnosticOutput {
  const lines = ['$ show dot11', '']
  if (!isSwitchNode(node)) return { command: '$ show dot11', text: '' }
  const wirelessLinks = state.links.filter((l) => l.wireless && (l.a.nodeId === node.id || l.b.nodeId === node.id))
  if (wirelessLinks.length === 0) {
    lines.push('(sin enlaces inalámbricos)')
  } else {
    for (const link of wirelessLinks) {
      const w = link.wireless
      if (!w) continue
      const local = link.a.nodeId === node.id ? link.a : link.b
      lines.push(
        `SSID ${w.ssid} · puerto ${local.interfaceId} · seguridad ${w.security ?? 'abierta'} · canal ${w.channel ?? 'auto'}`,
      )
      if (w.distanceM !== undefined) {
        lines.push(`  distancia al cliente: ${w.distanceM} m`)
      }
      const interfering = wifiInterferingChannels(link)
      if (interfering.length > 0) {
        lines.push(
          `  ! interferencia: red vecina en canal ${interfering.join(', ')} (se solapa con el canal ${w.channel})`,
        )
      }
    }
  }
  return { command: '$ show dot11', text: lines.join('\n') }
}

function switchMacTable(state: NetworkState, node: MissionNode): DiagnosticOutput {
  if (!isSwitchNode(node)) return { command: '$ show mac address-table', text: '' }
  const table = state.runtime.macTables[node.id] ?? {}
  const rows = Object.entries(table)
    .map(([key, port]) => {
      const [vlan, mac] = key.split('|')
      return { vlan: Number(vlan), mac, port }
    })
    .sort((a, b) => a.vlan - b.vlan || a.mac.localeCompare(b.mac))
  const lines = ['$ show mac address-table', '']
  if (rows.length === 0) {
    lines.push('(tabla de conmutación vacía)')
  } else {
    lines.push(`${pad('VLAN', 6)}${pad('MAC', 20)}PORT`)
    for (const row of rows) {
      lines.push(`${pad(String(row.vlan), 6)}${pad(row.mac, 20)}${row.port}`)
    }
  }
  return { command: '$ show mac address-table', text: lines.join('\n') }
}

function routerInterfaces(node: MissionNode): DiagnosticOutput {
  if (!isRouterNode(node)) return { command: '$ show ip interface brief', text: '' }
  const lines = ['$ show ip interface brief', '']
  lines.push(`${pad('Interface', 12)}${pad('IP address', 20)}Status`)
  for (const iface of node.interfaces) {
    if (iface.subinterfaces.length > 0) {
      lines.push(`${pad(iface.name, 12)}${pad('unassigned (L2)', 20)}${iface.adminUp ? 'up' : 'administratively down'}`)
      for (const sub of iface.subinterfaces) {
        lines.push(`${pad(sub.name, 12)}${pad(`${sub.ip}/${sub.prefix}`, 20)}${iface.adminUp && sub.adminUp ? 'up' : 'administratively down'}`)
      }
    } else {
      const ipText = iface.ip !== null && iface.prefix !== null ? `${iface.ip}/${iface.prefix}` : 'unassigned'
      lines.push(`${pad(iface.name, 12)}${pad(ipText, 20)}${iface.adminUp ? 'up' : 'administratively down'}`)
    }
    if (iface.hsrp) {
      lines.push(
        iface.hsrp.enabled
          ? `  HSRP ${iface.name}: IP virtual ${iface.hsrp.virtualIp} (prioridad ${iface.hsrp.priority})`
          : `  HSRP ${iface.name}: desactivado`,
      )
    }
  }
  return { command: '$ show ip interface brief', text: lines.join('\n') }
}

function routerRoutes(state: NetworkState, node: MissionNode): DiagnosticOutput {
  if (!isRouterNode(node)) return { command: '$ show ip route', text: '' }
  const lines = ['$ show ip route', '']
  const routes = listRoutes(state, node as RouterNode)
  if (routes.length === 0) {
    lines.push('(tabla de rutas vacía)')
  } else {
    for (const route of routes) {
      if (route.kind === 'connected') {
        lines.push(`C   ${pad(`${route.network}/${route.prefix}`, 20)}is directly connected, ${route.egressName}`)
      } else if (route.kind === 'ospf') {
        lines.push(`O   ${pad(`${route.network}/${route.prefix}`, 20)}[110/2] via ${route.nextHop}`)
      } else if (route.kind === 'default') {
        lines.push(`S*  ${pad('0.0.0.0/0', 20)}${route.reachable ? '' : '[no alcanzable] '}via ${route.nextHop}`)
      } else {
        lines.push(`S   ${pad(`${route.network}/${route.prefix}`, 20)}${route.reachable ? '' : '[no alcanzable] '}via ${route.nextHop}`)
      }
    }
  }
  return { command: '$ show ip route', text: lines.join('\n') }
}

function routerOspf(state: NetworkState, router: RouterNode): DiagnosticOutput {
  const lines = ['$ show ip ospf neighbor', '']
  if (!router.ospf) {
    lines.push('OSPF no configurado.')
    return { command: '$ show ip ospf neighbor', text: lines.join('\n') }
  }
  lines.push(`OSPF: ${router.ospf.enabled ? 'activado' : 'desactivado'} · área ${router.ospf.area}`)
  const neighbors = ospfNeighbors(state, router)
  if (neighbors.length === 0) {
    lines.push('(sin vecinos en subredes compartidas)')
  } else {
    lines.push(`${pad('Neighbor', 16)}${pad('IP', 18)}${pad('Area', 8)}State`)
    for (const n of neighbors) {
      lines.push(`${pad(n.name, 16)}${pad(n.ip, 18)}${pad(String(n.area), 8)}${n.state}`)
    }
  }
  return { command: '$ show ip ospf neighbor', text: lines.join('\n') }
}

function routerAcl(router: RouterNode): DiagnosticOutput {
  const lines = ['$ show access-lists', '']
  let count = 0
  for (const iface of router.interfaces) {
    const rules = iface.aclIn ?? []
    if (rules.length === 0) continue
    count += rules.length
    lines.push(`${iface.name} inbound:`)
    rules.forEach((rule, index) => {
      lines.push(`  ${10 + index * 10} ${rule.action} ${rule.protocol} ${rule.source} ${rule.destination}`)
    })
  }
  if (count === 0) lines.push('Sin ACL configuradas.')
  return { command: '$ show access-lists', text: lines.join('\n') }
}

function routerArp(state: NetworkState, node: MissionNode): DiagnosticOutput {
  const lines = ['$ show arp', '']
  lines.push(`${pad('Interface', 12)}${pad('IP address', 18)}MAC address`)
  const tables = arpTable(state, node.id)
  if (tables.length === 0) {
    lines.push('(tabla ARP vacía)')
  } else {
    for (const table of tables) {
      for (const entry of table.entries) {
        lines.push(`${pad(table.interfaceName, 12)}${pad(entry.ip, 18)}${entry.mac}`)
      }
    }
  }
  return { command: '$ show arp', text: lines.join('\n') }
}

/** Ejecuta un diagnóstico de solo lectura sobre un dispositivo. */
export function runDiagnostic(state: NetworkState, nodeId: string, diagnosticId: string): DiagnosticOutput {
  const node = getNode(state, nodeId)
  if (!node) return { command: '', text: `Dispositivo desconocido: ${nodeId}` }
  if (isHostNode(node)) {
    if (diagnosticId === 'ipconfig') return hostIpConfig(state, node)
    if (diagnosticId === 'routes') return hostRoutes(state, node)
    if (diagnosticId === 'arp') return hostArp(state, nodeId)
    if (diagnosticId === 'time') return hostTime(state, node)
    if (diagnosticId === 'services') return serverServices(node)
    if (diagnosticId === 'web') return hostWeb(state, node)
  }
  if (isSwitchNode(node)) {
    if (diagnosticId === 'vlans') return switchVlans(node)
    if (diagnosticId === 'ports') return switchPorts(node)
    if (diagnosticId === 'mac') return switchMacTable(state, node)
    if (diagnosticId === 'etherchannel') return switchEtherChannel(state, node)
    if (diagnosticId === 'stack') return switchStack(state, node)
    if (diagnosticId === 'wireless') return switchWireless(state, node)
  }
  if (isRouterNode(node)) {
    if (diagnosticId === 'ipconfig') return routerInterfaces(node)
    if (diagnosticId === 'routes') return routerRoutes(state, node)
    if (diagnosticId === 'arp') return routerArp(state, node)
    if (diagnosticId === 'ospf') return routerOspf(state, node)
    if (diagnosticId === 'acl') return routerAcl(node)
  }
  return { command: '', text: `Diagnóstico no disponible: ${diagnosticId}` }
}

/** Formatea el resultado de un ping del motor como salida de consola educativa. */
export function formatPingOutput(target: string, result: SimulationResult): DiagnosticOutput {
  const lines = [`$ ping ${target}`, '']
  for (const event of result.events) {
    const prefix =
      event.severity === 'error' ? 'ERROR' : event.severity === 'success' ? 'OK   ' : event.severity === 'warning' ? 'AVISO' : '··   '
    lines.push(`${prefix} ${event.message}`)
  }
  lines.push('')
  lines.push(
    result.success
      ? '1 packets transmitted, 1 packets received, 0% packet loss'
      : '1 packets transmitted, 0 packets received, 100% packet loss',
  )
  return { command: `$ ping ${target}`, text: lines.join('\n') }
}

export function hostInterfaceId(state: NetworkState, nodeId: string): string | undefined {
  return hostUnit(state, nodeId)?.physicalInterfaceId
}

export function routerUnitKeys(state: NetworkState, router: RouterNode): string[] {
  return routerUnits(state, router).map((u) => unitKey(u))
}
