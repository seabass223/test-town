const { chromium } = require('C:/Users/kyles/sim-city/node_modules/playwright');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const outDir = 'C:/Users/kyles/sim-city/artifacts';
const rawDir = path.join(outDir, 'pump-flow-raw');
const finalPath = path.join(outDir, 'pump-flow-demo.mp4');
fs.mkdirSync(rawDir, { recursive: true });

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1200, height: 675 },
    recordVideo: { dir: rawDir, size: { width: 1200, height: 674 } },
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });

  await page.goto('http://127.0.0.1:4173/?pumpFlowVideo=1', { waitUntil: 'networkidle' });
  await page.locator('#save').click();
  await page.evaluate(() => {
    const key = 'sim-city-95-save-v1';
    const record = JSON.parse(localStorage.getItem(key));
    const world = record.world;
    const at = (x, y) => world.tiles[y * world.width + x];
    const demoIds = new Set(['water-house-video']);
    world.entities = world.entities.filter(entity => !demoIds.has(entity.id));
    for (const tile of world.tiles) {
      if (demoIds.has(tile.entityId)) tile.entityId = null;
      tile.pipe = false;
    }
    Object.assign(at(20, 12), { terrain: 'lake', elevation: 1, slope: 'none', entityId: null, zone: null, road: false, rail: false, railStation: false, power: false });
    for (let y = 11; y <= 13; y++) for (let x = 21; x <= 31; x++) Object.assign(at(x, y), { terrain: 'grass', elevation: 1, slope: 'none', road: false, rail: false, railStation: false, zone: null, power: false, entityId: null });
    const clear = [
      { x: 21, y: 12 }, { x: 25, y: 12 }, { x: 26, y: 12 },
      { x: 25, y: 13 }, { x: 26, y: 13 }, { x: 30, y: 12 },
    ];
    for (const point of clear) Object.assign(at(point.x, point.y), { terrain: 'grass', elevation: 1, slope: 'none', road: false, rail: false, railStation: false, zone: null, power: false, entityId: null });
    const house = { id: 'water-house-video', kind: 'building', type: 'residential-starter', tile: { x: 30, y: 12 }, progress: 1, upkeep: 4, income: 16 };
    world.entities.push(house);
    at(30, 12).entityId = house.id;
    world.money = 12000;
    localStorage.setItem(key, JSON.stringify(record));
  });
  await page.locator('#load').click();
  await page.waitForTimeout(400);

  await page.addStyleTag({ content: `
    #demo-caption { position: fixed; z-index: 1000; left: 50%; bottom: 20px; transform: translateX(-50%); min-width: 360px; padding: 10px 18px; color: #eaffff; background: rgba(5,18,27,.93); border: 2px solid #58dbe8; box-shadow: 4px 5px 0 rgba(0,0,0,.45); font: 700 15px ui-monospace, monospace; letter-spacing: .06em; text-align: center; pointer-events: none; }
    #demo-cursor { position: fixed; z-index: 1001; width: 18px; height: 18px; margin: -9px 0 0 -9px; border: 3px solid #fff7b2; border-radius: 50%; box-shadow: 0 0 0 2px #173842, 0 0 12px #5ee8f1; pointer-events: none; transition: left .18s linear, top .18s linear; }
  ` });
  await page.evaluate(() => {
    const caption = document.createElement('div'); caption.id = 'demo-caption'; caption.textContent = '1 · PLACE INLAND PUMP HOUSE';
    const cursor = document.createElement('div'); cursor.id = 'demo-cursor'; cursor.style.left = '600px'; cursor.style.top = '350px';
    document.body.append(caption, cursor);
  });

  const canvas = page.locator('canvas.world-canvas');
  const camera = { x: 500, y: -110, zoom: .82, tileW: 25, tileH: 13 };
  const tilePoint = async (x, y) => {
    const box = await canvas.boundingBox();
    if (!box) throw new Error('Canvas has no bounds');
    const estimated = {
      x: camera.x + (x - y) * camera.tileW * camera.zoom,
      y: camera.y + (x + y) * camera.tileH * camera.zoom - camera.tileH * camera.zoom,
    };
    const offsets = [];
    for (let dy = -28; dy <= 28; dy += 3) for (let dx = -28; dx <= 28; dx += 3) offsets.push({ dx, dy, d: dx * dx + dy * dy });
    offsets.sort((a, b) => a.d - b.d);
    const matches = [];
    for (const offset of offsets) {
      const px = box.x + estimated.x + offset.dx;
      const py = box.y + estimated.y + offset.dy;
      await page.mouse.move(px, py);
      const hover = await canvas.getAttribute('data-hover');
      if (hover === `${x},${y}`) matches.push({ x: px, y: py });
    }
    if (matches.length) return { x: matches.reduce((sum, point) => sum + point.x, 0) / matches.length, y: matches.reduce((sum, point) => sum + point.y, 0) / matches.length };
    throw new Error(`Unable to resolve tile ${x},${y}; last hover=${await canvas.getAttribute('data-hover')}`);
  };
  const setCaption = async text => page.locator('#demo-caption').evaluate((node, value) => { node.textContent = value; }, text);
  const showCursor = async point => page.locator('#demo-cursor').evaluate((node, p) => { node.style.left = `${p.x}px`; node.style.top = `${p.y}px`; }, point);
  const clickTile = async (x, y) => {
    const point = await tilePoint(x, y); await showCursor(point); await page.waitForTimeout(350); await page.mouse.click(point.x, point.y); await page.waitForTimeout(1000);
  };

  await page.waitForTimeout(1100);
  await page.locator('[data-tool="water-pump"]').click();
  await clickTile(21, 12);
  if (!/Water Pump construction authorized/i.test(await page.locator('#status').textContent())) throw new Error(`Pump failed: ${await page.locator('#status').textContent()}`);

  await setCaption('2 · PLACE COMPACT STORAGE TOWER');
  await page.locator('[data-tool="water-tower"]').click();
  await clickTile(25, 12);
  if (!/Water Tower construction authorized/i.test(await page.locator('#status').textContent())) throw new Error(`Tower failed: ${await page.locator('#status').textContent()}`);

  await setCaption('3 · DRAG PIPE FROM INTAKE → PUMP → TOWER → HOUSE');
  await page.locator('[data-tool="water"]').click();
  const start = await tilePoint(20, 12);
  const end = await tilePoint(30, 12);
  await showCursor(start); await page.waitForTimeout(250);
  await page.mouse.move(start.x, start.y); await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 35 });
  await showCursor(end); await page.waitForTimeout(500);
  await page.mouse.up();
  await page.waitForTimeout(700);
  if (!/Water route built/i.test(await page.locator('#status').textContent())) throw new Error(`Pipe route failed: ${await page.locator('#status').textContent()}`);

  await setCaption('4 · RUN CONSTRUCTION AT 3×');
  await page.getByRole('button', { name: 'Set resume speed to 3×' }).click();
  await page.locator('.time-controls button').first().click();
  await page.waitForFunction(() => document.querySelector('#waterCoverage')?.textContent === '100%', null, { timeout: 12000 });
  await page.addStyleTag({ content: `
    .game-shell { grid-template-columns: minmax(0, 1fr) !important; }
    .side-panel, .tool-palette { display: none !important; }
    .stage { grid-column: 1 / -1 !important; }
  ` });
  await page.evaluate(() => { document.querySelector('#demo-cursor').style.display = 'none'; window.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(500);
  await page.mouse.move(790, 410);
  await page.mouse.wheel(0, -480);
  await page.waitForTimeout(700);
  await setCaption('PRESSURIZED · CYAN PULSES SHOW ACTIVE WATER FLOW');
  await page.waitForTimeout(4200);

  const proof = await page.evaluate(() => {
    document.querySelector('#save').click();
    const world = JSON.parse(localStorage.getItem('sim-city-95-save-v1')).world;
    return {
      pipes: world.tiles.filter(tile => tile.pipe).length,
      pump: world.entities.find(entity => entity.type === 'water-pump')?.progress,
      tower: world.entities.find(entity => entity.type === 'water-tower')?.progress,
      towerTiles: world.tiles.filter(tile => tile.entityId && tile.entityId === world.entities.find(entity => entity.type === 'water-tower')?.id).length,
      coverage: document.querySelector('#waterCoverage').textContent,
    };
  });
  await page.evaluate(() => document.querySelector('.time-controls button').click());
  await setCaption('PUMP → TOWER → BUILDING · 100% SUPPLIED');
  await page.waitForTimeout(900);

  const video = page.video();
  await context.close();
  const rawPath = await video.path();
  await browser.close();
  if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`);
  if (proof.pipes !== 11 || proof.pump !== 1 || proof.tower !== 1 || proof.towerTiles !== 1 || proof.coverage !== '100%') throw new Error(`Bad proof: ${JSON.stringify(proof)}`);

  const encode = spawnSync('ffmpeg', ['-y', '-i', rawPath, '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-movflags', '+faststart', '-an', finalPath], { encoding: 'utf8' });
  if (encode.status !== 0) throw new Error(`FFmpeg failed: ${encode.stderr}`);
  console.log(JSON.stringify({ finalPath, rawPath, proof, errors }));
})().catch(error => { console.error(error.stack || error); process.exit(1); });
