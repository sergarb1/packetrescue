import { isHostNode, isRouterNode, isSwitchNode, missionSchema, type Mission } from '../../schemas/mission'
import { ipv4ToInt, isValidIpv4, isValidPrefix } from '../addressing/ipv4'
import { applyRepair } from '../core/repairs'
import { createState } from '../core/state'
import { evaluateWinConditions, satisfiesCondition } from './winConditions'

export interface MissionValidationResult {
  ok: boolean
  mission?: Mission
  errors: string[]
  warnings: string[]
}

function interfaceBelongsTo(mission: Mission, nodeId: string, interfaceId: string): boolean {
  const node = mission.nodes.find((n) => n.id === nodeId)
  if (!node) return false
  if (isHostNode(node)) return node.interfaces.some((i) => i.id === interfaceId)
  if (isSwitchNode(node)) return node.ports.some((p) => p.id === interfaceId)
  if (isRouterNode(node)) return node.interfaces.some((i) => i.id === interfaceId)
  return false
}

function canHostPing(state: ReturnType<typeof createState>, nodeId: string): boolean {
  const node = state.nodes.find((n) => n.id === nodeId)
  return !!node && isHostNode(node)
}

/** Referencias de condiciones a nodos existentes. */
function checkConditionReferences(mission: Mission, errors: string[]): void {
  const nodeIds = new Set(mission.nodes.map((n) => n.id))
  const visit = (cond: Mission['winConditions']): void => {
    switch (cond.type) {
      case 'all':
      case 'any':
        cond.conditions.forEach(visit)
        return
      case 'not':
        visit(cond.condition)
        return
      case 'icmpReachable': {
        if (!nodeIds.has(cond.source)) errors.push(`winConditions: el origen "${cond.source}" no existe.`)
        else if (!mission.nodes.some((n) => n.id === cond.source && (n.kind === 'pc' || n.kind === 'server'))) {
          errors.push(`winConditions: el origen "${cond.source}" no es un equipo cliente.`)
        }
        const isNode = nodeIds.has(cond.target)
        if (!isNode && !isValidIpv4(cond.target) && !/^[A-Za-z0-9][A-Za-z0-9.-]*$/.test(cond.target)) {
          errors.push(`winConditions: el destino "${cond.target}" no es un nodo, una IP ni un nombre válido.`)
        }
        return
      }
      case 'dnsResolves': {
        if (!nodeIds.has(cond.client)) errors.push(`winConditions: el cliente DNS "${cond.client}" no existe.`)
        return
      }
      case 'ntpSynced': {
        if (!nodeIds.has(cond.client)) {
          errors.push(`winConditions: el cliente NTP "${cond.client}" no existe.`)
        } else if (!mission.nodes.some((n) => n.id === cond.client && (n.kind === 'pc' || n.kind === 'server'))) {
          errors.push(`winConditions: el cliente NTP "${cond.client}" no es un equipo cliente.`)
        }
        return
      }
      case 'webReachable': {
        if (!nodeIds.has(cond.client)) {
          errors.push(`winConditions: el cliente web "${cond.client}" no existe.`)
        } else if (!mission.nodes.some((n) => n.id === cond.client && (n.kind === 'pc' || n.kind === 'server'))) {
          errors.push(`winConditions: el cliente web "${cond.client}" no es un equipo cliente.`)
        }
        const isNode = nodeIds.has(cond.target)
        if (!isNode && !isValidIpv4(cond.target) && !/^[A-Za-z0-9][A-Za-z0-9.-]*$/.test(cond.target)) {
          errors.push(`winConditions: el destino web "${cond.target}" no es un nodo, una IP ni un nombre válido.`)
        }
        return
      }
      case 'interfaceUp':
      case 'addressWithinSubnet': {
        if (!nodeIds.has(cond.nodeId)) {
          errors.push(`winConditions: el nodo "${cond.nodeId}" no existe.`)
        } else if (!interfaceBelongsTo(mission, cond.nodeId, cond.interfaceId)) {
          errors.push(`winConditions: la interfaz "${cond.interfaceId}" no existe en "${cond.nodeId}".`)
        }
        return
      }
      case 'noDuplicateAddresses':
        return
    }
  }
  visit(mission.winConditions)
}

/**
 * Validación completa de una misión:
 * esquema, referencias, coherencia de configuración, estado inicial no resuelto
 * y solución de referencia que resuelve de verdad (y no soluciona la misión antes de tiempo).
 */
