const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--use-fake-ui-for-media-stream'] });
  const page = await browser.newPage();
  
  page.on('console', msg => console.log('BROWSER LOG:', msg.text()));
  page.on('pageerror', err => console.log('BROWSER ERROR:', err.message));
  page.on('requestfailed', request => console.log('REQUEST FAILED:', request.url(), request.failure().errorText));
  
  await page.goto('http://localhost:3000');
  
  // Find power button
  await page.evaluate(() => {
     const btns = document.querySelectorAll('button');
     for (const b of btns) {
         b.click();
     }
  });

  await new Promise(r => setTimeout(r, 10000));
  await browser.close();
})();
