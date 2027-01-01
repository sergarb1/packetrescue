import { isHostNode, type WinCondition } from '../../schemas/mission-types'
import { isHostAddress, isValidIpv4 } from '../addressing/ipv4'
import { allL3Units, freshState, getNode, hostUnit, nodeName, routerUnits } from '../core/state'
import type { NetworkState } from '../core/types'
import { createContext } from '../simulation/context'
import { ping } from '../simulation/ping'
import { resolveName } from '../services/dns'
import { syncTime } from '../services/ntp'
import { fetchWeb } from '../services/web'

export interface LeafResult {
  condition: WinCondition
  label: string
  satisfied: boolean
  detail?: string
}

export interface WinEvaluation {
  satisfied: boolean
  leaves: LeafResult[]
}

function targetLabel(state: NetworkState, target: string): string {
  const node = getNode(state, target)
  if (node) {
    if (isHostNode(node)) return `${node.name} (${hostUnit(state, node.id)?.ip ?? node.interfaces[0]?.ip ?? 'sin IP'})`
    if (node.kind === 'router') {
      const units = routerUnits(state, node).filter((u) => u.ip)
      return `${node.name} (${units[0]?.ip ?? 'sin IP'})`
    }
  }
  return target
}

/** Etiqueta legible y sin revelar la configuración correcta. */
export function describeCondition(state: NetworkState, condition: WinCondition): string {
  switch (condition.type) {
    case 'all':
      return 'Se deben cumplir todas las condiciones'
    case 'any':
      return 'Se debe cumplir al menos una condición'
    case 'not':
      return `NO debe cumplirse: ${describeCondition(state, condition.condition)}`
    case 'icmpReachable':
      return `Hay conectividad IP (ping) entre ${nodeName(state, condition.source)} y ${targetLabel(state, condition.target)}`
    case 'dnsResolves':
      return `${nodeName(state, condition.client)} resuelve el nombre "${condition.name}" por DNS`
    case 'ntpSynced':
      return `${nodeName(state, condition.client)} sincroniza su reloj con un servidor NTP`
    case 'webReachable':
      return `${nodeName(state, condition.client)} carga la web "${condition.target}" por HTTP`
    case 'interfaceUp':
      return `La interfaz ${condition.interfaceId} de ${nodeName(state, condition.nodeId)} está activa`
    case 'addressWithinSubnet':
      return `${nodeName(state, condition.nodeId)} tiene una dirección de host válida en su subred`
    case 'noDuplicateAddresses':
      return 'No hay direcciones IP duplicadas en la red'
  }
}

function resolveTargetIp(state: NetworkState, target: string): string {
  const node = getNode(state, target)
  if (node) {
    if (isHostNode(node)) return hostUnit(state, node.id)?.ip ?? node.interfaces[0]?.ip ?? target
    if (node.kind === 'router') {
      const unit = routerUnits(state, node).find((u) => u.adminUp) ?? routerUnits(state, node)[0]
      return unit?.ip ?? target
    }
  }
  return target
}

export function duplicateAddressGroups(state: NetworkState): { ip: string; owners: string[] }[] {
  const groups = new Map<string, string[]>()
  for (const unit of allL3Units(state)) {
    if (!unit.adminUp) continue
    const key = unit.ip
    const owner = unit.subinterfaceName
      ? `${nodeName(state, unit.nodeId)} ${unit.subinterfaceName}`
      : `${nodeName(state, unit.nodeId)} ${unit.physicalInterfaceName}`
    const list = groups.get(key) ?? []
    list.push(owner)
    groups.set(key, list)
  }
  const result: { ip: string; owners: string[] }[] = []
  for (const [ip, owners] of groups) {
    if (owners.length > 1) result.push({ ip, owners })
  }
  return result
}

interface LeafEval {
  satisfied: boolean
  detail?: string
}