export function validateMission(raw: unknown): MissionValidationResult {
  const errors: string[] = []
  const warnings: string[] = []

  const parsed = missionSchema.safeParse(raw)
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      errors.push(`Esquema: ${issue.path.join('.') || '(raíz)'}: ${issue.message}`)
    }
    return { ok: false, errors, warnings }
  }
  const mission = parsed.data

  // IDs únicos
  const nodeIds = new Set<string>()
  for (const node of mission.nodes) {
    if (nodeIds.has(node.id)) errors.push(`ID de nodo duplicado: "${node.id}".`)
    nodeIds.add(node.id)
    if (isSwitchNode(node)) {
      const vlanIds = new Set<number>()
      for (const vlan of node.vlans) {
        if (vlanIds.has(vlan.id)) errors.push(`${node.id}: VLAN duplicada ${vlan.id}.`)
        vlanIds.add(vlan.id)
      }
      const portIds = new Set<string>()
      for (const port of node.ports) {
        if (portIds.has(port.id)) errors.push(`${node.id}: puerto duplicado ${port.id}.`)
        portIds.add(port.id)
        if (port.mode === 'access' && port.accessVlan === null) {
          errors.push(`${node.id} ${port.id}: un puerto de acceso debe tener accessVlan.`)
        }
        if (port.mode === 'trunk' && port.allowedVlans.length === 0) {
          warnings.push(`${node.id} ${port.id}: trunk sin VLANs permitidas (no transportará tráfico).`)
        }
        if (port.mode === 'access' && port.accessVlan !== null && !vlanIds.has(port.accessVlan)) {
          warnings.push(`${node.id} ${port.id}: asignado a VLAN ${port.accessVlan}, que no existe en el switch.`)
        }
      }
    }
    if (isRouterNode(node)) {
      const ifIds = new Set<string>()
      for (const iface of node.interfaces) {
        if (ifIds.has(iface.id)) errors.push(`${node.id}: interfaz duplicada ${iface.id}.`)
        ifIds.add(iface.id)
        const hasIp = iface.ip !== null
        const hasPrefix = iface.prefix !== null
        if (hasIp !== hasPrefix) errors.push(`${node.id} ${iface.id}: ip y prefix deben estar ambos definidos o ambos a null.`)
        if (hasIp && iface.ip !== null && !isValidIpv4(iface.ip)) errors.push(`${node.id} ${iface.id}: IP no válida.`)
        if (hasPrefix && iface.prefix !== null && !isValidPrefix(iface.prefix)) errors.push(`${node.id} ${iface.id}: prefijo no válido.`)
        const subIds = new Set<string>()
        const subVlans = new Set<number>()
        for (const sub of iface.subinterfaces) {
          if (subIds.has(sub.id)) errors.push(`${node.id}: subinterfaz duplicada ${sub.id}.`)
          subIds.add(sub.id)
          if (subVlans.has(sub.vlanId)) errors.push(`${node.id} ${iface.id}: VLAN ${sub.vlanId} duplicada en subinterfaces.`)
          subVlans.add(sub.vlanId)
        }
        if (iface.subinterfaces.length > 0 && iface.ip !== null) {
          warnings.push(`${node.id} ${iface.id}: tiene IP física y subinterfaces; la IP física se ignorará.`)
        }
      }
      const routeIds = new Set<string>()
      for (const route of node.staticRoutes) {
        if (routeIds.has(route.id)) errors.push(`${node.id}: ruta duplicada ${route.id}.`)
        routeIds.add(route.id)
        if (!isValidIpv4(route.nextHop)) errors.push(`${node.id}: nextHop no válido en ruta ${route.id}.`)
        if (!isValidPrefix(route.prefix)) errors.push(`${node.id}: prefijo no válido en ruta ${route.id}.`)
      }
    }
    if (isHostNode(node)) {
      for (const iface of node.interfaces) {
        if (!isValidIpv4(iface.ip)) errors.push(`${node.id}: IP no válida.`)
        if (!isValidPrefix(iface.prefix)) errors.push(`${node.id}: prefijo no válido.`)
        if (!isValidIpv4(iface.gateway)) errors.push(`${node.id}: gateway no válido.`)
        if (iface.dhcp && iface.ip !== '0.0.0.0') {
          warnings.push(`${node.id} ${iface.id}: usa DHCP; la IP fija configurada se ignora.`)
        }
      }
      if (node.kind === 'server' && node.services?.dhcp) {
        const dhcp = node.services.dhcp
        if (ipv4ToInt(dhcp.poolStart) > ipv4ToInt(dhcp.poolEnd)) {
          warnings.push(`${node.id}: el rango DHCP está vacío (poolStart mayor que poolEnd).`)
        }
        if (dhcp.gateway === dhcp.dns) {
          warnings.push(`${node.id}: la puerta de enlace y el DNS del pool DHCP son la misma IP.`)
        }
      }
    }
  }

  // Enlaces
  const linkIds = new Set<string>()
  const usedEnds = new Map<string, string>()
  for (const link of mission.links) {
    if (linkIds.has(link.id)) errors.push(`ID de enlace duplicado: "${link.id}".`)
    linkIds.add(link.id)
    for (const end of [link.a, link.b]) {
      if (!interfaceBelongsTo(mission, end.nodeId, end.interfaceId)) {
        errors.push(`Enlace ${link.id}: el extremo ${end.nodeId}:${end.interfaceId} no existe.`)
      }
      const key = `${end.nodeId}:${end.interfaceId}`
      if (usedEnds.has(key)) errors.push(`Enlace ${link.id}: la interfaz ${key} ya está conectada en ${usedEnds.get(key)}.`)
      usedEnds.set(key, link.id)
    }
    if (link.a.nodeId === link.b.nodeId) errors.push(`Enlace ${link.id}: conecta un nodo consigo mismo.`)
    if (link.stack) {
      const a = mission.nodes.find((n) => n.id === link.a.nodeId)
      const b = mission.nodes.find((n) => n.id === link.b.nodeId)
      if (!a || !b || !isSwitchNode(a) || !isSwitchNode(b)) {
        errors.push(`Enlace ${link.id}: un enlace de stack debe unir dos switches.`)
      }
    }
  }

  checkConditionReferences(mission, errors)

  if (mission.resources.apuntesUrl !== '' && !/^https?:\/\//.test(mission.resources.apuntesUrl)) {
    errors.push('resources.apuntesUrl debe ser una URL http(s) o cadena vacía.')
  } else if (mission.resources.apuntesUrl === '') {
    warnings.push('resources.apuntesUrl sin configurar (pendiente de enlazar con ApuntesRedes).')
  }
  if (mission.scoring.twoStarsMaxMoves < mission.scoring.threeStarsMaxMoves) {
    errors.push('scoring: twoStarsMaxMoves no puede ser menor que threeStarsMaxMoves.')
  }
  if (mission.hints.length !== 3) {
    errors.push('La misión debe tener exactamente 3 pistas.')
  }

  // Validación funcional con el motor (solo si la estructura es válida)
  if (errors.length === 0) {
    const initial = createState(mission)
    const initialEval = evaluateWinConditions(initial, mission.winConditions)
    if (initialEval.satisfied) {
      errors.push('La misión ya está resuelta en el estado inicial: el fallo no se reproduce.')
    }

    const working = createState(mission)
    let refOk = true
    mission.referenceSolution.forEach((repair, index) => {
      const outcome = applyRepair(working, repair)
      if (!outcome.ok) {
        refOk = false
        errors.push(`referenceSolution[${index}]: ${outcome.message}`)
      }
    })
    if (refOk) {
      const solved = satisfiesCondition(working, mission.winConditions)
      if (!solved) {
        const evalAfter = evaluateWinConditions(working, mission.winConditions)
        const pending = evalAfter.leaves.filter((l) => !l.satisfied).map((l) => `${l.label}${l.detail ? ` (${l.detail})` : ''}`)
        errors.push(`La solución de referencia no resuelve la misión. Objetivos pendientes: ${pending.join(' | ')}`)
      }
    }

    for (const leaf of initialEval.leaves) {
      if (!leaf.satisfied && leaf.detail) {
        // Informativo: primer motivo de fallo del estado inicial
        warnings.push(`Estado inicial no cumple "${leaf.label}": ${leaf.detail}`)
        break
      }
    }
    if (!canHostPing(initial, mission.nodes.find((n) => isHostNode(n))?.id ?? '')) {
      errors.push('La misión no contiene ningún equipo cliente (PC o servidor).')
    }
  }

  return { ok: errors.length === 0, mission, errors, warnings }
}
