import { z } from 'zod'
import { stringify } from 'yaml'

const name = z
  .string()
  .max(63)
  .regex(/^[a-z0-9](?:[-a-z0-9]*[a-z0-9])?$/)
const amount = z.int().min(0).max(1_000_000)
const resources = z.strictObject({ cpuMillis: amount, memoryMi: amount })
const replicas = z.int().min(0).max(100)
const workload = {
  name,
  image: z
    .string()
    .min(1)
    .max(255)
    .regex(/^[-a-zA-Z0-9./:@_]+$/),
  requests: resources,
  probes: z.boolean().optional(),
  limits: resources.optional(),
}
export const commands = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('createPod'), ...workload }),
  z.strictObject({
    type: z.literal('createDeployment'),
    ...workload,
    replicas,
  }),
  z.strictObject({
    type: z.literal('configureDeployment'),
    ...workload,
    replicas,
  }),
  z.strictObject({ type: z.literal('scaleDeployment'), name, replicas }),
  z.strictObject({ type: z.literal('deletePod'), name }),
])
export type Command = z.infer<typeof commands>
export const setup = z.strictObject({
  seed: z.uint32(),
  credits: amount,
  nodes: z.array(z.strictObject({ name, allocatable: resources })),
})
export type Setup = z.infer<typeof setup>
export type Resources = z.infer<typeof resources>

type Kind = 'Node' | 'Pod' | 'ReplicaSet' | 'Deployment'
const version = (kind: Kind) =>
  kind === 'Deployment' || kind === 'ReplicaSet' ? 'apps/v1' : 'v1'
export interface Owner {
  kind: 'Deployment' | 'ReplicaSet'
  apiVersion: 'apps/v1'
  uid: string
  name: string
  controller: true
}
export interface Meta {
  name: string
  namespace?: string
  uid: string
  resourceVersion: string
  labels?: Record<string, string>
  ownerReferences?: Owner[]
}
export function resource<K extends Kind, S, T>(
  kind: K,
  metadata: Meta,
  spec: S,
  status: T,
) {
  return { apiVersion: version(kind), kind, metadata, spec, status }
}
export function quantities(value: Resources) {
  return { cpu: value.cpuMillis + 'm', memory: value.memoryMi + 'Mi' }
}
export function template(command: Extract<Command, { image: string }>) {
  return {
    metadata: {
      labels: {
        app: command.name,
        workload: command.type === 'createPod' ? 'bare' : 'managed',
      },
    },
    spec: {
      containers: [
        {
          name: 'worker',
          image: command.image,
          ...(command.probes && {
            livenessProbe: { httpGet: { path: '/live', port: 8080 } },
            readinessProbe: { httpGet: { path: '/ready', port: 8080 } },
          }),
          resources: {
            requests: quantities(command.requests),
            ...(command.limits && { limits: quantities(command.limits) }),
          },
        },
      ],
    },
  }
}
export function desired(command: Extract<Command, { image: string }>) {
  const pod = template(command)
  return {
    replicas: 'replicas' in command ? command.replicas : 0,
    selector: { matchLabels: { ...pod.metadata.labels } },
    template: pod,
  }
}
export function format(command: Command) {
  switch (command.type) {
    case 'deletePod':
      return { command: 'kubectl delete pod ' + command.name }
    case 'scaleDeployment':
      return {
        command:
          'kubectl scale deployment/' +
          command.name +
          ' --replicas=' +
          command.replicas,
      }
    default: {
      const kind = command.type === 'createPod' ? 'Pod' : 'Deployment'
      const pod = template(command)
      return {
        command:
          command.type === 'configureDeployment'
            ? 'kubectl apply -f -'
            : 'kubectl create -f -',
        stdin: stringify({
          apiVersion: version(kind),
          kind,
          metadata: { name: command.name, ...pod.metadata },
          spec:
            kind === 'Pod'
              ? pod.spec
              : { ...desired(command), strategy: { type: 'Recreate' } },
        }),
      }
    }
  }
}
