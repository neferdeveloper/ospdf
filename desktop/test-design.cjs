const { _electron: electron, expect } = require('@playwright/test');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {execFileSync}=require('node:child_process');
(async()=>{
  const root=path.resolve(__dirname,'..');
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'ospdf-design-'));
  const out=path.join(root,'test-artifacts','design');await fs.mkdir(out,{recursive:true});
  const environment={...process.env};delete environment.ELECTRON_RUN_AS_NODE;
  const app=await electron.launch({args:[root,'--smoke-test',`--data-dir=${path.join(temp,'profile')}`],env:environment});
  try{
    const page=await app.firstWindow();await page.waitForLoadState('networkidle');
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const measurements=[];
    async function capture(name,width,height){
      await page.setViewportSize({width,height});await page.evaluate(async()=>{await document.fonts.ready;window.scrollTo(0,0);});
      await page.mouse.move(5,5);
      await page.screenshot({path:path.join(out,name+'.png'),fullPage:true,animations:'disabled'});
      measurements.push(await page.evaluate(name=>({name,width:innerWidth,scrollWidth:document.documentElement.scrollWidth,theme:document.documentElement.dataset.theme,font:getComputedStyle(document.querySelector('h1')).fontFamily,titleSize:getComputedStyle(document.querySelector('h1')).fontSize}),name));
    }
    await expect(page.locator('.tool-card')).toHaveCount(6);
    await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
    await capture('dark-home',1440,960);
    await page.getByRole('button',{name:'Açık görünüme geç'}).click();
    await capture('cream-home',1440,960);
    await capture('narrow-home',980,900);
    await capture('mobile-home',390,844);
    await page.setViewportSize({width:1440,height:960});
    await page.getByRole('link',{name:'Tüm araçlar',exact:true}).click();
    await expect(page.locator('.tool-card')).toHaveCount(33);
    await page.getByRole('textbox',{name:'Araç veya dosya ara'}).fill('AES-256');await expect(page.locator('.tool-card')).toHaveCount(1);
    await page.getByRole('textbox',{name:'Araç veya dosya ara'}).fill('');
    await page.locator('.tool-open').filter({has:page.getByRole('heading',{name:'PDF birleştir',exact:true})}).click();
    execFileSync('python',[path.join(__dirname,'design_fixtures.py'),path.join(temp,'docs')],{windowsHide:true});
    await page.locator('input[type=file]').first().setInputFiles(['ornek-proje.pdf','ornek-butce.pdf','ornek-sozlesme.pdf'].map(name=>path.join(temp,'docs',name)));
    await expect(page.locator('.document-thumbnail img')).toHaveCount(3,{timeout:30000});
    await capture('cream-merge',1440,960);
    await page.getByRole('button',{name:'Koyu görünüme geç'}).click();
    await capture('dark-merge',1440,960);
    await page.getByRole('button',{name:'ornek-sozlesme.pdf yukarı taşı'}).click();
    await expect(page.locator('.input-file strong').nth(1)).toHaveText('ornek-sozlesme.pdf');
    await page.getByRole('button',{name:'PDF birleştir',exact:true}).click();
    await expect(page.getByRole('heading',{name:'Belgen hazır.'})).toBeVisible({timeout:45000});
    await page.evaluate(()=>location.hash='/settings');
    await capture('dark-settings',1440,960);
    await fs.writeFile(path.join(out,'layout-results.json'),JSON.stringify({passed:errors.length===0,measurements,errors},null,2));
    console.log(JSON.stringify({passed:true,measurements,errors},null,2));
  }finally{await app.close();await fs.rm(temp,{recursive:true,force:true,maxRetries:5,retryDelay:300});}
})().catch(error=>{console.error(error);process.exitCode=1;});
