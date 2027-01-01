import { isHostNode, type ServerNode } from '../../schemas/mission-types'
import { isValidIpv4 } from '../addressing/ipv4'
import { freshState, getNode } from '../core/state'
import type { FailureInfo, NetworkState } from '../core/types'
import { ping } from '../simulation/ping'
import { createContext } from '../simulation/context'
import { resolveName } from './dns'

export interface WebResult {
  ok: boolean
  status?: number
  ip?: string
  serverName?: string
  failure?: FailureInfo
}

/**
 * Comprobación web educativa (HTTP):
 * 1) Si el destino es un nombre, se resuelve por DNS.
 * 2) Se comprueba que el cliente alcanza la IP de ida y vuelta (ping).
 * 3) Debe haber un servidor con el servicio web activo en esa IP.
 * No modifica las cachés del estado recibido.
 */
export function fetchWeb(state: NetworkState, clientNodeId: string, target: string): WebResult {
  const st = freshState(state)
  const client = getNode(st, clientNodeId)
  if (!client || !isHostNode(client)) {
    return {
      ok: false,
      failure: { nodeId: clientNodeId, reasonCode: 'invalidClient', reasonMessage: `El cliente ${clientNodeId} no es un host.` },
    }
  }

  let ip = target
  if (!isValidIpv4(target)) {
    const ctx = createContext(st)
    const resolution = resolveName(ctx, clientNodeId, target)
    if (!resolution.ok || !resolution.ip) {
      return {
        ok: false,
        failure:
          resolution.failure ?? {
            nodeId: clientNodeId,
            reasonCode: 'webHostNotFound',
            reasonMessage: `No se pudo resolver el nombre ${target}.`,
          },
      }
    }
    ip = resolution.ip
  }

  const reachable = ping(st, clientNodeId, ip)
  if (!reachable.success) {
    return {
      ok: false,
      failure:
        reachable.failure ?? {
          nodeId: clientNodeId,
          reasonCode: 'webUnreachable',
          reasonMessage: `${client.name} no puede alcanzar ${target} (${ip}).`,
        },
    }
  }

  const server = st.nodes.find(
    (node): node is ServerNode => node.kind === 'server' && node.interfaces.some((iface) => iface.ip === ip),
  )
  if (!server) {
    return {
      ok: false,
      failure: {
        nodeId: clientNodeId,
        reasonCode: 'webUnreachable',
        reasonMessage: `No hay ningún servidor web en ${ip}.`,
      },
    }
  }
  const web = server.services?.web
  if (!web || !web.enabled) {
    return {
      ok: false,
      failure: {
        nodeId: server.id,
        reasonCode: 'webServiceDown',
        reasonMessage: `El servicio web de ${server.name} (${ip}) está detenido.`,
      },
    }
  }
  return { ok: true, status: 200, ip, serverName: server.name }
}
