import { isSwitchNode } from '../../schemas/mission-types'
import type { PcNode, Repair, RouterNode, ServerNode, SwitchNode } from '../../schemas/mission-types'
import { linksFromInterface, getNode, resetRuntime } from './state'
import { wifiPowerRangeM } from '../ethernet/l2'
import type { NetworkState } from './types'

export interface RepairOutcome {
  ok: boolean
  message: string
}

type Hostish = PcNode | ServerNode

function isHostish(node: { kind: string }): node is Hostish {
  return node.kind === 'pc' || node.kind === 'server'
}

/**
 * Aplica una reparación de configuración al estado (mutación controlada).
 * Las reparaciones no simulan conectividad: eso lo hace el motor al comprobar.
 */
export function applyRepair(state: NetworkState, repair: Repair): RepairOutcome {
  if (repair.type === 'setLink') {
    const link = state.links.find((l) => l.id === repair.linkId)
    if (!link) return { ok: false, message: `No existe el enlace ${repair.linkId}.` }
    link.down = !repair.up
    resetRuntime(state)
    const nameA = getNode(state, link.a.nodeId)?.name ?? link.a.nodeId
    const nameB = getNode(state, link.b.nodeId)?.name ?? link.b.nodeId
    return {
      ok: true,
      message: `Cable entre ${nameA} y ${nameB} ${repair.up ? 'reconectado' : 'desconectado'}.`,
    }
  }
  const node = getNode(state, repair.nodeId)
  if (!node) {
    return { ok: false, message: `No existe el dispositivo "${repair.nodeId}".` }
  }
  const outcome = applyInner(state, node, repair)
  if (outcome.ok) {
    resetRuntime(state)
  }
  return outcome
}

