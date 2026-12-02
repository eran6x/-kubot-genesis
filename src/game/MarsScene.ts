import type { View } from '../campaign/campaign'
import { equipment, terrain } from '../campaign/content'
import Phaser from 'phaser'
import { lander, palette } from './outpost'

export const width = 240
export const height = 132

export class MarsScene extends Phaser.Scene {
  private overlay?: Phaser.GameObjects.Graphics
  private previous?: View
  private arrivals = new Set<string>()
  constructor(
    private read: () => View,
    private select: (uid: string) => void,
    private chooseTile: (id: string) => void,
  ) {
    super('Mars')
  }
  private highlights?: Phaser.GameObjects.Graphics
  private selected = ''
  update() {
    const ink = this.overlay
    if (!ink) return
    const view = this.read()
    if (this.previous === view) return
    this.previous = view
    ink.clear()
    this.highlights?.clear()
    const rect = (c: number, x: number, y: number, w: number, h: number) =>
      ink.fillStyle(c).fillRect(x, y, w, h)
    for (const tile of terrain) {
      const node = view.cluster.nodes.find((n) => n.metadata.name === tile.id)
      if (!node) {
        ink
          .lineStyle(
            1,
            view.buildings.some((b) => b.tile === tile.id)
              ? 0xffda75
              : 0xe6ae81,
          )
          .strokeRect(tile.x - 8, tile.y - 5, 16, 10)
        continue
      }
      const capacity = tile.modules
      const nodeCapacity = node.status.allocatable.cpu ? parseInt(node.status.allocatable.cpu)/equipment.cpuMillis : capacity
      const tilePods = view.cluster.pods.filter(p=>p.spec.nodeName===tile.id)
      const used = tilePods.reduce((sum,p)=>sum+parseInt(p.spec.containers[0].resources.requests.cpu)/equipment.cpuMillis,0)
      const full = used >= nodeCapacity
      const dim = node.status.conditions[0].status==='False' || full
      if (tile.id !== 'landing') {
        rect(dim?0x393838:0x524943, tile.x-17,tile.y-12,34,27)
        rect(dim?0x504c49:0x727a73,tile.x-16,tile.y-13,34,3)
        rect(dim?0x504c49:0x727a73,tile.x-16,tile.y+14,34,3)
        rect(dim?0x504c49:0x727a73,tile.x-17,tile.y-12,3,27)
        rect(dim?0x504c49:0x727a73,tile.x+15,tile.y-12,3,27)
        rect(dim?0x535252:0x78949a,tile.x-13,tile.y-8,26,3)
        rect(dim?0x4b4847:0x8daca6,tile.x-13,tile.y-4,26,11)
        rect(dim?0x494746:0x343638,tile.x-12,tile.y+8,24,4)
        for(let i=0;i<nodeCapacity;i++) {
          const x=tile.x-11+i*7
          rect(i<used?(dim?0x81776d:0xe8ae4b):0x242c2a,x,tile.y-2,5,8)
          rect(0x383838,x-1,tile.y+7,7,2)
        }
        for(let i=0;i<4;i++) {
          const x=tile.x-12+i*8
          rect(i<used?(dim?0x77706a:0x9cdb86):0x55504e,x,tile.y-10,4,2)
        }
        ink.lineStyle(1,dim?0x77716e:0xc9b58e).strokeRect(tile.x-18,tile.y-13,36,29)
        if(full) rect(0x9b463d,tile.x-2,tile.y+10,4,2)
      }
      if(dim) ink.fillStyle(0x201b1ba8).fillRect(tile.x-20,tile.y-16,40,34)
      tilePods
        .forEach((p, i) => {
          const x = tile.x - 9 + (i % 5) * 5
          const y = tile.y + 9 + Math.floor(i / 5) * 6
          if (
            !this.arrivals.has(p.metadata.uid) &&
            !matchMedia('(prefers-reduced-motion: reduce)').matches
          ) {
            this.arrivals.add(p.metadata.uid)
            const delivery = this.add.rectangle(
              tile.x,
              tile.y - 8,
              3,
              3,
              0xffcf78,
            )
            this.tweens.add({
              targets: delivery,
              x,
              y,
              duration: 350,
              onComplete: () => delivery.destroy(),
            })
          }
          rect(0x373532, x, y, 5, 4)
          rect(p.status.containerStatuses[0].ready ? 0x9fc890 : 0xe7ad4a,x+1,y-1,3,3)
          // Distinctive rover pod camera, solar fin, and chassis panels.
          rect(0x30302e,x+1,y+3,1,1)
          rect(0x6c9da1,x+4,y+1,1,2)
        })
      if (node.status.conditions[0].status === 'False')
        rect(0x742b25, tile.x - 9, tile.y, 18, 3)
    }
    const active = this.highlights ?? this.add.graphics()
    this.highlights = active
    for(const object of [...view.cluster.nodes,...view.cluster.pods,...view.cluster.deployments,...view.cluster.replicaSets]) {
      if(object.metadata.uid!==this.selected) continue
      const host = object.kind==='Node' ? object.metadata.name : object.kind==='Pod' ? (view.cluster.pods.find(p=>p.metadata.uid===object.metadata.uid)?.spec.nodeName ?? '') : view.cluster.pods.find(p=>p.metadata.ownerReferences?.some(r=>r.uid===object.metadata.uid))?.spec.nodeName ?? ''
      const tile = terrain.find(t=>t.id===host)
      if(!tile) continue
      active.lineStyle(2,0xffe37d,1).strokeRect(tile.x-20,tile.y-18,40,38)
      active.fillStyle(0xffe37d,.12).fillRect(tile.x-19,tile.y-17,38,36)
    }
    if (view.lake) {
      ink
        .fillStyle(0x497e80)
        .fillEllipse(77, 101, 14 + view.lake * 6, 7 + view.lake * 3)
      if (view.lake >= 5)
        for (let i = 0; i < 12; i++)
          rect(0x779246, 56 + i * 3, 97 - (i % 3) * 2, 2, 3)
    }
  }
  create() {
    const ink = this.add.graphics()
    const rect = (color: number, x: number, y: number, w: number, h: number) =>
      ink.fillStyle(color).fillRect(x, y, w, h)
    rect(0xb35f45, 0, 0, width, height)
    // Stepped strata along the edge of the plain.
    for (let y = 0; y < height; y += 3) {
      const edge = 19 + Math.round(12 * Math.cos(y / 14) + y / 5)
      rect(0x874234, 0, y, edge, 3)
      rect(0xce7953, edge, y, 3, 3)
    }
    for (let i = 0; i < 145; i++) {
      const x = (i * 79) % width
      const y = (i * i + i * 11) % height
      rect(0x99503d, x, y, 3, 1)
      rect(0xd88660, x, y - 1, 2, 1)
    }
    rect(0x754539, 93, 48, 54, 38)
    rect(0xae9078, 93, 46, 54, 38)
    rect(0x6f6260, 96, 49, 48, 32)
    // Six wheels and the camera mast of the survey rover.
    for (const x of [83, 86, 89]) {
      rect(0x373433, x, 72, 2, 2)
      rect(0x373433, x, 77, 2, 2)
    }
    rect(0xdfb46d, 83, 74, 8, 3)
    rect(0x403b35, 89, 70, 1, 5)
    rect(0x8db8b2, 88, 69, 4, 2)
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      const view = this.read()
      for (const tile of terrain) {
        if (
          Math.abs(pointer.x - tile.x) > 16 ||
          Math.abs(pointer.y - tile.y) > 16
        )
          continue
        const pods = view.cluster.pods.filter(
          (p) => p.spec.nodeName === tile.id,
        )
        const col = Math.floor((pointer.x - tile.x + 9) / 5)
        const row = Math.floor((pointer.y - tile.y - 8) / 6)
        const pod =
          col >= 0 && col < 5 && row >= 0 ? pods[row * 5 + col] : undefined
        const node = view.cluster.nodes.find((n) => n.metadata.name === tile.id)
        if (pod || node) {this.selected=(pod ?? node)!.metadata.uid;this.select(this.selected)}
        else this.chooseTile(tile.id)
      }
    })
    this.overlay = this.add.graphics()
    lander.forEach((row, y) =>
      [...row].forEach((symbol, x) => {
        if (symbol !== '.') rect(palette[symbol], 106 + x * 2, 56 + y * 2, 2, 2)
      }),
    )
  }
}
