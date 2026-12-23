const { test, expect } = require('@playwright/test');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
test.use({channel:'chrome'});
test('scenario lab renders without overflow and responds to valid and invalid inputs', async ({page}) => {
  const errors=[];
  page.on('pageerror', error=>errors.push(error.message));
  page.on('console', message=>{if(message.type()==='error')errors.push(message.text())});
  await page.goto(pathToFileURL(path.resolve(process.cwd(),'ai-data-center-footprint.html')).href);
  await expect(page.locator('#energyChange')).toHaveText('-46.9%');
  await expect(page.locator('#threshold')).toHaveText('188.4 / 100');
  await page.getByRole('button',{name:'Demand doubles'}).click();
  await expect(page.locator('#energyChange')).toHaveText('+6.2%');
  await expect(page.locator('#rebound')).toContainText('outweigh');
  await page.locator('#mw').fill('0');
  await expect(page.locator('#results')).toBeHidden();
  await expect(page.locator('#error')).toContainText('valid value');
  await page.getByRole('button',{name:'Reset',exact:true}).click();
  await expect(page.locator('#results')).toBeVisible();
  await expect(page.locator('#metrics tr')).toHaveCount(7);
  await expect(page.locator('#normalized tr')).toHaveCount(12);
  for (const width of [320,390,768,1024,1440]) {
    await page.setViewportSize({width,height:900});
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
    expect(overflow,`overflow at ${width}px`).toBeLessThanOrEqual(1);
  }
  expect(errors).toEqual([]);
});