function applyInner(
  state: NetworkState,
  node: NonNullable<ReturnType<typeof getNode>>,
  repair: Repair,
): RepairOutcome {
  switch (repair.type) {
    case 'setIp':
    case 'setPrefix':
    case 'setGateway':
    case 'setDns': {
      if (isHostish(node)) {
        const iface = node.interfaces.find((i) => i.id === repair.interfaceId) ?? node.interfaces[0]
        if (!iface) return { ok: false, message: 'El equipo no tiene interfaz.' }
        if (repair.type === 'setIp') {
          iface.ip = repair.ip
          return { ok: true, message: `Dirección IP de ${node.name} (${iface.name}) cambiada a ${repair.ip}.` }
        }
        if (repair.type === 'setPrefix') {
          iface.prefix = repair.prefix
          return { ok: true, message: `Máscara de ${node.name} (${iface.name}) cambiada a /${repair.prefix}.` }
        }
        if (repair.type === 'setGateway') {
          iface.gateway = repair.gateway
          return { ok: true, message: `Puerta de enlace de ${node.name} (${iface.name}) cambiada a ${repair.gateway}.` }
        }
        iface.dns = repair.dns
        return { ok: true, message: `Servidor DNS de ${node.name} (${iface.name}) cambiado a ${repair.dns}.` }
      }
      if (node.kind !== 'router') {
        return { ok: false, message: `${node.name} no permite esta configuración.` }
      }
      const iface = node.interfaces.find((i) => i.id === repair.interfaceId)
      if (!iface || iface.ip === null || iface.prefix === null) {
        return { ok: false, message: `La interfaz ${repair.interfaceId} de ${node.name} no admite direccionamiento directo.` }
      }
      if (repair.type === 'setIp') {
        iface.ip = repair.ip
        return { ok: true, message: `Dirección IP de ${node.name} ${iface.name} cambiada a ${repair.ip}.` }
      }
      if (repair.type === 'setPrefix') {
        iface.prefix = repair.prefix
        return { ok: true, message: `Máscara de ${node.name} ${iface.name} cambiada a /${repair.prefix}.` }
      }
      return { ok: false, message: `${node.name} no admite ${repair.type === 'setGateway' ? 'puerta de enlace' : 'servidor DNS'} en ${iface.name}.` }
    }

    case 'setAdmin': {
      if (isHostish(node)) {
        const iface = node.interfaces.find((i) => i.id === repair.interfaceId) ?? node.interfaces[0]
        if (!iface) return { ok: false, message: 'El equipo no tiene interfaz.' }
        iface.adminUp = repair.up
        return { ok: true, message: `Interfaz ${iface.name} de ${node.name} ${repair.up ? 'activada' : 'desactivada'}.` }
      }
      if (node.kind === 'switch') {
        const port = node.ports.find((p) => p.id === repair.interfaceId)
        if (!port) return { ok: false, message: `No existe el puerto ${repair.interfaceId} en ${node.name}.` }
        port.adminUp = repair.up
        return { ok: true, message: `Puerto ${port.name} de ${node.name} ${repair.up ? 'activado' : 'desactivado'}.` }
      }
      if (node.kind === 'router') {
        for (const iface of node.interfaces) {
          if (iface.id === repair.interfaceId) {
            iface.adminUp = repair.up
            return { ok: true, message: `Interfaz ${iface.name} de ${node.name} ${repair.up ? 'activada' : 'desactivada'}.` }
          }
          const sub = iface.subinterfaces.find((s) => s.id === repair.interfaceId)
          if (sub) {
            sub.adminUp = repair.up
            return { ok: true, message: `Subinterfaz ${sub.name} de ${node.name} ${repair.up ? 'activada' : 'desactivada'}.` }
          }
        }
        return { ok: false, message: `No existe la interfaz ${repair.interfaceId} en ${node.name}.` }
      }
      return { ok: false, message: 'Dispositivo no soportado.' }
    }

    case 'setAccessVlan': {
      if (!isSwitchNode(node)) return { ok: false, message: 'Solo un switch puede asignar VLAN a un puerto.' }
      const port = node.ports.find((p) => p.id === repair.interfaceId)
      if (!port) return { ok: false, message: `No existe el puerto ${repair.interfaceId} en ${node.name}.` }
      if (!node.vlans.some((v) => v.id === repair.vlan)) {
        return { ok: false, message: `La VLAN ${repair.vlan} no existe en ${node.name}.` }
      }
      port.accessVlan = repair.vlan
      port.mode = 'access'
      return { ok: true, message: `Puerto ${port.name} de ${node.name} asignado a VLAN ${repair.vlan} en modo acceso.` }
    }

    case 'setPortMode': {
      if (!isSwitchNode(node)) return { ok: false, message: 'Solo un switch puede cambiar el modo de un puerto.' }
      const port = node.ports.find((p) => p.id === repair.interfaceId)
      if (!port) return { ok: false, message: `No existe el puerto ${repair.interfaceId} en ${node.name}.` }
      if (repair.mode === 'trunk') {
        port.mode = 'trunk'
        if (port.allowedVlans.length === 0) {
          port.allowedVlans = node.vlans.map((v) => v.id).sort((a, b) => a - b)
        }
        port.accessVlan = null
        return { ok: true, message: `Puerto ${port.name} de ${node.name} configurado como trunk.` }
      }
      port.mode = 'access'
      const fallback = node.vlans[0]?.id ?? 1
      if (port.accessVlan === null) port.accessVlan = fallback
      return { ok: true, message: `Puerto ${port.name} de ${node.name} configurado como acceso (VLAN ${port.accessVlan}).` }
    }

    case 'setTrunkAllowed': {
      if (!isSwitchNode(node)) return { ok: false, message: 'Solo un switch puede modificar un trunk.' }
      const port = node.ports.find((p) => p.id === repair.interfaceId)
      if (!port) return { ok: false, message: `No existe el puerto ${repair.interfaceId} en ${node.name}.` }
      if (port.mode !== 'trunk') {
        return { ok: false, message: `El puerto ${port.name} de ${node.name} no está en modo trunk.` }
      }
      const unique = [...new Set(repair.allowedVlans)].sort((a, b) => a - b)
      port.allowedVlans = unique
      return { ok: true, message: `VLANs permitidas en ${port.name} de ${node.name}: ${unique.join(', ') || 'ninguna'}.` }
    }

    case 'setNativeVlan': {
      if (!isSwitchNode(node)) return { ok: false, message: 'Solo un switch puede cambiar la VLAN nativa de un trunk.' }
      const port = node.ports.find((p) => p.id === repair.interfaceId)
      if (!port) return { ok: false, message: `No existe el puerto ${repair.interfaceId} en ${node.name}.` }
      if (port.mode !== 'trunk') {
        return { ok: false, message: `El puerto ${port.name} de ${node.name} no está en modo trunk.` }
      }
      if (!node.vlans.some((v) => v.id === repair.nativeVlan)) {
        return { ok: false, message: `La VLAN ${repair.nativeVlan} no existe en ${node.name}.` }
      }
      port.nativeVlan = repair.nativeVlan
      return {
        ok: true,
        message: `VLAN nativa de ${port.name} de ${node.name} cambiada a VLAN ${repair.nativeVlan}.`,
      }
    }

    case 'addStaticRoute': {
      if (node.kind !== 'router') return { ok: false, message: 'Solo un router puede tener rutas estáticas.' }
      const existing = node.staticRoutes.find(
        (r) => r.network === repair.network && r.prefix === repair.prefix && r.nextHop === repair.nextHop,
      )
      if (existing) return { ok: false, message: 'Esa ruta estática ya existe.' }
      const id = nextRouteId(node)
      node.staticRoutes.push({ id, network: repair.network, prefix: repair.prefix, nextHop: repair.nextHop })
      return { ok: true, message: `Ruta estática añadida en ${node.name}: ${repair.network}/${repair.prefix} vía ${repair.nextHop}.` }
    }

    case 'removeStaticRoute': {
      if (node.kind !== 'router') return { ok: false, message: 'Solo un router puede tener rutas estáticas.' }
      const idx = node.staticRoutes.findIndex((r) => r.id === repair.routeId)
      if (idx < 0) return { ok: false, message: `No existe la ruta ${repair.routeId} en ${node.name}.` }
      const [removed] = node.staticRoutes.splice(idx, 1)
      return { ok: true, message: `Ruta ${removed.network}/${removed.prefix} eliminada de ${node.name}.` }
    }

    case 'setOspf': {
      if (node.kind !== 'router') return { ok: false, message: 'Solo un router puede usar OSPF.' }
      if (!node.ospf) return { ok: false, message: `${node.name} no tiene OSPF configurado.` }
      node.ospf.enabled = repair.enabled
      node.ospf.area = repair.area
      return {
        ok: true,
        message: `OSPF ${repair.enabled ? 'activado' : 'desactivado'} en ${node.name} (área ${repair.area}).`,
      }
    }

    case 'setNat': {
      if (node.kind !== 'router') return { ok: false, message: 'Solo un router puede hacer NAT.' }
      if (!node.nat) return { ok: false, message: `${node.name} no tiene NAT configurado.` }
      node.nat.enabled = repair.enabled
      return {
        ok: true,
        message: `NAT/PAT ${repair.enabled ? 'activado' : 'desactivado'} en ${node.name}.`,
      }
    }

    case 'setAcl': {
      if (node.kind !== 'router') return { ok: false, message: 'Solo un router puede tener ACL.' }
      const iface = node.interfaces.find((i) => i.id === repair.interfaceId)
      if (!iface) return { ok: false, message: `No existe la interfaz ${repair.interfaceId} en ${node.name}.` }
      if (repair.rules.length === 0) {
        delete iface.aclIn
        return { ok: true, message: `ACL entrante eliminada de ${iface.name} en ${node.name}.` }
      }
      iface.aclIn = repair.rules.map((r) => ({ ...r }))
      return { ok: true, message: `ACL entrante actualizada en ${iface.name} de ${node.name}.` }
    }

    case 'setHsrp': {
      if (node.kind !== 'router') return { ok: false, message: 'Solo un router puede usar HSRP.' }
      const iface = node.interfaces.find((i) => i.id === repair.interfaceId)
      if (!iface) return { ok: false, message: `No existe la interfaz ${repair.interfaceId} en ${node.name}.` }
      if (!iface.hsrp) return { ok: false, message: `${node.name} no tiene HSRP configurado en ${iface.name}.` }
      iface.hsrp.virtualIp = repair.virtualIp
      iface.hsrp.enabled = true
      return {
        ok: true,
        message: `IP virtual HSRP de ${node.name} ${iface.name} cambiada a ${repair.virtualIp}.`,
      }
    }

    case 'setWifi': {
      if (!isHostish(node)) return { ok: false, message: 'Solo un equipo cliente puede conectarse a una red Wi-Fi.' }
      const iface = node.interfaces.find((i) => i.id === repair.interfaceId) ?? node.interfaces[0]
      if (!iface) return { ok: false, message: 'El equipo no tiene interfaz.' }
      iface.wifiSsid = repair.ssid
      return {
        ok: true,
        message: `${node.name} (${iface.name}) conectado a la red Wi-Fi «${repair.ssid}».`,
      }
    }

    case 'setStp': {
      if (!isSwitchNode(node)) return { ok: false, message: 'Solo un switch puede cambiar el estado STP de un puerto.' }
      const port = node.ports.find((p) => p.id === repair.interfaceId)
      if (!port) return { ok: false, message: `No existe el puerto ${repair.interfaceId} en ${node.name}.` }
      port.stpBlocked = repair.blocked
      return {
        ok: true,
        message: `Puerto ${port.name} de ${node.name} ${repair.blocked ? 'bloqueado' : 'desbloqueado'} por STP.`,
      }
    }

    case 'setService': {
      if (node.kind !== 'server') return { ok: false, message: 'Solo un servidor puede tener servicios de red.' }
      const services = node.services
      if (repair.service === 'dhcp') {
        if (!services?.dhcp) return { ok: false, message: `${node.name} no tiene servicio DHCP configurado.` }
        services.dhcp.enabled = repair.enabled
        return {
          ok: true,
          message: `Servicio DHCP ${repair.enabled ? 'activado' : 'detenido'} en ${node.name}.`,
        }
      }
      if (repair.service === 'web') {
        if (!services?.web) return { ok: false, message: `${node.name} no tiene servicio web configurado.` }
        services.web.enabled = repair.enabled
        return {
          ok: true,
          message: `Servicio web ${repair.enabled ? 'activado' : 'detenido'} en ${node.name}.`,
        }
      }
      if (!services?.ntp) return { ok: false, message: `${node.name} no tiene servicio NTP configurado.` }
      services.ntp.enabled = repair.enabled
      return {
        ok: true,
        message: `Servicio NTP ${repair.enabled ? 'activado' : 'detenido'} en ${node.name}.`,
      }
    }

    case 'setNtp': {
      if (!isHostish(node)) return { ok: false, message: 'Solo un equipo cliente puede configurar un servidor NTP.' }
      const iface = node.interfaces.find((i) => i.id === repair.interfaceId) ?? node.interfaces[0]
      if (!iface) return { ok: false, message: 'El equipo no tiene interfaz.' }
      iface.ntp = repair.ntp
      return { ok: true, message: `Servidor NTP de ${node.name} (${iface.name}) cambiado a ${repair.ntp}.` }
    }

    case 'setWifiSecurity': {
      if (!isHostish(node)) return { ok: false, message: 'Solo un equipo cliente puede cambiar la seguridad Wi-Fi.' }
      const iface = node.interfaces.find((i) => i.id === repair.interfaceId) ?? node.interfaces[0]
      if (!iface) return { ok: false, message: 'El equipo no tiene interfaz.' }
      if (iface.wifiSsid === undefined) return { ok: false, message: `${node.name} (${iface.name}) no es una interfaz Wi-Fi.` }
      iface.wifiSecurity = repair.security
      return {
        ok: true,
        message: `Seguridad Wi-Fi de ${node.name} (${iface.name}) cambiada a ${repair.security}.`,
      }
    }

    case 'setWifiChannel': {
      if (!isHostish(node)) return { ok: false, message: 'Solo un equipo cliente puede cambiar el canal Wi-Fi.' }
      const iface = node.interfaces.find((i) => i.id === repair.interfaceId) ?? node.interfaces[0]
      if (!iface) return { ok: false, message: 'El equipo no tiene interfaz.' }
      if (iface.wifiSsid === undefined) return { ok: false, message: `${node.name} (${iface.name}) no es una interfaz Wi-Fi.` }
      iface.wifiChannel = repair.channel
      return {
        ok: true,
        message: `Canal Wi-Fi de ${node.name} (${iface.name}) cambiado al canal ${repair.channel}.`,
      }
    }

    case 'setEtherChannel': {
      if (!isSwitchNode(node)) return { ok: false, message: 'Solo un switch puede configurar EtherChannel.' }
      const port = node.ports.find((p) => p.id === repair.interfaceId)
      if (!port) return { ok: false, message: `No existe el puerto ${repair.interfaceId} en ${node.name}.` }
      if (repair.group === null) {
        delete port.channelGroup
        return { ok: true, message: `Puerto ${port.name} de ${node.name} retirado del EtherChannel.` }
      }
      port.channelGroup = repair.group
      return {
        ok: true,
        message: `Puerto ${port.name} de ${node.name} asignado al grupo EtherChannel ${repair.group}.`,
      }
    }

    case 'setStack': {
      if (!isSwitchNode(node)) return { ok: false, message: 'Solo un switch puede usar stacking.' }
      if (!node.stack) return { ok: false, message: `${node.name} no tiene stacking configurado.` }
      node.stack.enabled = repair.enabled
      return {
        ok: true,
        message: `Stacking ${repair.enabled ? 'activado' : 'desactivado'} en ${node.name} (miembro ${node.stack.member}).`,
      }
    }

    case 'setWifiPower': {
      if (!isHostish(node)) return { ok: false, message: 'Solo un equipo cliente puede cambiar la potencia Wi-Fi.' }
      const iface = node.interfaces.find((i) => i.id === repair.interfaceId) ?? node.interfaces[0]
      if (!iface) return { ok: false, message: 'El equipo no tiene interfaz.' }
      if (iface.wifiSsid === undefined) return { ok: false, message: `${node.name} (${iface.name}) no es una interfaz Wi-Fi.` }
      iface.wifiPower = repair.power
      return {
        ok: true,
        message: `Potencia Wi-Fi de ${node.name} (${iface.name}) cambiada a ${repair.power} (${wifiPowerRangeM(repair.power)} m).`,
      }
    }

    case 'setApChannel': {
      if (!isSwitchNode(node)) return { ok: false, message: 'Solo un switch puede cambiar el canal de un punto de acceso.' }
      const port = node.ports.find((p) => p.id === repair.interfaceId)
      if (!port) return { ok: false, message: `No existe el puerto ${repair.interfaceId} en ${node.name}.` }
      const link = linksFromInterface(state, node.id, port.id).find((l) => l.wireless)
      if (!link || !link.wireless) {
        return { ok: false, message: `${node.name} ${port.name} no tiene un punto de acceso Wi-Fi.` }
      }
      link.wireless.channel = repair.channel
      return {
        ok: true,
        message: `Canal del punto de acceso en ${port.name} de ${node.name} cambiado al canal ${repair.channel}.`,
      }
    }
  }
  void state
  return { ok: false, message: 'Reparación no soportada.' }
}

