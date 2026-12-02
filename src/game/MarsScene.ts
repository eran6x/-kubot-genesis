import type { View } from '../campaign/campaign'
import { equipment, terrain } from '../campaign/content'
import Phaser from 'phaser'
import { lander, palette } from './outpost'

export const width = 240
export const height = 132

export class MarsScene extends Phaser.Scene {
  private overlay?: Phaser.GameObjects.Graphics
  private previous?: View
  private previousTile = ''
  private arrivals = new Set<string>()
  constructor(
    private read: () => View,
    private select: (uid: string) => void,
    private chooseTile: (id: string) => void,
    private readSelectedTile: () => string,
  ) {
    super('Mars')
  }
  private highlights?: Phaser.GameObjects.Graphics
  private selected = ''
  update() {
    const ink = this.overlay
    if (!ink) return
    const view = this.read()
    const selectedTile = this.readSelectedTile()
    if (this.previous === view && this.previousTile === selectedTile) return
    this.previous = view
    this.previousTile = selectedTile
    ink.clear()
    this.highlights?.clear()
    const rect = (c: number, x: number, y: number, w: number, h: number) =>
      ink.fillStyle(c).fillRect(x, y, w, h)
    for (const tile of terrain) {
      const node = view.cluster.nodes.find((n) => n.metadata.name === tile.id)
      if (!node) {
        const construction = view.buildings.find((b) => b.tile === tile.id)
        ink.lineStyle(1, construction ? 0xffda75 : 0xe6ae81)
          .strokeRect(tile.x - 8, tile.y - 5, 16, 10)
        if (construction) {
          const progress = Math.max(0, Math.min(1, (view.cluster.tick - construction.started) / (construction.due - construction.started)))
          ink.fillStyle(0x17201b,0.85).fillRect(tile.x-10,tile.y+7,20,4)
          ink.fillStyle(0x8dff9b,0.95).fillRect(tile.x-9,tile.y+8,18*progress,2)
          ink.lineStyle(1,0xb5c7a2).strokeRect(tile.x-10,tile.y+7,20,4)
        }
        continue
      }
      const capacity = tile.modules
      const nodeCapacity = node.status.allocatable.cpu ? parseInt(node.status.allocatable.cpu)/equipment.cpuMillis : capacity
      const tilePods = view.cluster.pods.filter(p=>p.spec.nodeName===tile.id)
      const used = tilePods.reduce((sum,p)=>sum+parseInt(p.spec.containers[0].resources.requests.cpu)/equipment.cpuMillis,0)
      const full = used >= nodeCapacity
      const dim = node.status.conditions[0].status==='False' || full
      {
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
        if(node.status.conditions[0].status==='True') {
          ink.fillStyle(0x4d9de8,0.42).fillRect(tile.x-13,tile.y-4,26,11)
          ink.lineStyle(1,0x9bd7ff,0.95).strokeRect(tile.x-13,tile.y-4,26,11)
        }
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
      if(view.alertedSite===tile.id) {
        ink.fillStyle(0xd92923,0.42).fillRect(tile.x-13,tile.y-4,26,11)
        ink.lineStyle(1,0xff625b,1).strokeRect(tile.x-14,tile.y-5,28,13)
      }
      if (node.status.conditions[0].status === 'False')
        rect(0x742b25, tile.x - 9, tile.y, 18, 3)
    }
    if (view.mission >= 2) {
      // A fixed, separate factory sprite makes the refinery easy to spot beside the landing pad.
      rect(0x292b27, 140, 59, 13, 12)
      rect(0xb58a59, 139, 57, 15, 3)
      rect(0x806343, 141, 61, 11, 8)
      rect(0x586c61, 142, 62, 3, 3)
      rect(0x586c61, 147, 62, 3, 3)
      rect(0x6d7970, 151, 53, 2, 7)
      rect(0x9ca68b, 150, 52, 4, 2)
      rect(0x3d4c46, 144, 66, 4, 3)
      ink.lineStyle(1, 0xd7c78d).strokeRect(138, 51, 17, 21)
    }
    const active = this.highlights ?? this.add.graphics()
    this.highlights = active
    const emptySelection = terrain.find(t=>t.id===selectedTile && !view.cluster.nodes.some(n=>n.metadata.name===t.id))
    if(emptySelection) {
      active.fillStyle(0x8dff9b,0.25).fillRect(emptySelection.x-13,emptySelection.y-9,26,18)
      active.lineStyle(2,0x9cff9e,1).strokeRect(emptySelection.x-14,emptySelection.y-10,28,20)
    }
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
    this.selected = this.read().cluster.nodes.find(n=>n.metadata.name==='landing')?.metadata.uid ?? ''
    const rect = (color: number, x: number, y: number, w: number, h: number) =>
      ink.fillStyle(color).fillRect(x, y, w, h)
    // Mars relief is drawn as a muted survey map with mineral and ice terrain.
    rect(0x805748, 0, 0, width, height)
    ink.fillStyle(0x68463d,0.55).fillEllipse(58,34,78,48)
    ink.fillStyle(0x795044,0.45).fillEllipse(185,53,62,45)
    ink.fillStyle(0x573f3b,0.48).fillEllipse(201,23,44,31)
    ink.fillStyle(0x65776f,0.62).fillEllipse(159,98,39,24)
    ink.fillStyle(0x53675f,0.28).fillEllipse(160,98,24,13)
    // Contours follow warped elevation rings and remain light enough for markers.
    const contourCenters = [
      { x: 53, y: 35, rx: 8, ry: 6 },
      { x: 197, y: 24, rx: 4, ry: 3 },
      { x: 159, y: 98, rx: 4, ry: 2 },
      { x: 190, y: 59, rx: 5, ry: 3 },
    ]
    contourCenters.forEach((center, region) => {
      for (let ring = 0; ring < 7; ring++) {
        const rx = center.rx + ring * 2.4
        const ry = center.ry + ring * 1.45
        ink.lineStyle(ring % 3 === 0 ? 0.65 : 0.38, 0x66836c, ring % 3 === 0 ? 0.58 : 0.34)
        ink.beginPath()
        for (let step = 0; step <= 72; step++) {
          const angle = step * Math.PI / 36
          const ripple = 1 + 0.075 * Math.sin(angle * 3 + region) + 0.045 * Math.cos(angle * 5 - region)
          const x = center.x + Math.cos(angle) * rx * ripple
          const y = center.y + Math.sin(angle) * ry * ripple
          if (step === 0) ink.moveTo(x,y)
          else ink.lineTo(x,y)
        }
        ink.closePath()
        ink.strokePath()
      }
    })
    // Fine survey stipple and scattered impact craters.
    for(let i=0;i<95;i++) {
      const x=(i*79+17)%width
      const y=(i*i+i*11+7)%height
      ink.fillStyle(i%2?0x8d6556:0x71887a,0.32).fillRect(x,y,0.65,0.65)
    }
    for(const crater of [{x:25,y:93,r:5},{x:222,y:83,r:7},{x:113,y:24,r:4},{x:31,y:14,r:3}]) {
      ink.lineStyle(0.65,0x866e60,0.62).strokeCircle(crater.x,crater.y,crater.r)
      ink.lineStyle(0.4,0xe8d0b7,0.75).beginPath().moveTo(crater.x-crater.r*.7,crater.y+1).lineTo(crater.x,crater.y+crater.r*.35).strokePath()
    }
    // Mapped terrain hatches distinguish mineral ridge, shadowed rim and ice shelf.
    for(let i=0;i<7;i++) {
      ink.lineStyle(0.55,0x765749,0.48).beginPath().moveTo(46+i*3,23).lineTo(51+i*3,43).strokePath()
      ink.lineStyle(0.5,0x668c91,0.65).beginPath().moveTo(151+i*2,93+i%3).lineTo(162+i*2,91+i%3).strokePath()
    }
    rect(0x754539, 102, 53, 34, 27)
    rect(0xae9078, 102, 51, 34, 27)
    rect(0x6f6260, 105, 54, 28, 21)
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
        if (symbol !== '.') rect(palette[symbol], 109 + x * 2, 58 + y * 2, 2, 2)
      }),
    )
  }
}
