'use strict';

// Called with the main menu open. Return there through the same buttons a player uses.
async function loginWithPin(page, name) {
  await page.click('#menuLogin');
  const switchToPin = page.locator('#acctPinSwitch');
  if (await switchToPin.isVisible()) await switchToPin.click();
  await page.fill('#acctName', name);
  await page.fill('#acctPin', '763819');
  await page.click('#acctGo');
  await page.waitForSelector('#acctOut:not([hidden])');
  await page.locator('#loginClose:visible, #loginModal .ui-sheet-close:visible').first().click();
  await page.waitForSelector('#menuClose', { state: 'visible' });
}

module.exports = { loginWithPin };