function nextRouteId(router: RouterNode): string {
  let max = 0
  for (const r of router.staticRoutes) {
    const m = /^s(\d+)$/.exec(r.id)
    if (m) max = Math.max(max, Number(m[1]))
  }
  return `s${max + 1}`
}

/** Descripción legible de una reparación (para el historial del ticket). */
export function describeRepair(state: NetworkState, repair: Repair): string {
  if (repair.type === 'setLink') return `Enlace ${repair.linkId}: ${repair.up ? 'reconectado' : 'desconectado'}`
  const node = getNode(state, repair.nodeId)
  if (!node) return `Reparación sobre dispositivo inexistente (${repair.nodeId}).`
  switch (repair.type) {
    case 'setIp':
      return `${node.name}: IP → ${repair.ip}`
    case 'setPrefix':
      return `${node.name}: máscara → /${repair.prefix}`
    case 'setGateway':
      return `${node.name}: gateway → ${repair.gateway}`
    case 'setDns':
      return `${node.name}: DNS → ${repair.dns}`
    case 'setAdmin':
      return `${node.name}: interfaz ${repair.interfaceId} → ${repair.up ? 'activada' : 'desactivada'}`
    case 'setAccessVlan':
      return `${node.name}: puerto ${repair.interfaceId} → VLAN ${repair.vlan}`
    case 'setPortMode':
      return `${node.name}: puerto ${repair.interfaceId} → modo ${repair.mode}`
    case 'setTrunkAllowed':
      return `${node.name}: trunk ${repair.interfaceId} → VLANs ${repair.allowedVlans.join(', ') || 'ninguna'}`
    case 'setNativeVlan':
      return `${node.name}: trunk ${repair.interfaceId} → VLAN nativa ${repair.nativeVlan}`
    case 'addStaticRoute':
      return `${node.name}: ruta estática ${repair.network}/${repair.prefix} vía ${repair.nextHop}`
    case 'removeStaticRoute':
      return `${node.name}: eliminar ruta ${repair.routeId}`
    case 'setOspf':
      return `${node.name}: OSPF ${repair.enabled ? 'activado' : 'desactivado'} (área ${repair.area})`
    case 'setNat':
      return `${node.name}: NAT/PAT ${repair.enabled ? 'activado' : 'desactivado'}`
    case 'setAcl':
      return `${node.name}: ACL entrante de ${repair.interfaceId} ${repair.rules.length === 0 ? 'eliminada' : 'actualizada'}`
    case 'setHsrp':
      return `${node.name}: HSRP ${repair.interfaceId} → IP virtual ${repair.virtualIp}`
    case 'setWifi':
      return `${node.name}: red Wi-Fi → ${repair.ssid}`
    case 'setStp':
      return `${node.name}: puerto ${repair.interfaceId} STP → ${repair.blocked ? 'blocking' : 'forwarding'}`
    case 'setService':
      return `${node.name}: servicio ${repair.service.toUpperCase()} ${repair.enabled ? 'activado' : 'detenido'}`
    case 'setNtp':
      return `${node.name}: servidor NTP → ${repair.ntp}`
    case 'setWifiSecurity':
      return `${node.name}: seguridad Wi-Fi → ${repair.security}`
    case 'setWifiChannel':
      return `${node.name}: canal Wi-Fi → ${repair.channel}`
    case 'setEtherChannel':
      return `${node.name}: puerto ${repair.interfaceId} → ${repair.group === null ? 'sin EtherChannel' : `EtherChannel ${repair.group}`}`
    case 'setStack':
      return `${node.name}: stacking ${repair.enabled ? 'activado' : 'desactivado'}`
    case 'setWifiPower':
      return `${node.name}: potencia Wi-Fi -> ${repair.power}`
    case 'setApChannel':
      return `${node.name}: canal del punto de acceso ${repair.interfaceId} -> ${repair.channel}`
  }
}

export function isSwitchNodeType(node: SwitchNode): boolean {
  return isSwitchNode(node)
}
