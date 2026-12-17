import assert from 'node:assert/strict';

// Accept a signed-in Playwright page on a fresh isolated test server.
// Caller owns the browser and database. All mutations below use demo mode.
export async function checkAnalytics(page){
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  await page.goto(new URL('/analytics',page.url()).href);
  await page.getByText(/No confirmed sightings/).waitFor();
  await click('Explore simulation');
  await page.getByText('Sector 150 crossing').waitFor();
  await page.waitForTimeout(600);
  assert.equal(await page.locator('.recharts-wrapper').count(),3);
  assert.equal(await page.locator('.leaflet-overlay-pane path').count(),4);
  await click('Sector 150 crossing');
  await click('Investigate location');
  await page.getByText(/Fictional features/).waitFor();
  const d=page.locator('dialog');
  const save=async(name,action)=>{
   if(action)await d.locator('form select').first().selectOption(action);
   if(action==='inspect')await d.locator('[name=cause]').selectOption('damaged_fencing');
   if(action==='confirm')await d.locator('[type=checkbox]').check();
   if(action==='intervene')await d.locator('[name=type]').selectOption('Fence repair');
   if(action==='assign')await d.locator('[name=assignedOfficer]').fill('Repair team');
   await d.locator('textarea').fill('Demo inspection');
   const req=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().includes('/analytics/'));
   await click(name);
   assert.equal((await req).status(),200);await page.waitForTimeout(250);
  };
  await save('Open investigation');
  await save('Record findings','inspect');
  await save('Confirm cause','confirm');
  await save('Assign inspection','assign');
  await d.getByText(/Assigned to Repair team/).waitFor();
  await save('Record intervention','intervene');
  await d.getByText(/Monitoring in progress/).waitFor();
  await click('Close');
  await click('Knowledge Park turn');
  await d.getByText(/Before .*After .*change/).waitFor();
  await click('Close');
  await page.setViewportSize({width:375,height:810});await page.waitForTimeout(600);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=375));
  await click('Sector 142 verge');
  await d.getByText(/Monitoring in progress/).waitFor();
  await click('Close');
}
