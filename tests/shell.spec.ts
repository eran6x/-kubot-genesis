import { expect, test, type Page } from '@playwright/test'

async function navigate(page:Page, screen:string) {
  await page.getByRole('button',{name:'Menu',exact:true}).click()
  await page.getByRole('link',{name:screen,exact:true}).click()
}

test('draws the landing site and toggles its HUD from the keyboard', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.goto('/')
  const canvas = page.locator('canvas')
  await expect(canvas).toBeVisible()
  await expect
    .poll(() =>
      canvas.evaluate((element) =>
        Array.from(
          (element as HTMLCanvasElement)
            .getContext('2d')!
            .getImageData(120, 62, 1, 1).data,
        ),
      ),
    )
    .toEqual([72, 116, 121, 255])
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Hide HUD' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByText('Landing site', { exact: true })).toBeHidden()
  await page.keyboard.press('Space')
  await expect(page.getByText('Landing site', { exact: true })).toBeVisible()
  expect(errors).toEqual([])
})

test('plays the first two tours through keyboard controls and restores a named save', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('dialog', (dialog) => dialog.accept())
  await page.goto('/')
  const clock = page.getByRole('combobox', { name: 'Clock', exact: true })
  await clock.selectOption('0')
  const step = page.getByRole('button', { name: 'Step one second' })
  async function advance(seconds: number) {
    // Each keypress is a player-authorised simulation second while paused.
    await step.focus()
    for (let i = 0; i < seconds; i++) await page.keyboard.press('Enter')
  }
  await page.getByRole('button', { name: 'Build platform' }).click()
  await page.getByRole('button', { name: 'Deploy miner Pod' }).click()
  await advance(7)
  await page.getByLabel(/Accept risk/).check()
  await page.getByRole('button', { name: 'Start trial' }).click()
  await advance(10)
  await page.getByRole('button', { name: 'Deploy miner Pod' }).click()
  await advance(35)
  await expect(
    page.getByRole('heading', { name: 'Trial passed' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Advance colony' }).click()
  await page.getByRole('button', { name: 'Create Deployment' }).focus()
  await page.keyboard.press('Enter')
  await advance(7)
  await expect(page.getByText('miners · 2/2 ready')).toBeVisible()
  await page.getByLabel(/Accept risk/).check()
  await page.getByRole('button', { name: 'Start trial' }).click()
  await advance(60)
  await page.getByRole('button', { name: 'Advance colony' }).click()
  await expect(
    page.getByRole('heading', { name: 'The First Drop' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Connect refinery Service' }).click()
  await page.getByRole('button', { name: 'Save crew blueprint' }).click()
  await navigate(page,'Archive')
  await page.getByLabel('Save name').fill('Regression colony')
  await page.getByRole('button', { name: 'Save colony', exact: true }).click()
  await expect(page.getByRole('status')).toContainText(
    'Saved Regression colony',
  )
  await page.reload()
  await navigate(page,'Archive')
  await page.getByRole('button', { name: 'Load slot' }).click()
  await expect(
    page.getByRole('heading', { name: 'The First Drop' }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Apply mining-crew as miners' }),
  ).toBeVisible()
  expect(errors).toEqual([])
})

test('keeps the main colony isolated and pays the improved replay tier only once', async ({
  page,
}) => {
  await page.goto('/')
  page.on('dialog', (dialog) => dialog.accept())
  const clock = page.getByRole('combobox', { name: 'Clock', exact: true })
  await clock.selectOption('0')
  async function step(n: number) {
    await page.getByRole('button', { name: 'Step one second' }).focus()
    for (let i = 0; i < n; i++) await page.keyboard.press('Enter')
  }
  async function win() {
    await page.getByRole('button', { name: 'Deploy miner Pod' }).click()
    await step(7)
    await page.getByLabel(/Accept risk/).check()
    await page.getByRole('button', { name: 'Start trial' }).click()
    await step(10)
    await page.getByRole('button', { name: 'Deploy miner Pod' }).click()
    await step(35)
    await expect(
      page.getByRole('heading', { name: 'Trial passed' }),
    ).toBeVisible()
  }
  await win()
  for (let i = 0; i < 2; i++) {
    await navigate(page,'Archive')
    await page.getByRole('button', { name: 'Replay First Contact' }).click()
    await win()
    await page.getByRole('button', { name: 'Return to campaign' }).click()
    await expect(page.getByText(/Colony credits 200$/)).toBeVisible()
  }
  const before = await page.getByText(/Colony credits 200$/).textContent()
  await navigate(page,'Archive')
  await page.getByLabel('Import JSON').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"version":999}'),
  })
  await expect(page.getByRole('status')).not.toBeEmpty()
  await navigate(page,'Play')
  await expect(page.getByText(before!, { exact: true })).toBeVisible()
})

test('keeps paused time still and exposes readable controls at a small desktop size', async ({
  page,
}) => {
  await page.setViewportSize({ width: 860, height: 720 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page
    .getByRole('combobox', { name: 'Clock', exact: true })
    .selectOption('0')
  await page.getByRole('button', { name: 'Deploy miner Pod' }).click()
  const review = page.getByText(/Stable 0\/5s/)
  await expect(review).toBeVisible()
  await page.clock.install()
  await page.clock.fastForward(10000)
  await expect(review).toBeVisible()
  await page.getByRole('button', { name: 'Field manual' }).click()
  await expect(page.getByText('K4 / Operator manual')).toBeHidden()
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
  await navigate(page,'Settings')
  await page.getByRole('button', { name: 'Enable music' }).click()
  await expect(
    page.getByRole('button', { name: 'Mute music' }),
  ).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Mute music' }).click()
  await page.reload()
  await navigate(page,'Settings')
  await expect(
    page.getByRole('button', { name: 'Enable music' }),
  ).toHaveAttribute('aria-pressed', 'false')
})

test('expands the map, toggles its telemetry and opens utilities from the menu', async ({page}, info)=>{
  await page.setViewportSize({width:1440,height:1000})
  await page.goto('/')
  await expect(page.getByRole('heading',{name:'Settings',exact:true})).toBeHidden()
  await expect(page.getByText('Music volume')).toBeHidden()
  await expect(page.locator('details.terminal')).toHaveAttribute('open','')
  const canvas=page.locator('canvas')
  await expect(canvas).toBeVisible()
  const normal=(await canvas.boundingBox())!
  expect(normal.width).toBeGreaterThan(1000)
  await page.getByRole('button',{name:'Expand map'}).click()
  expect((await canvas.boundingBox())!.width).toBeGreaterThan(normal.width+200)
  await page.getByRole('button',{name:'Restore map size'}).click()
  await page.getByRole('button',{name:'Hide HUD'}).click()
  await expect(page.getByText('Power capacity')).toBeHidden()
  await expect(page.locator('.map-labels')).toHaveCount(0)
  await page.getByRole('button',{name:'Show HUD'}).click()
  await expect(page.getByText('Power capacity')).toBeVisible()
  await page.screenshot({path:info.outputPath('play-screen.png')})
  await navigate(page,'Chronicle')
  await expect(page.getByRole('heading',{name:/The Martian Chronicle/})).toBeVisible()
  await expect(page.getByRole('button',{name:'Deploy miner Pod'})).toBeHidden()
  await page.getByRole('link',{name:'Return to play'}).click()
  await expect(page.getByRole('button',{name:'Deploy miner Pod'})).toBeVisible()
})

test('shows available capacity, grays a full node and highlights its selected map object',async({page})=>{
  await page.goto('/')
  await page.getByRole('button',{name:'Deploy miner Pod'}).click()
  await expect(page.getByText('landing · 0 ready')).toBeVisible()
  const clock=page.getByRole('combobox',{name:'Clock',exact:true})
  await clock.selectOption('0')
  const step=page.getByRole('button',{name:'Step one second'})
  await step.focus()
  for(let i=0;i<7;i++) await page.keyboard.press('Enter')
  const object=page.getByRole('combobox',{name:'Object'})
  await object.selectOption({label:'Node / landing'})
  await expect(page.locator('canvas')).toBeVisible()
  await page.getByRole('button',{name:'Hide HUD'}).click()
  await page.getByRole('button',{name:'Show HUD'}).click()
  await page.getByRole('button',{name:'Deploy miner Pod'}).click()
  await page.getByRole('button',{name:'Deploy miner Pod'}).click()
  await expect(page.getByText('landing · 3/3 units online')).toBeVisible()
  await page.getByRole('button',{name:'Deploy miner Pod'}).click()
  await expect(page.getByRole('status')).toContainText('Insufficient')
  expect(await page.locator('canvas').evaluate(canvas=>{
    const c=canvas as HTMLCanvasElement
    const ctx=c.getContext('2d')!
    const pixel=ctx.getImageData(Math.round(c.width*119/240),Math.round(c.height*56/132),1,1).data
    return [...pixel]
  })).not.toEqual([0,0,0,0])
})
