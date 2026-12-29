import type { FailureInfo } from '@/engine/core/types'

/**
 * «Trucos» genéricos de diagnóstico asociados al motivo real de fallo que devuelve el motor.
 * No contienen la respuesta de ninguna misión: solo indican qué capa revisar.
 */
const TIPS: Record<string, string> = {
  interfaceDown: 'Una interfaz desactivada no envía ni recibe tráfico. Revisa el estado de la interfaz del equipo o del puerto del switch.',
  duplicateIp: 'Dos equipos de la misma red no pueden tener la misma IP. Cambia una de ellas por una dirección libre de la subred.',
  invalidHostAddress: 'La dirección configurada es de red o de difusión, no de host. Elige una dirección de host válida dentro de la subred.',
  noGateway: 'Sin puerta de enlace, el equipo solo alcanza su propia subred. Configura una dirección de router que esté en su red.',
  gatewayOutsideSubnet: 'La puerta de enlace debe pertenecer a la misma subred que el equipo. Compara IP, máscara y puerta de enlace.',
  gatewayInvalid: 'La puerta de enlace no es una dirección de host válida de la subred. Revísala junto con la máscara.',
  arpNoReply: 'Si no responde ni la puerta de enlace, baja una capa: revisa enlace, estado del puerto, VLAN de acceso y máscara.',
  noRoute: 'Un router solo reenvía a redes que conoce. Revisa si falta una ruta hacia la red de destino o de vuelta al origen.',
  staticNextHopUnreachable: 'La ruta existe, pero su siguiente salto no es alcanzable. El siguiente salto debe estar en una red conectada al router.',
  routingLoop: 'El paquete da vueltas entre routers: alguna ruta apunta al router equivocado. Revisa las rutas estáticas y la ruta por defecto.',
  ttlExceeded: 'El TTL ha llegado a cero. Suele indicar un bucle de encaminamiento entre routers.',
  replyPathFailed: 'Comprueba ida y vuelta: la petición puede llegar, pero la respuesta también necesita una ruta de regreso.',
  dnsNotConfigured: 'El equipo no tiene servidor DNS configurado. Sin él no puede traducir nombres a direcciones IP.',
  dnsUnreachable: 'El equipo no puede llegar al servidor DNS que tiene configurado. Comprueba que esa dirección sea un servidor accesible.',
  dnsServiceDown: 'La dirección configurada como DNS no tiene un servicio DNS activo. Revisa a qué equipo apunta.',
  dnsNameNotFound: 'El nombre consultado no existe en el servidor DNS (NXDOMAIN). Comprueba que el nombre esté bien escrito.',
  dhcpNoAddress: 'El equipo no tiene dirección IP porque el DHCP no responde. Revisa que haya un servidor DHCP en su red local y que su servicio esté activo.',
  ntpNotConfigured: 'El equipo no tiene servidor NTP configurado. Sin él, su reloj no se sincroniza.',
  ntpUnreachable: 'El equipo no puede llegar al servidor NTP que tiene configurado. Comprueba que esa dirección sea un servidor accesible.',
  ntpServiceDown: 'La dirección configurada como NTP no tiene el servicio de hora activo. Revisa a qué equipo apunta y su estado.',
  aclDenied: 'El router está descartando el paquete por una ACL. Revisa las reglas de filtrado de la interfaz por la que entra el tráfico.',
  invalidTarget: 'El destino no es un nombre ni una dirección válida. Revisa el texto introducido.',
  invalidSource: 'El origen no puede enviar tráfico. Selecciona un equipo cliente activo.',
}

/** Devuelve un truco educativo para el fallo indicado, o uno genérico si no hay regla específica. */
export function tipForFailure(failure: FailureInfo | undefined | null): string | null {
  if (!failure) return null
  if (failure.reasonCode === 'replyPathFailed' && failure.cause) {
    const causeTip = TIPS[failure.cause.reasonCode]
    if (causeTip) return causeTip
  }
  return (
    TIPS[failure.reasonCode] ??
    'Sigue el recorrido del paquete en la topología: en qué salto se detiene suele indicar la capa que falla.'
  )
}