function evaluateLeaf(state: NetworkState, condition: WinCondition): LeafEval {
  switch (condition.type) {
    case 'icmpReachable': {
      const source = getNode(state, condition.source)
      if (!source || !isHostNode(source)) {
        return { satisfied: false, detail: `Origen desconocido: ${condition.source}` }
      }
      const targetIp = resolveTargetIp(state, condition.target)
      const result = ping(freshState(state), condition.source, targetIp)
      return { satisfied: result.success, detail: result.success ? undefined : result.failure?.reasonMessage }
    }
    case 'dnsResolves': {
      const client = getNode(state, condition.client)
      if (!client || !isHostNode(client)) {
        return { satisfied: false, detail: `Cliente desconocido: ${condition.client}` }
      }
      const ctx = createContext(freshState(state))
      const resolution = resolveName(ctx, condition.client, condition.name)
      if (!resolution.ok || !resolution.ip) {
        return { satisfied: false, detail: resolution.failure?.reasonMessage }
      }
      if (condition.expectedIp && resolution.ip !== condition.expectedIp) {
        return { satisfied: false, detail: `Resuelve a ${resolution.ip} en lugar de ${condition.expectedIp}` }
      }
      return { satisfied: true }
    }
    case 'ntpSynced': {
      const client = getNode(state, condition.client)
      if (!client || !isHostNode(client)) {
        return { satisfied: false, detail: `Cliente desconocido: ${condition.client}` }
      }
      const ctx = createContext(freshState(state))
      const sync = syncTime(ctx, condition.client)
      if (!sync.ok) return { satisfied: false, detail: sync.failure?.reasonMessage }
      return { satisfied: true }
    }
    case 'webReachable': {
      const client = getNode(state, condition.client)
      if (!client || !isHostNode(client)) {
        return { satisfied: false, detail: `Cliente desconocido: ${condition.client}` }
      }
      const web = fetchWeb(freshState(state), condition.client, condition.target)
      if (!web.ok) return { satisfied: false, detail: web.failure?.reasonMessage }
      return { satisfied: true }
    }
    case 'interfaceUp': {
      const node = getNode(state, condition.nodeId)
      if (!node) return { satisfied: false, detail: `Dispositivo desconocido: ${condition.nodeId}` }
      if (isHostNode(node)) {
        const iface = node.interfaces.find((i) => i.id === condition.interfaceId) ?? node.interfaces[0]
        return { satisfied: !!iface && iface.adminUp }
      }
      if (node.kind === 'switch') {
        const port = node.ports.find((p) => p.id === condition.interfaceId)
        return { satisfied: !!port && port.adminUp }
      }
      for (const iface of node.interfaces) {
        if (iface.id === condition.interfaceId) return { satisfied: iface.adminUp }
        const sub = iface.subinterfaces.find((s) => s.id === condition.interfaceId)
        if (sub) return { satisfied: iface.adminUp && sub.adminUp }
      }
      return { satisfied: false, detail: `Interfaz desconocida: ${condition.interfaceId}` }
    }
    case 'addressWithinSubnet': {
      const node = getNode(state, condition.nodeId)
      if (!node || !isHostNode(node)) return { satisfied: false, detail: 'Equipo desconocido.' }
      const iface = node.interfaces.find((i) => i.id === condition.interfaceId) ?? node.interfaces[0]
      if (!iface) return { satisfied: false }
      if (!isValidIpv4(iface.ip) || !isHostAddress(iface.ip, iface.prefix)) {
        return { satisfied: false, detail: `${iface.ip}/${iface.prefix} no es una dirección de host válida` }
      }
      const dup = duplicateAddressGroups(state).find((g) => g.ip === iface.ip)
      if (dup) return { satisfied: false, detail: `${iface.ip} está duplicada (${dup.owners.join(', ')})` }
      return { satisfied: true }
    }
    case 'noDuplicateAddresses': {
      const dups = duplicateAddressGroups(state)
      if (dups.length > 0) {
        return {
          satisfied: false,
          detail: dups.map((d) => `${d.ip}: ${d.owners.join(', ')}`).join('; '),
        }
      }
      return { satisfied: true }
    }
    default:
      return { satisfied: false, detail: 'Condición no soportada.' }
  }
}

export function satisfiesCondition(state: NetworkState, condition: WinCondition): boolean {
  switch (condition.type) {
    case 'all':
      return condition.conditions.every((c) => satisfiesCondition(state, c))
    case 'any':
      return condition.conditions.some((c) => satisfiesCondition(state, c))
    case 'not':
      return !satisfiesCondition(state, condition.condition)
    default:
      return evaluateLeaf(state, condition).satisfied
  }
}

/**
 * Evalúa el árbol de condiciones y devuelve también el estado de cada hoja
 * (para mostrar al alumno qué objetivos se cumplen sin revelar la solución).
 */
export function evaluateWinConditions(state: NetworkState, condition: WinCondition): WinEvaluation {
  const leaves: LeafResult[] = []
  const collect = (cond: WinCondition): void => {
    if (cond.type === 'all' || cond.type === 'any') {
      cond.conditions.forEach(collect)
      return
    }
    if (cond.type === 'not') {
      const inner = satisfiesCondition(state, cond.condition)
      leaves.push({
        condition: cond,
        label: `NO debe cumplirse: ${describeCondition(state, cond.condition)}`,
        satisfied: !inner,
      })
      return
    }
    const res = evaluateLeaf(state, cond)
    leaves.push({
      condition: cond,
      label: describeCondition(state, cond),
      satisfied: res.satisfied,
      detail: res.detail,
    })
  }
  collect(condition)
  return { satisfied: satisfiesCondition(state, condition), leaves }
}

export function ensureHostUnit(state: NetworkState, nodeId: string) {
  return hostUnit(state, nodeId)
}
