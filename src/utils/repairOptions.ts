import { isHostNode, isRouterNode, isSwitchNode, type MissionNode, type WifiPower, type WifiSecurity } from '@/schemas/mission-types'
import type { NetworkState } from '@/engine/core/types'
import { allL3Units, getNode } from '@/engine/core/state'
import { intToIpv4, ipv4ToInt, isValidIpv4, subnetInfo } from '@/engine/addressing/ipv4'
import { sortIps } from '@/engine/addressing/ipv4-extra'
import {
  addressCandidates,
  dnsCandidates,
  gatewayCandidates,
  hsrpVirtualCandidates,
  maskCandidates,
  ntpCandidates,
  staticRouteCandidates,
  switchVlans,
  WIFI_POWER_OPTIONS,
  WIFI_SECURITY_OPTIONS,
  wifiCandidates,
  wifiChannelCandidates,
} from '@/engine/diagnostics/candidates'
import { WIFI_POWER_RANGE_M } from '@/engine/ethernet/l2'
import type { SheetConfig } from '@/components/actions/repair-types'

export interface RepairOption {
  key: string
  label: string
  hint?: string
  sheet: SheetConfig
}

function routerIpCandidates(state: NetworkState, nodeId: string, ifaceId: string): string[] {
  const node = state.nodes.find((n) => n.id === nodeId)
  if (!node || !isRouterNode(node)) return []
  const iface = node.interfaces.find((i) => i.id === ifaceId)
  if (!iface || iface.ip === null || iface.prefix === null) return []
  const values = new Set<string>()
  values.add(iface.ip)
  const info = subnetInfo(iface.ip, iface.prefix)
  values.add(info.network)
  values.add(info.broadcast)
  const net = ipv4ToInt(info.network)
  if (info.prefix <= 30) {
    values.add(info.firstHost)
    values.add(info.lastHost)
    if (info.total >= 16) values.add(intToIpv4(net + 254))
  }
  for (const unit of allL3Units(state)) {
    if (unit.nodeId !== nodeId) values.add(unit.ip)
  }
  for (const other of node.interfaces) {
    if (other.ip !== null && other.id !== ifaceId) values.add(other.ip)
  }
  return sortIps([...values].filter((ip) => isValidIpv4(ip)))
}

/**
 * Genera las acciones de reparación disponibles para el dispositivo seleccionado.
 * Todas las opciones se presentan mediante selectores táctiles (sin campo de texto).
 */
export function buildRepairOptions(state: NetworkState, node: MissionNode, switchPortId: string | null): RepairOption[] {
  const linkOptions: RepairOption[] = []
  for (const link of state.links) {
    if (!link.down) continue
    if (link.a.nodeId !== node.id && link.b.nodeId !== node.id) continue
    const otherId = link.a.nodeId === node.id ? link.b.nodeId : link.a.nodeId
    const otherName = getNode(state, otherId)?.name ?? otherId
    linkOptions.push({
      key: `link-${link.id}`,
      label: `Revisar cable hacia ${otherName}`,
      hint: 'Enlace caído',
      sheet: {
        kind: 'confirm',
        title: 'Revisar cableado',
        message: `Se revisará y reconectará el cable entre ${node.name} y ${otherName}.`,
        make: () => ({ type: 'setLink', linkId: link.id, up: true }),
      },
    })
  }

  if (isHostNode(node)) {
    const iface = node.interfaces[0]
    const options: RepairOption[] = []
    if (!iface.dhcp) {
      // Los clientes DHCP reciben IP, máscara, puerta de enlace y DNS del servidor.
      options.push(
        {
          key: 'ip',
          label: 'Cambiar dirección IP',
          hint: `Actual: ${iface.ip}`,
          sheet: {
            kind: 'ip',
            title: 'Dirección IP',
            subtitle: `${node.name} · ${iface.name}`,
            current: iface.ip,
            candidates: addressCandidates(state, node.id, iface.id),
            make: (value) => ({ type: 'setIp', nodeId: node.id, interfaceId: iface.id, ip: value }),
          },
        },
        {
          key: 'prefix',
          label: 'Cambiar máscara de subred',
          hint: `Actual: /${iface.prefix}`,
          sheet: {
            kind: 'prefix',
            title: 'Máscara de subred',
            subtitle: `${node.name} · ${iface.name}`,
            current: iface.prefix,
            candidates: maskCandidates(iface.prefix),
            make: (value) => ({ type: 'setPrefix', nodeId: node.id, interfaceId: iface.id, prefix: value }),
          },
        },
        {
          key: 'gateway',
          label: 'Cambiar puerta de enlace',
          hint: `Actual: ${iface.gateway}`,
          sheet: {
            kind: 'ip',
            title: 'Puerta de enlace',
            subtitle: `${node.name} · ${iface.name}`,
            current: iface.gateway,
            candidates: gatewayCandidates(state, node.id),
            make: (value) => ({ type: 'setGateway', nodeId: node.id, interfaceId: iface.id, gateway: value }),
          },
        },
        {
          key: 'dns',
          label: 'Cambiar servidor DNS',
          hint: `Actual: ${iface.dns ?? 'sin configurar'}`,
          sheet: {
            kind: 'ip',
            title: 'Servidor DNS',
            subtitle: `${node.name} · ${iface.name}`,
            current: iface.dns ?? '',
            candidates: dnsCandidates(state, node.id),
            make: (value) => ({ type: 'setDns', nodeId: node.id, interfaceId: iface.id, dns: value }),
          },
        },
      )
    }
    options.push({
      key: 'admin',
      label: `${iface.adminUp ? 'Desactivar' : 'Activar'} interfaz ${iface.name}`,
      sheet: {
        kind: 'confirm',
        title: `${iface.adminUp ? 'Desactivar' : 'Activar'} interfaz ${iface.name}`,
        message: `La interfaz ${iface.name} de ${node.name} quedará ${iface.adminUp ? 'desactivada administrativamente' : 'activa'}.`,
        danger: iface.adminUp,
        make: () => ({ type: 'setAdmin', nodeId: node.id, interfaceId: iface.id, up: !iface.adminUp }),
      },
    })
    if (iface.wifiSsid !== undefined) {
      const current = iface.wifiSsid
      const candidates = [...new Set([current, ...wifiCandidates(state)].filter(Boolean))]
      options.push({
        key: 'wifi',
        label: 'Cambiar red Wi-Fi',
        hint: `Actual: ${current || 'sin asociar'}`,
        sheet: {
          kind: 'wifi',
          title: 'Red Wi-Fi',
          subtitle: `${node.name} · ${iface.name}`,
          current,
          candidates,
          make: (value) => ({ type: 'setWifi', nodeId: node.id, interfaceId: iface.id, ssid: value }),
        },
      })
    }
    if (iface.wifiSsid !== undefined && iface.wifiSecurity !== undefined) {
      const current = iface.wifiSecurity
      options.push({
        key: 'wifi-security',
        label: 'Cambiar seguridad Wi-Fi',
        hint: `Actual: ${current}`,
        sheet: {
          kind: 'option',
          title: 'Seguridad Wi-Fi',
          subtitle: `${node.name} · ${iface.name}`,
          prompt: 'Selecciona el tipo de seguridad:',
          current,
          candidates: WIFI_SECURITY_OPTIONS.map((value) => ({ value, label: value })),
          make: (value) => ({
            type: 'setWifiSecurity',
            nodeId: node.id,
            interfaceId: iface.id,
            security: value as WifiSecurity,
          }),
        },
      })
    }
    if (iface.wifiSsid !== undefined && iface.wifiChannel !== undefined) {
      const current = String(iface.wifiChannel)
      options.push({
        key: 'wifi-channel',
        label: 'Cambiar canal Wi-Fi',
        hint: `Actual: canal ${current}`,
        sheet: {
          kind: 'option',
          title: 'Canal Wi-Fi',
          subtitle: `${node.name} · ${iface.name}`,
          prompt: 'Selecciona el canal (2,4 GHz):',
          current,
          candidates: wifiChannelCandidates(state).map((channel) => ({
            value: String(channel),
            label: `Canal ${channel}`,
          })),
          make: (value) => ({
            type: 'setWifiChannel',
            nodeId: node.id,
            interfaceId: iface.id,
            channel: Number(value),
          }),
        },
      })
    }
    if (iface.wifiSsid !== undefined) {
      const current = iface.wifiPower ?? 'alta'
      options.push({
        key: 'wifi-power',
        label: 'Cambiar potencia Wi-Fi',
        hint: `Actual: ${current} (${WIFI_POWER_RANGE_M[current]} m)`,
        sheet: {
          kind: 'option',
          title: 'Potencia Wi-Fi',
          subtitle: `${node.name} · ${iface.name}`,
          prompt: 'Selecciona la potencia de transmisión (alcance):',
          current,
          candidates: WIFI_POWER_OPTIONS.map((power) => ({
            value: power,
            label: `${power.charAt(0).toUpperCase()}${power.slice(1)} (${WIFI_POWER_RANGE_M[power]} m)`,
          })),
          make: (value) => ({
            type: 'setWifiPower',
            nodeId: node.id,
            interfaceId: iface.id,
            power: value as WifiPower,
          }),
        },
      })
    }
    if (iface.ntp !== undefined) {
      const current = iface.ntp
      options.push({
        key: 'ntp',
        label: 'Cambiar servidor NTP',
        hint: `Actual: ${current || 'sin configurar'}`,
        sheet: {
          kind: 'ip',
          title: 'Servidor NTP',
          subtitle: `${node.name} · ${iface.name}`,
          current,
          candidates: ntpCandidates(state, node.id),
          make: (value) => ({ type: 'setNtp', nodeId: node.id, interfaceId: iface.id, ntp: value }),
        },
      })
    }
    if (node.kind === 'server') {
      const dhcp = node.services?.dhcp
      if (dhcp) {
        options.push({
          key: 'svc-dhcp',
          label: `${dhcp.enabled ? 'Detener' : 'Activar'} servicio DHCP`,
          hint: dhcp.enabled ? `Activo · rango ${dhcp.poolStart}-${dhcp.poolEnd}` : 'Estado: detenido',
          sheet: {
            kind: 'confirm',
            title: `${dhcp.enabled ? 'Detener' : 'Activar'} servicio DHCP`,
            message: `El servicio DHCP de ${node.name} quedará ${dhcp.enabled ? 'detenido' : 'activo'}.`,
            danger: dhcp.enabled,
            make: () => ({ type: 'setService', nodeId: node.id, service: 'dhcp', enabled: !dhcp.enabled }),
          },
        })
      }
      const ntp = node.services?.ntp
      if (ntp) {
        options.push({
          key: 'svc-ntp',
          label: `${ntp.enabled ? 'Detener' : 'Activar'} servicio NTP`,
          hint: ntp.enabled ? 'Estado: activo' : 'Estado: detenido',
          sheet: {
            kind: 'confirm',
            title: `${ntp.enabled ? 'Detener' : 'Activar'} servicio NTP`,
            message: `El servicio NTP de ${node.name} quedará ${ntp.enabled ? 'detenido' : 'activo'}.`,
            danger: ntp.enabled,
            make: () => ({ type: 'setService', nodeId: node.id, service: 'ntp', enabled: !ntp.enabled }),
          },
        })
      }
      const web = node.services?.web
      if (web) {
        options.push({
          key: 'svc-web',
          label: `${web.enabled ? 'Detener' : 'Activar'} servicio web`,
          hint: web.enabled ? 'Estado: activo' : 'Estado: detenido',
          sheet: {
            kind: 'confirm',
            title: `${web.enabled ? 'Detener' : 'Activar'} servicio web`,
            message: `El servicio web de ${node.name} quedará ${web.enabled ? 'detenido' : 'activo'}.`,
            danger: web.enabled,
            make: () => ({ type: 'setService', nodeId: node.id, service: 'web', enabled: !web.enabled }),
          },
        })
      }
    }
    return [...linkOptions, ...options]
  }

  if (isSwitchNode(node)) {
    const port = node.ports.find((p) => p.id === switchPortId) ?? node.ports[0]
    const vlans = switchVlans(node)
    const options: RepairOption[] = [
      {
        key: 'vlan',
        label: `Asignar VLAN de acceso`,
        hint: port.mode === 'access' ? `Actual: VLAN ${port.accessVlan ?? '-'}` : 'El puerto está en modo trunk',
        sheet: {
          kind: 'vlan',
          title: `VLAN de acceso · ${port.name}`,
          subtitle: node.name,
          current: port.mode === 'access' ? port.accessVlan : null,
          candidates: vlans,
          make: (value) => ({ type: 'setAccessVlan', nodeId: node.id, interfaceId: port.id, vlan: value }),
        },
      },
      {
        key: 'mode',
        label: port.mode === 'access' ? 'Cambiar puerto a modo trunk' : 'Cambiar puerto a modo acceso',
        hint: `Actual: ${port.mode === 'access' ? 'access' : 'trunk'}`,
        sheet: {
          kind: 'confirm',
          title: 'Cambiar modo del puerto',
          message: `${port.name} pasará a modo ${port.mode === 'access' ? 'trunk' : 'acceso'}.`,
          make: () => ({
            type: 'setPortMode',
            nodeId: node.id,
            interfaceId: port.id,
            mode: port.mode === 'access' ? 'trunk' : 'access',
          }),
        },
      },
    ]
    if (port.mode === 'trunk') {
      options.push({
        key: 'allowed',
        label: 'Editar VLANs permitidas en el trunk',
        hint: `Actual: ${port.allowedVlans.join(', ') || 'ninguna'}`,
        sheet: {
          kind: 'allowed',
          title: `VLANs permitidas · ${port.name}`,
          subtitle: node.name,
          current: port.allowedVlans,
          candidates: vlans,
          make: (values) => ({ type: 'setTrunkAllowed', nodeId: node.id, interfaceId: port.id, allowedVlans: values }),
        },
      })
      const nativeCurrent = String(port.nativeVlan ?? 1)
      options.push({
        key: 'native-vlan',
        label: 'Cambiar VLAN nativa del trunk',
        hint: `Actual: VLAN ${nativeCurrent}`,
        sheet: {
          kind: 'option',
          title: `VLAN nativa · ${port.name}`,
          subtitle: node.name,
          prompt: 'Selecciona la VLAN nativa del trunk (igual en los dos extremos):',
          current: nativeCurrent,
          candidates: vlans.map((vlan) => ({ value: String(vlan.id), label: `VLAN ${vlan.id}${vlan.name ? ` · ${vlan.name}` : ''}` })),
          make: (value) => ({ type: 'setNativeVlan', nodeId: node.id, interfaceId: port.id, nativeVlan: Number(value) }),
        },
      })
    }
    if (port.stpBlocked) {
      options.push({
        key: 'stp',
        label: `Desbloquear puerto ${port.name} (STP)`,
        hint: 'Estado STP: blocking',
        sheet: {
          kind: 'confirm',
          title: 'Desbloquear puerto (STP)',
          message: `El puerto ${port.name} de ${node.name} pasará a estado forwarding y podrá reenviar tráfico.`,
          make: () => ({ type: 'setStp', nodeId: node.id, interfaceId: port.id, blocked: false }),
        },
      })
    }
    const channelCurrent = port.channelGroup === undefined ? '0' : String(port.channelGroup)
    options.push({
      key: 'etherchannel',
      label:
        port.channelGroup === undefined
          ? 'Asignar puerto a EtherChannel'
          : `Cambiar grupo EtherChannel (Po${port.channelGroup})`,
      hint: port.channelGroup === undefined ? 'Actual: sin EtherChannel' : `Actual: grupo ${port.channelGroup}`,
      sheet: {
        kind: 'option',
        title: `EtherChannel · ${port.name}`,
        subtitle: node.name,
        prompt: 'Selecciona el grupo EtherChannel (el mismo en los dos extremos):',
        current: channelCurrent,
        candidates: [
          { value: '1', label: 'Grupo 1 (Po1)' },
          { value: '2', label: 'Grupo 2 (Po2)' },
          { value: '3', label: 'Grupo 3 (Po3)' },
          { value: '0', label: 'Sin EtherChannel' },
        ],
        make: (value) => ({
          type: 'setEtherChannel',
          nodeId: node.id,
          interfaceId: port.id,
          group: value === '0' ? null : Number(value),
        }),
      },
    })
    const apLink = state.links.find(
      (l) =>
        l.wireless &&
        ((l.a.nodeId === node.id && l.a.interfaceId === port.id) || (l.b.nodeId === node.id && l.b.interfaceId === port.id)),
    )
    if (apLink?.wireless) {
      const apChannel = apLink.wireless.channel
      options.push({
        key: 'ap-channel',
        label: 'Cambiar canal del punto de acceso',
        hint: `Actual: ${apChannel !== undefined ? `canal ${apChannel}` : 'canal auto'}`,
        sheet: {
          kind: 'option',
          title: `Punto de acceso · ${port.name}`,
          subtitle: `${node.name} · Wi-Fi ${apLink.wireless.ssid}`,
          prompt: 'Selecciona el canal del punto de acceso (2,4 GHz):',
          current: apChannel !== undefined ? String(apChannel) : '',
          candidates: wifiChannelCandidates(state).map((channel) => ({
            value: String(channel),
            label: `Canal ${channel}`,
          })),
          make: (value) => ({
            type: 'setApChannel',
            nodeId: node.id,
            interfaceId: port.id,
            channel: Number(value),
          }),
        },
      })
    }
    if (node.stack) {
      const enabled = node.stack.enabled
      options.push({
        key: 'stack',
        label: enabled ? 'Desactivar stacking (modo autónomo)' : `Activar stacking (miembro ${node.stack.member})`,
        hint: enabled ? `Stacking activado · miembro ${node.stack.member}` : 'Stacking desactivado',
        sheet: {
          kind: 'confirm',
          title: enabled ? 'Desactivar stacking' : 'Activar stacking',
          message: `El stacking de ${node.name} quedará ${enabled ? 'desactivado (modo autónomo)' : `activado como miembro ${node.stack.member}`}.`,
          danger: enabled,
          make: () => ({ type: 'setStack', nodeId: node.id, enabled: !node.stack?.enabled }),
        },
      })
    }
    return [...linkOptions, ...options]
  }

  if (isRouterNode(node)) {
    const options: RepairOption[] = []
    for (const iface of node.interfaces) {
      if (iface.ip !== null && iface.prefix !== null) {
        options.push({
          key: `ip-${iface.id}`,
          label: `Interfaz ${iface.name}: cambiar dirección IP`,
          hint: `Actual: ${iface.ip}`,
          sheet: {
            kind: 'ip',
            title: `Dirección IP · ${iface.name}`,
            subtitle: node.name,
            current: iface.ip,
            candidates: routerIpCandidates(state, node.id, iface.id),
            make: (value) => ({ type: 'setIp', nodeId: node.id, interfaceId: iface.id, ip: value }),
          },
        })
        options.push({
          key: `prefix-${iface.id}`,
          label: `Interfaz ${iface.name}: cambiar máscara`,
          hint: `Actual: /${iface.prefix}`,
          sheet: {
            kind: 'prefix',
            title: `Máscara · ${iface.name}`,
            subtitle: node.name,
            current: iface.prefix,
            candidates: maskCandidates(iface.prefix),
            make: (value) => ({ type: 'setPrefix', nodeId: node.id, interfaceId: iface.id, prefix: value }),
          },
        })
      }
      if (iface.hsrp) {
        options.push({
          key: `hsrp-${iface.id}`,
          label: `Interfaz ${iface.name}: cambiar IP virtual HSRP`,
          hint: `Virtual actual: ${iface.hsrp.enabled ? iface.hsrp.virtualIp : 'desactivado'}`,
          sheet: {
            kind: 'ip',
            title: `IP virtual HSRP · ${iface.name}`,
            subtitle: node.name,
            current: iface.hsrp.enabled ? iface.hsrp.virtualIp : '',
            candidates: hsrpVirtualCandidates(state, node.id, iface.id),
            make: (value) => ({ type: 'setHsrp', nodeId: node.id, interfaceId: iface.id, virtualIp: value }),
          },
        })
      }
      if (iface.aclIn && iface.aclIn.length > 0) {
        options.push({
          key: `acl-${iface.id}`,
          label: `Quitar ACL entrante de ${iface.name}`,
          hint: `${iface.aclIn.length} regla(s) filtran tráfico`,
          sheet: {
            kind: 'confirm',
            title: 'Quitar ACL entrante',
            message: `Se eliminará la ACL entrante de ${iface.name} en ${node.name}.`,
            danger: true,
            make: () => ({ type: 'setAcl', nodeId: node.id, interfaceId: iface.id, rules: [] }),
          },
        })
      }
      options.push({
        key: `admin-${iface.id}`,
        label: `Interfaz ${iface.name}: ${iface.adminUp ? 'desactivar' : 'activar'}`,
        hint: iface.adminUp ? 'Estado: UP' : 'Estado: administratively down',
        sheet: {
          kind: 'confirm',
          title: `${iface.adminUp ? 'Desactivar' : 'Activar'} interfaz ${iface.name}`,
          message: `La interfaz ${iface.name} de ${node.name} quedará ${iface.adminUp ? 'desactivada administrativamente' : 'activa'}.`,
          danger: iface.adminUp,
          make: () => ({ type: 'setAdmin', nodeId: node.id, interfaceId: iface.id, up: !iface.adminUp }),
        },
      })
      for (const sub of iface.subinterfaces) {
        const subUp = iface.adminUp && sub.adminUp
        options.push({
          key: `admin-${sub.id}`,
          label: `Subinterfaz ${sub.name}: ${subUp ? 'desactivar' : 'activar'}`,
          hint: subUp ? 'Estado: UP' : 'Estado: administratively down',
          sheet: {
            kind: 'confirm',
            title: `${subUp ? 'Desactivar' : 'Activar'} subinterfaz ${sub.name}`,
            message: `La subinterfaz ${sub.name} de ${node.name} quedará ${subUp ? 'desactivada administrativamente' : 'activa'}.`,
            danger: subUp,
            make: () => ({ type: 'setAdmin', nodeId: node.id, interfaceId: sub.id, up: !subUp }),
          },
        })
      }
    }
    for (const route of node.staticRoutes) {
      options.push({
        key: `rm-${route.id}`,
        label: `Eliminar ruta ${route.network}/${route.prefix} vía ${route.nextHop}`,
        sheet: {
          kind: 'confirm',
          title: 'Eliminar ruta estática',
          message: `Se eliminará la ruta ${route.network}/${route.prefix} vía ${route.nextHop} de ${node.name}.`,
          danger: true,
          make: () => ({ type: 'removeStaticRoute', nodeId: node.id, routeId: route.id }),
        },
      })
    }
    const routeCandidates = staticRouteCandidates(state, node.id)
    if (routeCandidates.length > 0) {
      options.push({
        key: 'add-route',
        label: 'Añadir ruta estática',
        sheet: {
          kind: 'route',
          title: 'Nueva ruta estática',
          subtitle: node.name,
          candidates: routeCandidates.map((c) => ({
            label: `${c.network}/${c.prefix} vía ${c.nextHop}`,
            network: c.network,
            prefix: c.prefix,
            nextHop: c.nextHop,
          })),
          make: (route) => ({ type: 'addStaticRoute', nodeId: node.id, network: route.network, prefix: route.prefix, nextHop: route.nextHop }),
        },
      })
    }
    if (node.ospf) {
      const area = node.ospf.area
      options.push({
        key: 'ospf',
        label: `${node.ospf.enabled ? 'Desactivar' : 'Activar'} OSPF en ${node.name}`,
        hint: node.ospf.enabled ? `Activo · área ${area}` : `Inactivo · área ${area}`,
        sheet: {
          kind: 'confirm',
          title: `${node.ospf.enabled ? 'Desactivar' : 'Activar'} OSPF`,
          message: `OSPF quedará ${node.ospf.enabled ? 'desactivado' : `activado en el área ${area}`} en ${node.name}.`,
          danger: node.ospf.enabled,
          make: () => ({ type: 'setOspf', nodeId: node.id, enabled: !node.ospf?.enabled, area }),
        },
      })
      options.push({
        key: 'ospf-area',
        label: `Cambiar área OSPF de ${node.name}`,
        hint: `Actual: área ${area}`,
        sheet: {
          kind: 'option',
          title: `Área OSPF · ${node.name}`,
          subtitle: node.name,
          prompt: 'Selecciona el área OSPF (los vecinos deben estar en la misma área):',
          current: String(area),
          candidates: [
            { value: '0', label: 'Área 0' },
            { value: '1', label: 'Área 1' },
            { value: '2', label: 'Área 2' },
          ],
          make: (value) => ({ type: 'setOspf', nodeId: node.id, enabled: node.ospf?.enabled ?? true, area: Number(value) }),
        },
      })
    }
    if (node.nat) {
      options.push({
        key: 'nat',
        label: `${node.nat.enabled ? 'Desactivar' : 'Activar'} NAT/PAT en ${node.name}`,
        hint: node.nat.enabled
          ? `Activo · interior ${node.nat.insideInterface} → exterior ${node.nat.outsideInterface}`
          : `Inactivo · interior ${node.nat.insideInterface} → exterior ${node.nat.outsideInterface}`,
        sheet: {
          kind: 'confirm',
          title: `${node.nat.enabled ? 'Desactivar' : 'Activar'} NAT/PAT`,
          message: `NAT/PAT quedará ${node.nat.enabled ? 'desactivado' : 'activado'} en ${node.name}.`,
          danger: node.nat.enabled,
          make: () => ({ type: 'setNat', nodeId: node.id, enabled: !node.nat?.enabled }),
        },
      })
    }
    return [...linkOptions, ...options]
  }

  return linkOptions
}
